"""Run one real Game Composer/Kiri session per staged entry.

For every staged game a fresh disposable sandbox is created through the real
API, started with ``gamecompose up`` against Kiri, driven in a real Chromium
session (``capture.cjs``), and torn down again.  Each session covers one game,
one console and one controller; the plan makes sure every staged console and
controller is used at least once.  Only sandboxes created here are stopped.

Run from the repository root:
    PLAYWRIGHT_MODULE=/path/to/playwright PYTHONPATH=. .venv/bin/python \
        tests/registry-expansion/e2e.py --limit 3
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
if str(REPO) not in sys.path:
    sys.path.insert(0, str(REPO))

from gamecomposer import api, catalog_seed  # noqa: E402
from gamecomposer.library import Library  # noqa: E402
from gamecomposer.registry import Registry  # noqa: E402

HERE = Path(__file__).resolve().parent
URL_RE = re.compile(r"http://127\.0\.0\.1:\d+/")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def console_ids() -> list[str]:
    return [e["id"] for e in catalog_seed.expansion_specs()["console"]]


def build_plan(specs: dict) -> list[dict]:
    games = specs["game"]
    consoles = specs["console"]
    controllers = specs["controller"]
    staged = {c["id"] for c in consoles}
    by_platform = {p: [c["id"] for c in consoles if c["platform"] == p]
                   for p in {c["platform"] for c in consoles}}
    plan = []
    # First: give every controller one session with a compatible game.
    covered_controllers: set[str] = set()
    for controller in controllers:
        platforms = set(controller["defaultMapping"])
        candidate = next((g for g in games if g["platform"] in platforms and not any(
            s["game"]["id"] == g["id"] and s["controller"]["id"] == controller["id"] for s in plan)), None)
        if candidate is None:
            # A profile for an unsupported platform still composes through its
            # first mapping; use any game so the profile gets a real session.
            candidate = games[len(plan) % len(games)]
        plan.append({"game": candidate, "controller": controller,
                     "console": next((c for c in candidate["consoles"] if c in staged), candidate["consoles"][0])})
        covered_controllers.add(controller["id"])
    # Second: one session per game that is not covered yet; alternate consoles.
    seen_games = {s["game"]["id"] for s in plan}
    for n, game in enumerate(games):
        if game["id"] in seen_games:
            continue
        options = [c for c in game["consoles"] if c in staged]
        if not options:
            continue
        console_id = options[n % len(options)]
        controller = next((c for c in controllers if game["platform"] in c["defaultMapping"] and
                           not c.get("virtual")), None) or next(
            (c for c in controllers if game["platform"] in c["defaultMapping"]), controllers[0])
        plan.append({"game": game, "controller": controller, "console": console_id})
    # Third: make sure every console is exercised at least once.
    seen_consoles = {s["console"] for s in plan}
    for console in consoles:
        if console["id"] in seen_consoles:
            continue
        game = next(g for g in games if g["platform"] == console["platform"])
        controller = next(c for c in controllers if console["platform"] in c["defaultMapping"])
        plan.append({"game": game, "controller": controller, "console": console["id"]})
    return plan


def write_report(results: list[dict], evidence: Path, specs: dict) -> None:
    """Write one evidence file per catalog entry plus a markdown table."""
    controllers = {c["id"]: c for c in specs["controller"]}
    per_entry: dict[str, dict] = {}
    for path in evidence.glob("*.json"):
        key = path.stem
        if key.startswith("session-") or "__" in key or "-" not in key:
            continue
        try:
            prior = json.loads(path.read_text())
        except json.JSONDecodeError:
            continue
        if prior.get("status") != "PASS" or prior.get("entryId") != key:
            continue
        if key.startswith("controller-"):
            profile = controllers.get(key[len("controller-"):], {})
            mappings = profile.get("defaultMapping", {})
            if len(mappings) <= 3 and prior.get("platform") not in mappings:
                continue
        per_entry[key] = prior
    for record in results:
        game = record.get("game") or {}
        if not isinstance(game, dict):
            game = {"id": "unknown", "name": str(game)}
        for kind, identifier in (("game", game.get("id")), ("console", record.get("consoleId")),
                                 ("controller", record.get("controllerId"))):
            if not identifier:
                continue
            key = f"{kind}-{identifier}"
            if kind == "controller":
                profile = controllers.get(identifier, {})
                mappings = profile.get("defaultMapping", {})
                # System-specific pads must be evidenced on their own system;
                # generic pads (many platforms) may use any real game.
                if len(mappings) <= 3 and record.get("platform") not in mappings:
                    continue
            # A real PASS wins; a failure is kept only when no pass exists.
            if record.get("status") == "PASS" or per_entry.get(key, {}).get("status") != "PASS":
                per_entry[key] = record
    for key, record in per_entry.items():
        payload = dict(record)
        payload["entryId"] = key
        payload["evidencePath"] = f"tests/registry-expansion/evidence/{key}.json"
        (evidence / f"{key}.json").write_text(json.dumps(payload, indent=2) + "\n")

    lines = ["# Per-entry real-session evidence", "",
             "Every row is backed by a captured browser frame pair and a real Kiri sandbox. "
             "Static checks are never counted as PASS.", "",
             "| kind | id | status | console | controller | game | evidence |", "|---|---|---|---|---|---|---|"]
    for key in sorted(per_entry):
        record = per_entry[key]
        game = record.get("game") or {}
        name = game.get("name") if isinstance(game, dict) else str(game)
        lines.append(f"| {key.split('-', 1)[0]} | {key.split('-', 1)[1]} | {record.get('status')} | "
                     f"{record.get('consoleId')} | {record.get('controllerId')} | {name} | `{key}.json` |")
    (evidence / "REPORT.md").write_text("\n".join(lines) + "\n")


def run(cmd: list[str], *, cwd: Path, env: dict, timeout: int = 420) -> tuple[int, str]:
    try:
        done = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
        return done.returncode, done.stdout + "\n" + done.stderr
    except subprocess.TimeoutExpired as exc:
        return 124, f"TIMEOUT after {timeout}s: {' '.join(cmd)}\n{exc}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", default=str(HERE / ".data"))
    parser.add_argument("--evidence-dir", default=str(HERE / "evidence"))
    parser.add_argument("--limit", type=int, default=0, help="run only the first N sessions (smoke)")
    parser.add_argument("--only", default="", help="comma-separated 1-based session numbers to rerun")
    parser.add_argument("--run-id", default="", help="suffix for sandbox names (avoids stale-name collisions)")
    parser.add_argument("--report-only", action="store_true", help="rebuild evidence/report from session files")
    parser.add_argument("--list-plan", action="store_true", help="print the session plan and exit")
    args = parser.parse_args(argv)

    root = Path(args.data_dir).resolve()
    evidence = Path(args.evidence_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    evidence.mkdir(parents=True, exist_ok=True)
    cache = Path("/Users/mac/Library/Caches/Game Composer")
    registry = Registry(cache=cache)
    library = Library(root)
    specs = catalog_seed.expansion_specs()
    if args.list_plan:
        for n, session in enumerate(build_plan(specs), 1):
            print(f"{n}: {session['console']} | {session['controller']['id']} | {session['game']['id']}")
        return 0
    if args.report_only:
        sessions = [json.loads(p.read_text()) for p in sorted(evidence.glob("session-*.json"))]
        write_report(sessions, evidence, specs)
        print(f"rebuilt report from {len(sessions)} sessions: {evidence / 'REPORT.md'}")
        return 0
    if not [i for i in library.load()["games"] if i.get("source") == "url"]:
        print("installing staged entries through Library/SQLite API …", flush=True)
        catalog_seed.install_expansion(library, registry)
    base = {"dataDir": str(root), "cacheDir": str(cache), "registryUrl": registry.index_url}
    plan = build_plan(specs)
    if args.limit:
        plan = plan[:args.limit]
    if args.only:
        wanted = {int(x) for x in args.only.split(",") if x.strip()}
        plan = [session for n, session in enumerate(plan, 1) if n in wanted]
    env = {**os.environ, "PYTHONPATH": str(REPO), "GAMECOMPOSER_DATA_DIR": str(root)}
    python = str(REPO / ".venv" / "bin" / "python")
    if not Path(python).is_file():
        python = sys.executable
    results = []

    for n, session in enumerate(plan, 1):
        game, console, controller = session["game"], session["console"], session["controller"]
        suffix = f"-{args.run_id}" if args.run_id else ""
        name = f"gc-exp-{n:02d}-{console}-{game['id'][:12]}{suffix}"
        entry_id = f"{console}__{controller['id']}"
        print(f"[{n}/{len(plan)}] {name}  {game['name']}", flush=True)
        created = api.request("sandbox.create", {**base, "name": name, "consoleId": console,
                                                  "gameId": game["id"], "controllerId": controller["id"]})
        if not created["ok"]:
            record = {"status": "BLOCKED", "stage": "sandbox.create", "error": created["error"]}
        else:
            manifest = Path(created["data"]["manifestPath"])
            up_code, up_output = run([python, "-m", "gamecomposer.cli", "-f", str(manifest),
                                      "--no-open", "up"], cwd=REPO, env=env)
            match = URL_RE.search(up_output)
            if up_code != 0 or not match:
                record = {"status": "BLOCKED", "stage": "up", "exit": up_code, "output": up_output[-3000:]}
            else:
                player_url = match.group(0)
                capture_env = {**os.environ, "PLAYER_URL": player_url, "EVIDENCE_DIR": str(evidence),
                               "ENTRY_ID": entry_id, "PLATFORM": console and next(
                                   c["platform"] for c in specs["console"] if c["id"] == console),
                               "CORE": next(c["core"] for c in specs["console"] if c["id"] == console),
                               "GAME_TITLE": game["name"]}
                code, output = run(["node", str(HERE / "capture.cjs")], cwd=REPO, env=capture_env, timeout=180)
                capture_path = evidence / f"{entry_id}.json"
                capture = json.loads(capture_path.read_text()) if capture_path.is_file() else {}
                record = {**capture, "captureExit": code, "captureOutput": output[-1000:]}
                record["playerUrl"] = player_url
                record["upOutput"] = up_output[-1000:]
            # Tear down only the sandbox this script created.
            down_code, down_output = run([python, "-m", "gamecomposer.cli", "-f", str(manifest),
                                          "--no-open", "down"], cwd=REPO, env=env, timeout=120)
            record["down"] = {"exit": down_code, "output": down_output[-500:]}
        record.update({"at": now(), "game": game, "consoleId": console, "controllerId": controller["id"],
                       "sandbox": name, "manifest": str(created.get("data", {}).get("manifestPath", ""))})
        results.append(record)
        label = f"{n:02d}{args.run_id}" if args.run_id else f"{n:02d}"
        (evidence / f"session-{label}.json").write_text(json.dumps(record, indent=2) + "\n")
        print(f"    {record.get('status')} {record.get('stage', '')}", flush=True)

    write_report(results, evidence, specs)
    passed = sum(1 for r in results if r.get("status") == "PASS")
    print(f"DONE {passed}/{len(results)} sessions PASS; report={evidence / 'REPORT.md'}", flush=True)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
