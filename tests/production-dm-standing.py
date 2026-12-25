"""Evaluate the proposed game-owner correction in an isolated public copy only."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import shutil

root=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as place:
    temp=Path(place)
    for item in ['tests/production-dm-actions.cjs','campaign/game-runtime.cjs','campaign/dm-decisions.cjs',
                 'campaign/production-rules.cjs',
                 *(f'campaign/rules-expansion/{name}.cjs' for name in ['index','modifiers','grants','record']),
                 'campaign/square.json','examples/lantern-player.json',
                 *(str(x.relative_to(root)) for x in (root/'game').glob('*.js'))]:
        dst=temp/item
        dst.parent.mkdir(exist_ok=True)
        shutil.copyfile(root/item,dst)
    if 'const standCost=' not in (temp/'game/tactics.js').read_text():
        subprocess.run(['patch','--batch','--forward','--fuzz=0','-p1','-i',root/'evidence/production/10/stand.patch'],
                   cwd=temp,check=True)
    result=subprocess.run(['node','tests/production-dm-actions.cjs'],cwd=temp,text=True,
                          capture_output=True,timeout=120,check=True)
    assert '35 ft to 18 ft' in result.stdout
    print('Isolated public copy only. No game files or release artifacts changed.')
    print(result.stdout,end='')
