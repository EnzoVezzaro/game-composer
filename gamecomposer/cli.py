import argparse
import sys
import time
import webbrowser
from urllib.parse import urlsplit
from .api import execute


def _local_player_url(result: str) -> str | None:
    """Return a generated loopback player URL, never a URL from arbitrary output."""
    for line in result.splitlines():
        fields = line.split()
        if not fields:
            continue
        candidate = fields[-1]
        try:
            parsed = urlsplit(candidate)
            port = parsed.port
        except ValueError:
            continue
        if (
            parsed.scheme == "http"
            and parsed.hostname == "127.0.0.1"
            and port is not None
            and parsed.username is None
            and parsed.password is None
        ):
            return candidate
    return None


# The runtime owns the lifecycle stages but its exceptions are plain
# RuntimeError instances without a stage field.  The four `up` stages map to
# distinct functions in gamecomposer.runtime; locating the raising frame is a
# precise way to name the failing stage without changing the runtime module.
_UP_STAGE_FRAMES = (
    ("_build_if_needed", "build"),
    ("_wait_for_player", "player-ready"),
    ("_inspect", "inspect"),
)


def _stage_from_traceback(exc: BaseException) -> str | None:
    """Name the `up` stage that raised ``exc`` from its runtime traceback."""
    frames = []
    traceback = exc.__traceback__
    while traceback is not None:
        frames.append(traceback.tb_frame)
        traceback = traceback.tb_next

    names = {frame.f_code.co_name for frame in frames}
    for function, stage in _UP_STAGE_FRAMES:
        if function in names:
            return stage

    for frame in frames:
        if frame.f_code.co_name != "_run":
            continue
        args = frame.f_locals.get("args") or ()
        if not isinstance(args, (tuple, list)) or not args:
            continue
        if args[0] == "build":
            return "build"
        if args[0] == "run":
            return "run"
    return None


def _stage_from_message(exc: BaseException) -> str | None:
    """Fallback stage classification from the runtime's error wording."""
    text = str(exc).lower()
    if "did not become ready" in text:
        return "player-ready"
    if "kiri state" in text:
        return "inspect"
    if "build" in text:
        return "build"
    if "timed out: run" in text or "run --detach" in text:
        return "run"
    return None


def _up_stage(exc: BaseException) -> str:
    """Return the failing `up` stage: build, run, inspect, player-ready, unknown."""
    return _stage_from_traceback(exc) or _stage_from_message(exc) or "unknown"


def _report_up_failure(stage: str, elapsed: float, exc: BaseException) -> None:
    """Print a single, diagnosable line to stderr for a failed `up`."""
    print(
        f"gamecompose: 'up' failed at stage '{stage}' after {elapsed:.1f}s: {exc}",
        file=sys.stderr,
    )


def main():
    parser = argparse.ArgumentParser(prog="gamecompose")
    parser.add_argument("--file", "-f", default="gamecomposer.yml")
    parser.add_argument("--no-open", action="store_true", help="do not open the local player after up")
    parser.add_argument("action", choices=("config", "up", "ps", "status", "logs", "stop", "down"))
    parser.add_argument("services", nargs="*")
    args = parser.parse_args()
    started = time.monotonic()
    try:
        result = execute(args.file, args.action, args.services)
        print(result)
        if args.action == "up" and not args.no_open:
            url = _local_player_url(result)
            if url:
                webbrowser.open(url)
    except (ValueError, OSError, RuntimeError) as exc:
        if args.action == "up":
            _report_up_failure(_up_stage(exc), time.monotonic() - started, exc)
        else:
            print(str(exc), file=sys.stderr)
        return 2 if isinstance(exc, ValueError) else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
