import argparse
import sys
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


def main():
    parser = argparse.ArgumentParser(prog="gamecompose")
    parser.add_argument("--file", "-f", default="gamecomposer.yml")
    parser.add_argument("--no-open", action="store_true", help="do not open the local player after up")
    parser.add_argument("action", choices=("config", "up", "ps", "status", "logs", "stop", "down"))
    parser.add_argument("services", nargs="*")
    args = parser.parse_args()
    try:
        result = execute(args.file, args.action, args.services)
        print(result)
        if args.action == "up" and not args.no_open:
            url = _local_player_url(result)
            if url:
                webbrowser.open(url)
    except (ValueError, OSError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        return 2 if isinstance(exc, ValueError) else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
