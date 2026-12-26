"""Exercise the import policy without reading actual ignored files."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[2]
env = {k:v for k,v in os.environ.items() if not k.startswith('GIT_')}

with tempfile.TemporaryDirectory() as directory:
    folder = Path(directory)
    def run(*args, data=b'', code=0):
        result = subprocess.run(args, cwd=folder, input=data, env=env, stdout=subprocess.PIPE)
        if result.returncode != code:
            raise SystemExit(f'Unexpected status {result.returncode} from {args[0:2]}')
        return result.stdout

    run('git', 'init', '-q')
    for name in ('.gitignore', '.gitattributes'):
        shutil.copy(root/name, folder/name)
    ignored = ['private/a.json', '.codex-attachments/a.md', 'app/build/cache.json', 'app/a.jks',
               'android/a.apk', 'game/saves/hero.json', 'tests/.env', 'tools/model.gguf',
               'tools/android.avd/system.img', 'evidence/phone.json', 'tools/cache.jar',
               'app/local.properties', 'campaign/private/a.json', 'game/a.pdf', 'draft/notes.md',
               'tools/universal_effects/dispatch.js', 'tools/universal_effects/dev/mobile.py',
               'tools/universal_effects/dev/package.py', 'tools/universal_effects/dev/restart/run.py',
               'tests/downloadable-content-android.sh']
    allowed = ['gradlew','gradlew.bat','gradle/wrapper/gradle-wrapper.jar','WINDOWS.md','game/scene.bin',
               'app/build.gradle','tools/studio/assets.cjs','tests/check.py','design/production/private-github-windows.md']
    paths = ('\n'.join(ignored+allowed)+'\n').encode()
    actual = run('git','-c','core.excludesFile=','check-ignore','--stdin',data=paths).decode().splitlines()
    if actual != ignored:
        raise SystemExit('Unexpected ignore selection')
    run('git','add','.gitignore','.gitattributes')
    audit = (sys.executable,'-B',str(root/'tools/repository/check.py'))
    def add(path, value=b'', mode='100644'):
        oid = run('git','hash-object','-w','--stdin',data=value).decode().strip()
        run('git','-c','core.protectNTFS=false','update-index','--add','--cacheinfo',mode,oid,path)

    add('tools/universal_effects/reviews/check.pin', b'0'*64+b'\n')
    add('tools/universal_effects/records.pin', b'1'*64)
    run(*audit)
    add('tools/universal_effects/reviews/extra.pin', b'0'*64+b'\nextra')
    add('tests/unknown.pin', b'0'*64)
    add('game/lower/demo.js')
    add('game/Lower/other.js')
    add('tests/aux.md')
    add('tests/key.py', b'gh' + b'p_' + b'X'*40)
    add('tests/link.py', b'target', '120000')
    add('private/hidden.json')
    add('tools/big.txt', b'a'*(50*1024**2))
    add('gradle/wrapper/gradle-wrapper.jar',b'unverified')
    result = json.loads(run(*audit,code=1))
    errors = {row[0] for row in result['errors']}
    if errors != {'game/lower/demo.js','tests/aux.md','tests/key.py','tests/link.py','private/hidden.json',
                  'tools/big.txt','gradle/wrapper/gradle-wrapper.jar',
                  'tools/universal_effects/reviews/extra.pin','tests/unknown.pin'}:
        raise SystemExit(f'Unexpected refusals {errors}')
    print(f'{len(ignored)} ignored, {len(allowed)} included, clean index accepted, {len(errors)} unsafe entries refused.')
