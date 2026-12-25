"""Replay the current engine in a fresh directory. The approved trial goes
directly from stdin to the child. Only public scripts are copied or hashed.
"""
import hashlib
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory


def main():
    root = Path(__file__).resolve().parents[1]
    game = [
        "spell-data", "spell-practice", "dm-rules", "player-content", "characters",
        "tactics-map", "tactics", "square-map", "square", "area", "area-dm",
        "dm-narrator", "area-play", "dm-tactics", "area-store", "dm-link",
    ]
    files = [
        "campaign/game-runtime.cjs", "campaign/square.json", "campaign/dm-decisions.cjs",
        "campaign/production-rules.cjs", "campaign/rules-expansion/index.cjs",
        "campaign/rules-expansion/modifiers.cjs", "campaign/rules-expansion/record.cjs",
        "campaign/rules-expansion/grants.cjs", "tests/production-rules-fatigue.cjs",
        *(f"game/{item}.js" for item in game),
    ]
    with TemporaryDirectory() as directory:
        hashes = {}
        for item in files:
            data = (root / item).read_bytes()
            hashes[item] = hashlib.sha256(data).hexdigest()
            dst = Path(directory) / item
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
        result = subprocess.run(
            ["node", "tests/production-rules-fatigue.cjs"], cwd=directory,
            capture_output=True, text=True, timeout=90,
        )
        if result.returncode or result.stderr or "PASS validated full party route" not in result.stdout:
            raise SystemExit("FAIL isolated check did not complete")
        for item, digest in hashes.items():
            if hashlib.sha256((root / item).read_bytes()).hexdigest() != digest:
                raise SystemExit("FAIL source changed during check")
        print(result.stdout, end="")
        print("PASS isolated source copy. Only public code and synthetic data were copied.")
        for item in files:
            print("SHA-256", item, hashes[item])


if __name__ == "__main__":
    main()
