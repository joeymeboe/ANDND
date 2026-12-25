"""Disconnected checks for Python handoff and publication boundaries."""
import sys,json,runpy
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,'tools')
from handoffs.architecture import guard, ROOT
from handoffs.store import require
out=[]
def refuses(name,fn):
    try:fn()
    except ValueError: out.append(dict(name=name,expected='refuse',actual='refuse'))
    else:raise AssertionError(name)
guard(ROOT,['design/notes.md'],'notes','writer')
out.append(dict(name='unrelated handoff unaffected',expected='allow',actual='allow'))
guard(ROOT,['game/'],'unit','writer')
out.append(dict(name='authorized development preflight',expected='allow',actual='allow'))
doc=dict(base={},files={'game/f.cjs':'x'},version='1',checks=[],dependencies={})
refuses('missing changed-file evidence',lambda:guard(ROOT,doc['files'],'unit','writer',doc))
doc['checks']=[dict(valid=True,paths=['game/f.cjs'])]
refuses('unapproved scoped submission',lambda:guard(ROOT,doc['files'],'unit','writer',doc))
refuses('unapproved acceptance',lambda:guard(ROOT,doc['files'],'unit','writer',doc,'reviewer'))
p=runpy.run_path('android/publish.py')
from unittest.mock import MagicMock
from hashlib import sha256
from xml.etree import ElementTree
man=ElementTree.parse(ROOT/'android/AndroidManifest.xml').getroot()
apk=MagicMock()
apk.name='ANDND-'+man.get(p['NS']+'versionName')+'.apk'
apk.absolute.return_value=ROOT/apk.name
apk.is_symlink.return_value=False
apk.stat.return_value.st_size=4
apk.read_bytes.return_value=b'test'
with patch('subprocess.run',side_effect=[None,ValueError('gate')]) as runner:
    refuses('direct publisher before any feed access',lambda:p['publish'](apk,False))
    assert runner.call_count==2
    from unittest.mock import call
    assert runner.call_args_list[0]==call(['python3','-I','-B',str(ROOT/'android/check-artifact.py'),'--release',str(apk)],check=True)
    runner.assert_called_with(['node',str(ROOT/'tools/architecture_audit/guidance/gate.cjs'),'publish'],check=True,
        input=json.dumps(dict(file=apk.name,sha=sha256(b'test').hexdigest())),text=True)
print(json.dumps(out))
