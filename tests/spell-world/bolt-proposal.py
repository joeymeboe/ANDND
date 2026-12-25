"""Run the narrow ignition proposal on disposable host modules only."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import shutil
import subprocess

root = Path(__file__).resolve().parents[2]
change = root / "evidence/production/spells/6.4/world-r27/ignition.patch"
save = "campaign/spell-engine/saves.cjs"
test = "tests/spell-levels/3/lightning-bolt.cjs"

with TemporaryDirectory(prefix="andnd-ignition-") as name:
    stage = Path(name)
    for item in [save, test, "campaign/spell-decision.cjs", "campaign/spell-replay.cjs"]:
        (stage/item).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root/item, stage/item)
    for item in ["campaign/spell-world", "campaign/spell-levels", "tests/spell-world", "tests/spell-engine",
                 "tests/dm-spell-mage.cjs", "game/spell-components.js", "game/spell-timing.js",
                 "campaign/spell-access.cjs", "campaign/spell-focus.cjs", "campaign/spell-support.cjs",
                 "campaign/spell-engine/attacks.cjs", "campaign/spell-engine/conditions.cjs",
                 "campaign/spell-engine/handlers.cjs", "campaign/spell-engine/reactions.cjs",
                 "campaign/spell-engine/rolls.cjs"]:
        (stage/item).parent.mkdir(parents=True, exist_ok=True)
        (stage/item).symlink_to(root/item)
    if hashlib.sha256((stage/save).read_bytes()).hexdigest() != "e59f3ed8f9daa2af48be1bde05f4c91c14cdfa2fb55e0ef909a604014b20350e":
        raise RuntimeError("Shared save reader changed. Recheck directly against its current handler.")
    subprocess.run(["patch", "-p1", "--batch", "--fuzz=0", "-s", "-i", str(change)], cwd=stage, check=True)
    subprocess.run(["node", test], cwd=stage, check=True)
