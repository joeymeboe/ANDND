"""Exercise a proposed special-grant guard in an isolated desktop reader."""
from pathlib import Path
import hashlib
import shutil
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
decision = 'campaign/spell-decision.cjs'
test = 'tests/dm-spell-special.cjs'
diff = root / 'evidence/production/spells/2.6/r10/features.patch'
with tempfile.TemporaryDirectory(prefix='andnd-feature-') as name:
    tmp = Path(name)
    for p in [decision, test]:
        (tmp / p).parent.mkdir(exist_ok=True)
        shutil.copyfile(root / p, tmp / p)
    for d, paths in [
        ('campaign', ['spell-engine', 'spell-levels', 'spell-world', 'spell-access.cjs',
                      'spell-support.cjs', 'spell-focus.cjs','dm-spell-special.cjs',
                      'dm-spell-lists.cjs','dm-spell-access.cjs','dm-spell-grants.json']),
        ('tests', ['spell-engine', 'dm-spell-access.cjs']),
        ('game', ['spell-timing.js', 'spell-components.js'])
    ]:
        (tmp / d).mkdir(exist_ok=True)
        for p in paths:
            (tmp / d / p).symlink_to(root / d / p)
    print('Basis', hashlib.sha256((tmp / decision).read_bytes()).hexdigest(),flush=True)
    subprocess.run(['patch','--batch','--fuzz=0','-p1','-s','-i',str(diff)],cwd=tmp,check=True)
    subprocess.run(['node',test,'--joined'],cwd=tmp,check=True)
