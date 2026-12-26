"""Only run inside the fresh network and device namespace launched by run.py."""
import json
from pathlib import Path
import re
import runpy
import socket
import sys
import tempfile

here = Path(__file__).resolve().parent
launcher = runpy.run_path(str(here/'run.py'))
require,digest,save = (launcher[k] for k in ('require','digest','save'))
tag, = sys.argv[1:]
require(re.fullmatch(r'(boot|cold|journeyandroid|walkpay)[0-9]+',tag),'invalid run')
proof = launcher['PROOF']/tag
out = launcher['WORK']/tag
require([x[1] for x in socket.if_nameindex()]==['lo'] and not Path('/dev/bus/usb').exists()
        and not Path('/sys').exists() and Path.cwd()==out, 'offline emulator sandbox required')
doc = json.loads((proof/'proposal.json').read_bytes())
decision = json.loads((proof/'review.json').read_bytes())
require(decision['accepted'] is True and decision['author']=='chat1' and decision['reviewer']=='chat4'
        and decision['gaps']==[] and decision['proposal']==digest(proof/'proposal.json'),'review mismatch')
for file,pin in doc['inputs'].items():
    require(digest(launcher['BASE']/file)==pin,'input drift')
profile,native = doc['profile'],doc['native']
result = dict(passed=False,loopbackOnly=True,usbVisible=False,profile=profile)
try:
    device = runpy.run_path(str(here/'device.py'))
    with tempfile.TemporaryDirectory(dir='/tmp') as temp:
        wd = Path(temp)
        with device['isolated'](wd,out,result) as em:
            result.update(fresh=True,api=35,airplaneMode=True,transportVerified=True)
            print('Isolated API 35 emulator ready',flush=True)
            if profile!='boot':
                test = runpy.run_path(str(here/'instrument.py'))
                test['compare'](em,em.wd,out,result,dict(java=launcher['JAVA'],build=launcher['BUILD'],
                    jar=launcher['JAR'],apk=launcher['WORK']/native/'ANDND-effects-dev74.apk',app=launcher['APP']))
    result['passed']=True
except Exception as error:
    result['failure']=str(error)[-600:]
    raise
finally:
    save(out/'observed.json',result)
