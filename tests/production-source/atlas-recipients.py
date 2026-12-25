"""Launch the local memory comparison using only the pinned private edition."""
from pathlib import Path
import sys,subprocess
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
from atlas import g,require,trusted,PINS
from atlas_bundle import B,verified
files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
    ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
    ('regional','regions-v2',B.REGIONS),('rules','rules',PINS['rules'])]}
proc=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
          input=g.encode(dict(files=files,raw=g.encode(verified()).decode(),branches=g.encode(B.read()).decode())))
sys.exit(proc.returncode)
