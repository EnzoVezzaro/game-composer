"""Kiri-backed lifecycle adapter for declarative Game Composer sessions.

This adapter invokes Kiri's own CLI. It only launches Linux container
environments; selecting Windows, macOS, or SteamOS as a guest OS fails closed.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path
from typing import Iterable
from urllib.parse import unquote, urlparse

from .core import load, order
from . import instances as _instances


class RuntimeError_(RuntimeError):
    """Runtime operation failed or requested an unavailable capability."""


_SERVICE_ID = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$")
_PLAYER_READY_TIMEOUT = 30.0
_PLAYER_READY_INTERVAL = 0.25
_BROWSER_OUTPUTS = frozenset({"browser-local", "sandbox-stream"})


def _needs_browser(outputs: dict) -> bool:
    return outputs.get("video") in _BROWSER_OUTPUTS or outputs.get("audio") in _BROWSER_OUTPUTS


class _HTTPSRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Keep URL sources on HTTPS across redirects."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parsed = urlparse(newurl)
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
        ):
            raise RuntimeError_("URL source redirect must remain HTTPS and cannot embed credentials")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Treat redirects as an HTTP response without following them."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None
_MAX_ASSET_BYTES = 8 * 1024 * 1024 * 1024
# `kiri run --detach` normally returns in well under a second once the image
# exists (03:51Z evidence: create + start inside one second). If the daemon's
# POST /containers/create wedges, fail inside this bound instead of letting a
# silent hang outlive the caller's timeout budget.
_CREATE_TIMEOUT = 120
# Total wall-clock budget for one URL asset download. urllib's `timeout` is a
# per-socket timeout: a response that trickles a few bytes just inside it can
# keep a read loop alive well past the caller's deadline.
_SOURCE_DOWNLOAD_DEADLINE = 30.0
# A transient "daemon busy" answer from `container inspect` is retried a
# bounded number of times with short backoff. Both the attempt count and the
# total wait are fixed so a wedged daemon cannot stall a lifecycle command.
_INSPECT_ATTEMPTS = 4
_INSPECT_BACKOFF_SECONDS = (0.05, 0.10, 0.20)
_DAEMON_BUSY = re.compile(
    r"(?i)"
    r"\b(daemon|server|engine|backend)\b[\s\S]{0,80}?\bbusy\b"
    r"|\bbusy\b[\s\S]{0,80}?\b(daemon|server|engine|backend)\b"
    r"|\btemporarily unavailable\b"
    r"|\btry again later\b"
    r"|\btoo many (open )?connections\b"
)


def _project_id(path: Path) -> str:
    return hashlib.sha256(str(path.resolve()).encode("utf-8")).hexdigest()[:12]


def _kiri() -> tuple[str, ...]:
    # The desktop Settings override (GAMECOMPOSER_KIRI) wins over discovery.
    override = os.environ.get("GAMECOMPOSER_KIRI", "").strip()
    if override:
        if not Path(override).is_file():
            raise RuntimeError_(f"Kiri executable from Settings was not found: {override}")
        return (override,)
    binary = shutil.which("kiri")
    if not binary:
        candidates = (
            Path.home() / ".kiri/bin/kiri",
            Path("/Applications/Kiri.app/Contents/MacOS/kiri"),
            Path("/usr/local/bin/kiri"),
            Path("/usr/bin/kiri"),
        )
        binary = next((str(path) for path in candidates if path.is_file()), None)
    if not binary:
        raise RuntimeError_("Kiri CLI is required. Install and start Kiri, then ensure kiri is on PATH.")
    return (binary,)


def _run(base: tuple[str, ...], *args: str, check: bool = True, timeout: int = 240) -> subprocess.CompletedProcess[str]:
    try:
        result = subprocess.run(
            [*base, *args], text=True, capture_output=True, check=False, timeout=timeout
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError_(f"Kiri command timed out: {' '.join(args[:2])}") from exc
    except OSError as exc:
        raise RuntimeError_(f"could not execute Kiri: {exc}") from exc
    if check and result.returncode:
        detail = result.stderr.strip() or result.stdout.strip() or f"exit {result.returncode}"
        raise RuntimeError_(f"Kiri command failed ({' '.join(args[:2])}): {detail}")
    return result


def _names(project: dict, requested: Iterable[str]) -> list[str]:
    selected = list(order(project, tuple(requested)))
    services = project["services"]
    if len(selected) != len(set(selected)):
        raise ValueError("service selection contains duplicates")
    for name in selected:
        if name not in services:
            raise ValueError(f"unknown service: {name}")
    return selected


def _dependents_outside(project: dict, selected: set[str], active: set[str]) -> list[str]:
    services = project["services"]
    stranded = []
    for candidate in active - selected:
        pending = list(services[candidate].get("depends_on", []))
        seen: set[str] = set()
        while pending:
            dependency = pending.pop()
            if dependency in seen or dependency not in services:
                continue
            seen.add(dependency)
            if dependency in selected:
                stranded.append(candidate)
                break
            pending.extend(services[dependency].get("depends_on", []))
    return sorted(stranded)


def _container(project_id: str, name: str, instance: str | None = None) -> str:
    if not _SERVICE_ID.fullmatch(name):
        raise ValueError(f"invalid service name: {name}")
    return _instances.container_name(project_id, _instances.normalize_instance(instance), name)


def _safe_project_path(root: Path, value: str) -> Path:
    candidate = Path(value)
    if candidate.is_absolute():
        raise ValueError(f"asset/storage path must be project-relative: {value}")
    resolved_root = root.resolve(strict=True)
    resolved = (resolved_root / candidate).resolve(strict=False)
    try:
        resolved.relative_to(resolved_root)
    except ValueError as exc:
        raise ValueError(f"path escapes project directory: {value}") from exc
    return resolved


def _local_source_path(root: Path, value: str) -> Path:
    """A source path: './' stays inside the project; '/' is an absolute host path."""
    if value.startswith("/"):
        if any(part in {".", ".."} for part in value.split("/")[1:]):
            raise ValueError(f"absolute source path contains '.' or '..': {value}")
        resolved = Path(value)
        if not resolved.exists():
            raise ValueError(f"local source does not exist: {value}")
        return resolved
    return _safe_project_path(root, value)


def _source_path(root: Path, source: dict, cache_root: Path) -> Path:
    if "path" in source:
        return _local_source_path(root, source["path"])

    url = source["url"]
    digest = source["sha256"].lower()
    parsed = urlparse(url)
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
    ):
        raise ValueError("URL sources must use HTTPS without embedded credentials")
    filename = Path(unquote(parsed.path)).name or "asset"
    if filename in {".", ".."} or any(char in filename for char in ("/", "\\", "\0")):
        raise ValueError(f"invalid source filename in URL: {url}")
    destination = cache_root / digest / filename
    if _cache_hit(destination, digest):
        return destination
    destination.parent.mkdir(parents=True, exist_ok=True)
    max_bytes = min(source.get("maxBytes", 2 * 1024 * 1024 * 1024), _MAX_ASSET_BYTES)
    request = urllib.request.Request(url, headers={"User-Agent": "GameComposer/0.2"})
    deadline = time.monotonic() + _SOURCE_DOWNLOAD_DEADLINE

    def check_deadline() -> None:
        if time.monotonic() >= deadline:
            raise RuntimeError_(
                f"URL asset download exceeded {_SOURCE_DOWNLOAD_DEADLINE:g}s total deadline: {url}"
            )

    hasher = hashlib.sha256()
    total = 0
    temporary: str | None = None
    try:
        with urllib.request.urlopen(request, timeout=_SOURCE_DOWNLOAD_DEADLINE) as response, tempfile.NamedTemporaryFile(
            dir=destination.parent, prefix=".download-", delete=False
        ) as output:
            # urllib follows redirects; reject a downgrade to plaintext or
            # embedded credentials on the final URL before trusting the bytes.
            final = urlparse(getattr(response, "geturl", lambda: url)())
            if (final.scheme != "https" or final.username is not None or final.password is not None):
                raise RuntimeError_("URL source redirect must remain HTTPS and cannot embed credentials")
            temporary = output.name
            while True:
                check_deadline()
                chunk = response.read(1024 * 1024)
                check_deadline()
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise RuntimeError_(f"download exceeds declared maxBytes ({max_bytes})")
                hasher.update(chunk)
                output.write(chunk)
        actual = hasher.hexdigest()
        if actual != digest:
            raise RuntimeError_(f"SHA-256 mismatch for {url}: expected {digest}, got {actual}")
        # Re-hash the bytes that actually landed on disk. A short or truncated
        # write must never be published as a cache entry that reads back valid.
        if _sha256(Path(temporary)) != digest:
            raise RuntimeError_(f"SHA-256 mismatch for downloaded file: expected {digest}")
        os.chmod(temporary, 0o755 if filename.lower().endswith((".sh", ".bin")) else 0o644)
        os.replace(temporary, destination)
        temporary = None
    except RuntimeError_:
        raise
    except Exception as exc:
        raise RuntimeError_(f"could not download asset {url}: {exc}") from exc
    finally:
        if temporary and os.path.exists(temporary):
            os.unlink(temporary)
    return destination


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _cache_hit(destination: Path, digest: str) -> bool:
    """True only for a readable file whose on-disk bytes match the digest."""
    try:
        return destination.is_file() and _sha256(destination) == digest
    except OSError:
        return False


def _mount(source: Path, target: str, readonly: bool = False) -> list[str]:
    source_text = str(source)
    if any(char in source_text for char in (",", "\r", "\n")):
        raise ValueError(f"path cannot be represented safely as a Kiri mount: {source}")
    spec = f"type=bind,src={source_text},dst={target}"
    if readonly:
        spec += ",readonly"
    return ["--mount", spec]


def _ensure_dirs(root: Path, service: dict, instance: str | None = None) -> tuple[Path, Path]:
    storage = service["storage"]
    instance = _instances.normalize_instance(instance)
    saves = _instances.storage_path(root, _safe_project_path(root, storage["saves"]), instance)
    writable = _instances.storage_path(root, _safe_project_path(root, storage["writable"]), instance)
    if saves == writable or saves in writable.parents or writable in saves.parents:
        raise ValueError("save and writable storage paths must not overlap")
    saves.mkdir(parents=True, exist_ok=True)
    writable.mkdir(parents=True, exist_ok=True)
    return saves, writable


def _inspect(base: tuple[str, ...], container: str) -> dict | None:
    """Inspect a container, retrying transient daemon-busy failures.

    Keeps the Docker-compatible ``container inspect`` form from baddf2b: the
    top-level ``kiri inspect`` hangs for missing names on Kiri 0.2.2. A real
    not-found error still maps to ``None`` immediately. A transient busy
    error is retried a bounded number of times with short backoff; if the
    daemon is still busy on the last attempt, a clear error is raised so a
    busy daemon is never mistaken for an absent container (which could
    otherwise trigger a duplicate create).
    """
    for attempt in range(_INSPECT_ATTEMPTS):
        result = _run(base, "container", "inspect", "--format", "json", container, check=False)
        if not result.returncode:
            try:
                data = json.loads(result.stdout)
                return data[0] if isinstance(data, list) else data
            except (ValueError, IndexError, KeyError) as exc:
                raise RuntimeError_(f"could not read Kiri state for {container}") from exc

        detail = result.stderr.strip() or result.stdout.strip() or f"exit {result.returncode}"
        if not _DAEMON_BUSY.search(detail):
            # Not a transient busy state (e.g. "No such container"): keep the
            # existing absent-container behaviour and do not retry.
            return None
        if attempt + 1 < _INSPECT_ATTEMPTS:
            delay = _INSPECT_BACKOFF_SECONDS[min(attempt, len(_INSPECT_BACKOFF_SECONDS) - 1)]
            time.sleep(delay)
            continue
        raise RuntimeError_(
            f"Kiri daemon is still busy while inspecting {container} after "
            f"{_INSPECT_ATTEMPTS} attempts: {detail}"
        )
    return None


def _url(info: dict, port: int) -> str | None:
    try:
        mappings = info["NetworkSettings"]["Ports"][f"{port}/tcp"]
        if not mappings:
            return None
        return f"http://127.0.0.1:{mappings[0]['HostPort']}/"
    except (KeyError, TypeError, IndexError):
        return None


def _wait_for_player(url: str, name: str, best_effort: bool = False) -> None:
    """Wait for two consecutive successful responses from the local player.

    Every network attempt, body read and sleep is bounded by a single monotonic
    deadline, so `up` cannot block forever on a hung or endlessly failing
    player. On timeout the error reports the exact status and body of the last
    HTTP response observed, plus the last transport error when one occurred.

    """
    probe_budget = 2.0
    deadline = time.monotonic() + (probe_budget if best_effort else _PLAYER_READY_TIMEOUT)
    promoted = not best_effort
    last_http: tuple[int | None, str] | None = None
    last_error: Exception | None = None
    consecutive_successes = 0
    opener = urllib.request.build_opener(_NoRedirectHandler())
    # A single 2xx is not proof of readiness. Space the confirmation probe by
    # two polling intervals so two successes span a visible readiness window.
    confirm_gap = 2 * _PLAYER_READY_INTERVAL

    def describe(response: object) -> tuple[int | None, str]:
        """Capture an HTTP status and a bounded diagnostic body verbatim."""
        status = getattr(response, "status", None)
        if status is None and hasattr(response, "getcode"):
            status = response.getcode()
        try:
            raw = response.read(8192)  # type: ignore[attr-defined]
        except (OSError, ValueError):
            raw = None
        if raw is None:
            body = ""
        elif isinstance(raw, bytes):
            body = raw.decode("utf-8", errors="replace")
        else:
            body = str(raw)
        return status, body

    def timeout_error() -> RuntimeError_:
        details = []
        if last_http is not None:
            status, body = last_http
            detail = f"last HTTP {status}"
            if body:
                detail += f" body: {body}"
            details.append(detail)
        else:
            details.append("no HTTP response received")
        if last_error is not None:
            details.append(f"last error: {last_error}")
        return RuntimeError_(
            f"service '{name}' did not become ready at {url}: stage: player readiness; " + "; ".join(details)
        )

    attempted = False
    while True:
        remaining = deadline - time.monotonic()
        # Always probe at least once, so a timeout reports what was observed.
        if remaining <= 0 and attempted:
            if best_effort and not promoted:
                return
            raise timeout_error()
        pause = _PLAYER_READY_INTERVAL
        attempted = True
        try:
            with opener.open(url, timeout=min(1.0, max(remaining, 0.05))) as response:
                status, body = describe(response)
                last_http = (status, body)
                last_error = None
                if best_effort and not promoted:
                    deadline = time.monotonic() + _PLAYER_READY_TIMEOUT
                    promoted = True
                if status is not None and 200 <= status < 300:
                    consecutive_successes += 1
                    if consecutive_successes >= 2:
                        return
                    pause = confirm_gap
                else:
                    consecutive_successes = 0
        except urllib.error.HTTPError as exc:
            consecutive_successes = 0
            last_error = exc
            last_http = (exc.code, describe(exc)[1])
            if best_effort and not promoted:
                deadline = time.monotonic() + _PLAYER_READY_TIMEOUT
                promoted = True
        except (OSError, urllib.error.URLError) as exc:
            consecutive_successes = 0
            last_error = exc
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            if best_effort and not promoted:
                return
            raise timeout_error()
        time.sleep(min(pause, remaining))


def _capability_check(name: str, service: dict) -> None:
    environment = service["environment"]
    guest_os = environment["os"]
    if guest_os != "linux":
        raise RuntimeError_(
            f"service '{name}' requests guest OS '{guest_os}', but Kiri currently runs Linux container environments; "
            "it does not boot Windows, macOS, or SteamOS guests"
        )
    if not environment.get("image") and not environment.get("build"):
        raise RuntimeError_(f"service '{name}' must declare environment.image or environment.build")
    outputs = service["outputs"]
    is_web = _needs_browser(outputs)
    if is_web and service["network"]["mode"] != "bridge":
        raise RuntimeError_(
            f"service '{name}' needs network.mode: bridge to publish its local browser player; "
            "Kiri cannot publish a port from network.mode: none"
        )
    if service["controls"]["gamepads"] and not is_web:
        raise RuntimeError_(f"service '{name}' requests gamepads without a browser player; Kiri gamepad passthrough is unverified")
    if service["network"]["mode"] not in {"bridge", "none"}:
        raise RuntimeError_(f"service '{name}' requests an unsupported Kiri network mode")


def _image_name(project_id: str, service_name: str) -> str:
    return f"gamecomposer-{project_id}-{service_name}:local"


def _build_context_digest(context: Path) -> str:
    """Hash every regular file in a build context by relative path and content."""
    digest = hashlib.sha256()
    for path in sorted(p for p in context.rglob("*") if p.is_file() and not p.is_symlink()):
        relative = path.relative_to(context).as_posix()
        if relative.split("/", 1)[0] == ".gamecomposer":
            continue
        digest.update(relative.encode("utf-8") + b"\0")
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def _build_if_needed(base: tuple[str, ...], root: Path, project_id: str, name: str, environment: dict) -> str:
    if not environment.get("build"):
        return environment["image"]
    context = _local_source_path(root, environment["build"])
    dockerfile = context / "Dockerfile"
    if not dockerfile.is_file():
        raise RuntimeError_(f"environment build directory has no Dockerfile: {context}")
    # Reuse a local image only when it was built from this exact build context;
    # otherwise an edited player or Dockerfile would keep serving a stale image.
    # Kiri image metadata does not retain build labels, so the context digest
    # is carried in the cache tag itself.
    context_digest = _build_context_digest(context)
    cache_tag = f"{_image_name(project_id, name).rsplit(':', 1)[0]}:ctx-{context_digest[:16]}"
    image = environment.get("image") or cache_tag
    existing = _run(base, "image", "inspect", cache_tag, check=False)
    if existing.returncode == 0:
        if image != cache_tag:
            _run(base, "tag", cache_tag, image)
        return image

    # environment.buildTimeoutSeconds: integer 30..3600, default 240.
    default_timeout, minimum, maximum = 240, 30, 3600
    timeout = environment.get("buildTimeoutSeconds", default_timeout)
    if isinstance(timeout, bool) or not isinstance(timeout, int) or not minimum <= timeout <= maximum:
        raise ValueError(
            f"environment buildTimeoutSeconds must be an integer between {minimum} and {maximum}"
        )

    def tail(value) -> str:
        if not value:
            return ""
        if isinstance(value, bytes):
            value = value.decode("utf-8", "replace")
        return str(value).strip()[-4000:]

    def timeout_error(cause: subprocess.TimeoutExpired) -> RuntimeError_:
        output = "\n".join(part for part in (tail(cause.stdout), tail(cause.stderr)) if part)
        return RuntimeError_(
            f"Kiri build timed out after {timeout}s; build output:\n{output or 'no build output was captured'}"
        )

    try:
        _run(
            base, "build", "--tag", cache_tag, *(("--tag", image) if image != cache_tag else ()),
            "--file", str(dockerfile), str(context), timeout=timeout,
        )
    except subprocess.TimeoutExpired as exc:
        raise timeout_error(exc) from exc
    except RuntimeError_ as exc:
        cause = exc.__cause__
        if not isinstance(cause, subprocess.TimeoutExpired):
            raise
        raise timeout_error(cause) from cause
    return image


def _source_mount(root: Path, source: dict, cache: Path, target_dir: str, *, readonly: bool = True) -> tuple[list[str], str]:
    resolved = _source_path(root, source, cache)
    if resolved.is_dir():
        target = target_dir
    else:
        if not _SERVICE_ID.fullmatch(resolved.name.replace(".", "-")):
            raise ValueError(f"source has an unsafe filename: {resolved.name}")
        target = f"{target_dir.rstrip('/')}/{resolved.name}"
    return _mount(resolved, target, readonly), target


def _run_service(
    base: tuple[str, ...], root: Path, cache: Path, project_id: str, name: str, service: dict,
    instance: str | None = None, identity: dict | None = None,
) -> str:
    _capability_check(name, service)
    instance = _instances.normalize_instance(instance)
    container = _container(project_id, name, instance)
    fingerprint = hashlib.sha256(json.dumps(service, sort_keys=True).encode("utf-8")).hexdigest()
    current = _inspect(base, container)
    if current:
        labels = current.get("Config", {}).get("Labels") or {}
        if labels.get("gamecomposer.config") != fingerprint:
            raise RuntimeError_(f"service '{name}' has changed configuration; run down before up")
        state = current.get("State", {}).get("Status")
        if state == "running":
            url = _url(current, service["outputs"].get("port", 8080))
            needs_browser = _needs_browser(service["outputs"])
            if needs_browser and not url:
                raise RuntimeError_(f"service '{name}' is running without a published player URL")
            if url:
                _wait_for_player(url, name)
            return f"{name}: running" + (f" {url}" if url else "")
        _run(base, "start", container)
        current = _inspect(base, container) or {}
        url = _url(current, service["outputs"].get("port", 8080))
        needs_browser = _needs_browser(service["outputs"])
        if needs_browser and not url:
            raise RuntimeError_(f"service '{name}' started without a published player URL")
        if url:
            _wait_for_player(url, name)
        return f"{name}: started" + (f" {url}" if url else "")

    environment = service["environment"]
    image = _build_if_needed(base, root, project_id, name, environment)
    emulator, game = service["emulator"], service["game"]
    emulator_mounts, emulator_target = _source_mount(root, emulator["source"], cache, "/gamecomposer/emulator")
    game_mounts, game_target = _source_mount(root, game["source"], cache, "/gamecomposer/game")
    saves, writable = _ensure_dirs(root, service, instance)

    def replace(value: str) -> str:
        return value.replace("{game}", game_target).replace("{emulator}", emulator_target)

    command = [*environment.get("command", []), *environment.get("args", []), emulator["executable"],
               *(replace(arg) for arg in emulator.get("args", []))]
    if not command or any(not isinstance(arg, str) or "\0" in arg for arg in command):
        raise ValueError(f"service '{name}' has an invalid process argument vector")
    profile_mounts, profile_target = ([], "")
    if isinstance(service["controls"].get("profile"), dict):
        profile_mounts, profile_target = _source_mount(root, service["controls"]["profile"], cache, "/gamecomposer/controller")
    extra_mounts: list[str] = []
    for mount in service["storage"].get("mounts") or []:
        extra_mounts.extend(_mount(_source_path(root, mount["source"], cache), mount["target"], True))
    if emulator_target != "/gamecomposer/emulator" and "path" in emulator["source"]:
        emulator_host_path = _local_source_path(root, emulator["source"]["path"])
        if emulator_host_path.is_file() and emulator["executable"] == emulator_target and not os.access(emulator_host_path, os.X_OK):
            raise ValueError(f"local emulator file is not executable: {emulator_host_path}")

    outputs = service["outputs"]
    output_port = outputs.get("port", 8080)
    needs_browser = _needs_browser(outputs)
    args = [
        "run", "--detach", "--init", "--name", container,
        *_instances.identity_labels(
            project_id, instance, name,
            Path((identity or {}).get("manifest") or root / "gamecomposer.yml"),
            str((identity or {}).get("name") or ""),
        ),
        "--label", f"gamecomposer.config={fingerprint}",
        "--cpus", str(service["resources"]["cpus"]),
        "--memory", service["resources"]["memory"],
        "--network", service["network"]["mode"],
        "--stop-timeout", str(service.get("lifecycle", {}).get("stopGraceSeconds", 10)),
    ]
    if needs_browser:
        args.extend(["--publish", f"127.0.0.1::{output_port}"])
    if environment.get("workingDir"):
        args.extend(["--workdir", environment["workingDir"]])
    env_values = {
        **environment.get("env", {}),
        "GAMECOMPOSER_PORT": str(output_port),
        "GAMECOMPOSER_GAME": game_target,
        "GAMECOMPOSER_EMULATOR_SOURCE": emulator_target,
        "GAMECOMPOSER_SAVE_DIR": "/gamecomposer/saves",
        "GAMECOMPOSER_USER_DIR": "/gamecomposer/user",
        **({"GAMECOMPOSER_CONTROLLER_PROFILE": profile_target} if profile_target else {}),
    }
    for key, value in sorted(env_values.items()):
        if not re.fullmatch(r"[A-Z_][A-Z0-9_]*", key) or not isinstance(value, str) or "\0" in value:
            raise ValueError(f"service '{name}' has invalid environment variable data")
        args.extend(["--env", f"{key}={value}"])
    args.extend(emulator_mounts)
    args.extend(game_mounts)
    args.extend(profile_mounts)
    args.extend(extra_mounts)
    args.extend(_mount(saves, "/gamecomposer/saves"))
    args.extend(_mount(writable, "/gamecomposer/user"))
    args.extend([image, *command])
    _run(base, *args, timeout=_CREATE_TIMEOUT)
    info = _inspect(base, container) or {}
    url = _url(info, output_port) if needs_browser else None
    if needs_browser and not url:
        log_result = _run(base, "logs", container, check=False)
        logs = (log_result.stdout + log_result.stderr)[-2000:]
        raise RuntimeError_(f"service '{name}' started without a published player URL. Logs: {logs}")
    if url:
        _wait_for_player(url, f"{name} (container start)")
    return f"{name}: started" + (f" {url}" if url else "")


def _selected(project: dict, requested: Iterable[str]) -> list[str]:
    """Start order for `up`: requested services plus their dependencies."""
    requested = tuple(requested)
    return _names(project, requested) if requested else list(order(project))


def _exact(project: dict, requested: Iterable[str]) -> list[str]:
    """Services for status/logs/stop/down: exactly the requested ones.

    `stop snes` must not stop its dependency `nes`; only `up` pulls in
    dependencies. With no request, every service in start order.
    """
    requested = tuple(requested)
    if not requested:
        return list(order(project))
    if len(requested) != len(set(requested)):
        raise ValueError("service selection contains duplicates")
    services = project["services"]
    for name in requested:
        if name not in services:
            raise ValueError(f"unknown service: {name}")
    rank = {name: index for index, name in enumerate(order(project))}
    return sorted(requested, key=rank.__getitem__)


def _verify_template(project: dict, root: Path, cache: Path) -> None:
    """Check the declared template source before starting anything.

    A URL template is fetched once into the content-addressed cache and must
    match its sha256; a local template folder must still exist.
    """
    template = project.get("template")
    if not isinstance(template, dict):
        return
    if "url" in template:
        _source_path(root, template, cache)
    elif "path" in template and not _local_source_path(root, template["path"]).is_dir():
        raise ValueError(f"template folder is missing: {template['path']}")


def list_all() -> list[dict]:
    """Every Game Composer instance container Kiri knows about, any project."""
    return _instances.list_instances(_run, _kiri())


def invoke(path, action, names=(), instance=None, new_instance=False) -> str:
    """Run a Kiri lifecycle operation for selected services of one instance.

    ``instance`` picks which copy of the project to act on (default ``"1"``).
    ``new_instance`` (``up`` only) allocates a fresh instance id so the same
    manifest runs again alongside the existing copies.
    """
    manifest_path = Path(path).resolve(strict=True)
    project = load(manifest_path)
    services = project["services"]
    base = _kiri()
    project_id = _project_id(manifest_path)
    cache = manifest_path.parent / ".gamecomposer" / "cache"

    if action == "instances":
        return json.dumps(_instances.list_instances(_run, base, project_id), indent=2)
    if new_instance and action != "up":
        raise ValueError("a new instance can only be created by up")
    if new_instance and instance:
        raise ValueError("choose either an instance id or a new instance, not both")
    if new_instance:
        instance = _instances.allocate(_instances.list_instances(_run, base, project_id))
    instance = _instances.normalize_instance(instance)
    identity = {"manifest": str(manifest_path), "name": str(project.get("name") or "")}

    if action == "up":
        _verify_template(project, manifest_path.parent, cache)
        selected = _selected(project, names)
        lines = [f"instance: {instance}"] if new_instance else []
        lines += [
            _run_service(base, manifest_path.parent, cache, project_id, name, services[name], instance, identity)
            for name in selected
        ]
        return "\n".join(lines)
    selected = _exact(project, names)
    if action in {"ps", "status"}:
        rows = []
        for name in selected:
            info = _inspect(base, _container(project_id, name, instance))
            if info is None:
                rows.append(f"{name}: absent")
                continue
            state = info.get("State", {}).get("Status", "unknown")
            url = _url(info, services[name]["outputs"].get("port", 8080)) if state == "running" else None
            rows.append(f"{name}: {state}" + (f" {url}" if url else ""))
        return "\n".join(rows)
    if action == "logs":
        rows = []
        for name in selected:
            result = _run(base, "logs", _container(project_id, name, instance), check=False)
            if result.returncode:
                raise RuntimeError_(result.stderr.strip() or result.stdout.strip() or f"could not read logs for {name}")
            rows.append(f"--- {name} ---\n" + result.stdout + result.stderr)
        return "\n".join(rows)
    if action in {"stop", "down"}:
        active = set()
        for name in services:
            info = _inspect(base, _container(project_id, name, instance))
            if info and info.get("State", {}).get("Running"):
                active.add(name)
        stranded = _dependents_outside(project, set(selected), active)
        if stranded:
            raise RuntimeError_("cannot stop selected services while active dependents remain: " + ", ".join(stranded))
        results = []
        for name in reversed(selected):
            container = _container(project_id, name, instance)
            info = _inspect(base, container)
            if info is None:
                results.append(f"{name}: absent")
                continue
            if info.get("State", {}).get("Running"):
                grace = str(services[name].get("lifecycle", {}).get("stopGraceSeconds", 10))
                _run(base, "stop", "--time", grace, container)
            if action == "down":
                _run(base, "rm", container)
                results.append(f"{name}: removed; saves and user data preserved")
            else:
                results.append(f"{name}: stopped")
        return "\n".join(results)
    raise ValueError(f"unknown runtime action: {action}")
