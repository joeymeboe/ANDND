"""Apply the prospective reader change only to an isolated public fixture."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

root=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as directory:
    work=Path(directory)
    shutil.copytree(root/'game',work/'game')
    for f in ['campaign/game-runtime.cjs','campaign/lockhouse-map.json','campaign/lockhouse-story.json',
              'campaign/square.json','android/AndroidManifest.xml','evidence/production/06/Post-Road.andnd',
              'tests/production-dm-visits.cjs',*['views/'+n+'.png' for n in ['talk-p','talk-l','walk-p','hero','wolf']]]:
        (work/f).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(root/f,work/f)
    if 'if(s.visits)for' not in (work/'game/area-play.js').read_text():
        subprocess.run(['patch','--batch','--forward','--fuzz=0','-p1','-i',
                        root/'evidence/production/09/visits.patch'],cwd=work,check=True)
    print('Isolated staging only. No APK or repository game edits.',flush=True)
    subprocess.run(['node','tests/production-dm-visits.cjs'],cwd=work,check=True)
    if '--browser' in sys.argv:
        subprocess.run(['node','game/build.cjs'],cwd=work,check=True)
        subprocess.run(['node',root/'tests/production-dm-dialogue-ui.cjs'],cwd=work,check=True,
                       env=dict(os.environ,ANDND_VISIT_TEST='1'))
