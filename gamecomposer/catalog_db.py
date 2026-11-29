"""SQLite catalog: the durable source of truth for user-added library entries.

``library.json`` stays readable and is written as a mirror, but the database is
authoritative.  On first open an existing ``library.json`` is imported into
the database without deleting or rewriting the original file.  Later, any row
that appears only in the JSON (for example, copied in while the app was off)
is added to the database on read, so nothing in an existing library is lost.

Every row keeps its provenance: how it was obtained (``registry``, ``url``,
``upload``, ``file`` or ``config``), the original URL when there is one, the
SHA-256 and byte size of the stored asset, a known license, and the time it
was added.
"""
from __future__ import annotations

import json
import sqlite3
import time
from dataclasses import dataclass, field
from pathlib import Path

from .registry import data_dir

SCHEMA_VERSION = 1
KINDS = ("console", "game", "controller")
PROVENANCE = ("registry", "url", "upload", "file", "config")
SECTIONS = {"console": "consoles", "game": "games", "controller": "controllers"}


class CatalogError(ValueError):
    pass


def _empty() -> dict:
    return {"schemaVersion": 1, "consoles": [], "games": [], "controllers": []}


@dataclass
class CatalogDB:
    """One SQLite database under the user data folder."""

    root: Path = field(default_factory=data_dir)
    migrated: bool = field(default=False, init=False, repr=False)

    @property
    def path(self) -> Path:
        return Path(self.root) / "catalog.sqlite3"

    @property
    def json_path(self) -> Path:
        return Path(self.root) / "library.json"

    def connect(self) -> sqlite3.Connection:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self.path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA foreign_keys=ON")
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS catalog_meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS catalog_items (
                id TEXT PRIMARY KEY,
                kind TEXT NOT NULL CHECK (kind IN ('console', 'game', 'controller')),
                source TEXT NOT NULL,
                provenance TEXT NOT NULL,
                name TEXT NOT NULL,
                platform TEXT,
                console_id TEXT,
                url TEXT,
                sha256 TEXT,
                size INTEGER,
                license TEXT,
                added_at INTEGER NOT NULL,
                favorite INTEGER NOT NULL DEFAULT 0,
                data TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS catalog_items_kind ON catalog_items(kind);
            CREATE INDEX IF NOT EXISTS catalog_items_sha ON catalog_items(sha256);
            CREATE INDEX IF NOT EXISTS catalog_items_url ON catalog_items(url);
            """
        )
        self._migrate(connection)
        return connection

    def _migrate(self, connection: sqlite3.Connection) -> None:
        """Import library.json once; later runs only add rows not in the DB."""
        if self.migrated:
            return
        row = connection.execute("SELECT value FROM catalog_meta WHERE key='migratedFromJson'").fetchone()
        first = row is None
        for kind, item in self._json_items():
            self._insert_if_missing(connection, kind, item)
        if first:
            connection.execute("INSERT INTO catalog_meta(key, value) VALUES ('migratedFromJson', ?)",
                               (str(int(time.time())),))
        connection.execute("INSERT OR REPLACE INTO catalog_meta(key, value) VALUES ('schemaVersion', ?)",
                           (str(SCHEMA_VERSION),))
        connection.commit()
        self.migrated = True

    def _json_items(self):
        if not self.json_path.is_file():
            return
        try:
            data = json.loads(self.json_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return  # a broken mirror must never prevent reading the database
        if not isinstance(data, dict):
            return
        for kind, section in SECTIONS.items():
            for item in data.get(section, []) or []:
                if isinstance(item, dict) and item.get("id"):
                    yield kind, item

    @staticmethod
    def _provenance(item: dict) -> str:
        source = str(item.get("source") or "")
        if source == "url":
            return "url"
        if source in ("config", "registry"):
            return source
        if source in ("upload", "local", "file"):
            return "upload" if source == "upload" else "file"
        return "file"

    @staticmethod
    def _row(item: dict) -> tuple:
        return (
            item.get("id"), item.get("name") or "", item.get("url"),
            item.get("sha256"), item.get("size"), item.get("license"),
            int(item.get("addedAt") or 0), int(bool(item.get("favorite"))),
            json.dumps(item, sort_keys=True, ensure_ascii=False),
        )

    def _insert_if_missing(self, connection: sqlite3.Connection, kind: str, item: dict) -> None:
        """Import a JSON entry without ever overwriting an existing DB row."""
        identifier, name, url, sha256, size, license_, added, favorite, data = self._row(item)
        connection.execute(
            """
            INSERT OR IGNORE INTO catalog_items
                (id, kind, source, provenance, name, platform, console_id, url, sha256, size,
                 license, added_at, favorite, data)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (identifier, kind, item.get("source") or self._provenance(item), self._provenance(item),
             name, item.get("platform"), item.get("consoleId"), url, sha256, size, license_,
             added, favorite, data),
        )

    def _upsert(self, connection: sqlite3.Connection, kind: str, item: dict) -> None:
        identifier, name, url, sha256, size, license_, added, favorite, data = self._row(item)
        connection.execute(
            """
            INSERT INTO catalog_items
                (id, kind, source, provenance, name, platform, console_id, url, sha256, size,
                 license, added_at, favorite, data)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                kind=excluded.kind, source=excluded.source, provenance=excluded.provenance,
                name=excluded.name, platform=excluded.platform, console_id=excluded.console_id,
                url=excluded.url, sha256=excluded.sha256, size=excluded.size, license=excluded.license,
                added_at=excluded.added_at, favorite=excluded.favorite, data=excluded.data
            """,
            (identifier, kind, item.get("source") or self._provenance(item), self._provenance(item),
             name, item.get("platform"), item.get("consoleId"), url, sha256, size, license_,
             added, favorite, data),
        )

    def sync_snapshot(self, data: dict) -> None:
        """Make the database match a full library snapshot (used by Library._save)."""
        wanted = set()
        with self.connect() as connection:
            for kind, section in SECTIONS.items():
                for item in data.get(section, []) or []:
                    if not item.get("id"):
                        continue
                    wanted.add(item["id"])
                    self._upsert(connection, kind, item)
            ids = [row[0] for row in connection.execute("SELECT id FROM catalog_items")]
            for identifier in ids:
                if identifier not in wanted:
                    connection.execute("DELETE FROM catalog_items WHERE id=?", (identifier,))

    def snapshot(self) -> dict:
        result = _empty()
        with self.connect() as connection:
            for row in connection.execute("SELECT kind, data FROM catalog_items"):
                section = SECTIONS.get(row["kind"])
                if not section:
                    continue
                try:
                    item = json.loads(row["data"])
                except (TypeError, json.JSONDecodeError):
                    continue
                if isinstance(item, dict) and item.get("id"):
                    result[section].append(item)
        for section in ("consoles", "games", "controllers"):
            result[section].sort(key=lambda item: str(item.get("id")))
        return result

    def find_by_sha256(self, kind: str, digest: str) -> dict | None:
        if kind not in SECTIONS:
            raise CatalogError(f"unknown catalog kind {kind!r}")
        with self.connect() as connection:
            row = connection.execute(
                "SELECT data FROM catalog_items WHERE kind=? AND lower(sha256)=lower(?) LIMIT 1",
                (kind, digest),
            ).fetchone()
        return json.loads(row["data"]) if row else None

    def find_by_url(self, kind: str | None, url: str) -> dict | None:
        with self.connect() as connection:
            query = "SELECT data FROM catalog_items WHERE url=?"
            params: tuple = (url,)
            if kind is not None:
                if kind not in SECTIONS:
                    raise CatalogError(f"unknown catalog kind {kind!r}")
                query += " AND kind=?"
                params = (url, kind)
            row = connection.execute(query + " LIMIT 1", params).fetchone()
        return json.loads(row["data"]) if row else None

    def row(self, identifier: str) -> dict | None:
        with self.connect() as connection:
            row = connection.execute(
                "SELECT kind, source, provenance, name, platform, console_id, url, sha256, size, "
                "license, added_at, favorite FROM catalog_items WHERE id=?", (identifier,),
            ).fetchone()
        return dict(row) if row else None


__all__ = ["CatalogDB", "CatalogError", "SCHEMA_VERSION", "KINDS", "PROVENANCE"]
