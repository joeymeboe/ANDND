"""Launch the offline campaign on the project's paired phone share."""
import os
from pathlib import Path
import re
import runpy
import shutil
import sys


def main():
    args = sys.argv[1:]
    if not sys.stdin.isatty() or not sys.stdout.isatty():
        raise SystemExit("Start the campaign in an interactive desktop terminal.")
    journal = []
    if args[:1] == ["--journal"]:
        if len(args) < 2 or not re.fullmatch(r"recovered-[a-z0-9][a-z0-9_-]{0,55}", args[1]):
            raise SystemExit("Choose a restored journal such as --journal recovered-visit.")
        journal, args = args[:2], args[2:]
    if args and args != ["--list"] and not (
        len(args) == 2 and args[0] == "--recover" and args[1].isascii()
        and args[1].isdecimal() and not args[1].startswith("0")
    ):
        raise SystemExit("Use --list or --recover NUMBER, or omit both for normal play.")
    here = Path(__file__).resolve()
    bridge = runpy.run_path(str(here.with_name("dm-kde.py")))
    push = bridge["push"]
    if args != ["--list"] and not shutil.which(push.CLI):
        wrapper = shutil.which("host-spawn") or shutil.which("distrobox-host-exec")
        if not wrapper or not push.HOST_CLI.is_file() or os.getenv("ANDND_SESSION_HOST"):
            raise SystemExit("Use the desktop terminal with KDE Connect.")
        os.execv(wrapper, [wrapper, "/usr/bin/env", "ANDND_SESSION_HOST=1",
                           "/usr/bin/python3", "-I", "-B", str(here), *journal, *args])
    try:
        node = bridge["node_path"]()
        host = str(here.with_name("session-desktop40.cjs"))
        if args == ["--list"]:
            os.execv(node, [node, host, *journal, *args])
        folder = bridge["shared"](push.PIN.read_text(encoding="ascii").strip())
        os.execv(node, [node, host, *journal, "--folder", str(folder), *args])
    except (OSError, UnicodeError, push.DeliveryError):
        raise SystemExit("Check KDE Connect, the shared ANDND/DM folder and desktop Node 22.") from None


if __name__ == "__main__":
    main()
