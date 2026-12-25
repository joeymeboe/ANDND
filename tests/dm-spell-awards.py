"""Apply the Chat 4 proposal in a disposable fixture, never to the app."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
entry = 'campaign/spell-decision.cjs'
test = 'tests/dm-spell-awards.cjs'
patch = root / 'evidence/production/spells/2.6/r7/awards.patch'
with tempfile.TemporaryDirectory(prefix='andnd-award-') as name:
    tmp = Path(name)
    for item in [entry, test]:
        (tmp / item).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(root / item, tmp / item)
    for item in ['campaign/' + key for key in [
        'spell-engine', 'spell-levels', 'spell-world', 'spell-access.cjs', 'spell-support.cjs',
        'spell-focus.cjs', 'dm-spell-wands.cjs', 'dm-spell-awards.cjs', 'dm-spell-lists.cjs'
    ]] + ['tests/' + key for key in [
        'dm-spell-mage.cjs', 'dm-spell-upper.cjs', 'spell-engine', 'spell-world', 'dm-spell-grants.cjs'
    ]] + ['game/spell-components.js', 'game/spell-timing.js']:
        (tmp / item).parent.mkdir(parents=True, exist_ok=True)
        (tmp / item).symlink_to(root / item)
    if hashlib.sha256((tmp / entry).read_bytes()).hexdigest() != 'ccb5e50032fc7dd8ac2b3994de7e0cc110444b15b98a22440bd6a7d8d0738991':
        raise ValueError('Check the current shared reader before using the old proposal.')
    subprocess.run(['patch','--batch','--fuzz=0','-p1','-s','-i',str(patch)], cwd=tmp,check=True)
    subprocess.run(['node',test,'--joined'],cwd=tmp,check=True)
