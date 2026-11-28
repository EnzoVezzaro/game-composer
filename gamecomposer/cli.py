import argparse
import sys
import webbrowser
from .api import execute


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
            urls = [line.split()[-1] for line in result.splitlines() if "http://127.0.0.1:" in line]
            if urls:
                webbrowser.open(urls[0])
    except (ValueError, OSError, RuntimeError) as exc:
        print(str(exc), file=sys.stderr)
        return 2 if isinstance(exc, ValueError) else 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
