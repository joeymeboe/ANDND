"""Run public, disposable active-path probes only. Never build or use a live reader."""
import hashlib,json,subprocess,os,sys
from pathlib import Path
D=Path('private/architecture-audit/5.4');O=D/'code'; c=json.loads((D/'ui/criteria.json').read_text())
hashfile=lambda f:hashlib.sha256(Path(f).read_bytes()).hexdigest()
report=json.loads((O/'incremental.json').read_text()) if sys.argv[1:] else {}
cases={'spell-levels/2/warp-sense':'Synthetic spell replay and recipient isolation, both seats and ranks 2 to 7',
       'movement-prefix':'Worker movement prefix, stop, endpoint and actor changes, pending and stale rejection',
       'optional-rules-host':'Local preference journal acceptance, invalid inputs and retention through reopen',
       'overnight-area':'Group offer parity and single charge on replay across two seats',
       'overnight-world-join':'Synthetic conflicting event, access, payment and joined reader',
       'expedition-handoff':'Two processes, exact pending and confirmation heads, stale inputs and tampered history rejected'}
for name,reason in cases.items():
 if sys.argv[1:] and name not in sys.argv[1:]:continue
 id='tests/'+name+'.cjs'
 cmd=['node',id] if name!='expedition-handoff' else ['bash','-o','pipefail','-c','node tests/expedition-handoff.cjs --write | node tests/expedition-handoff.cjs --resume']
 src=hashfile(id)
 r=subprocess.run(cmd,env={'LANG':'C','PATH':os.environ['PATH']},capture_output=True,timeout=120)
 print(id,r.returncode,flush=True)
 if r.returncode:
  print([i[:120]for i in r.stderr.decode().splitlines() if 'Error' in i or id in i][:3]);continue
 a=dict(id=id,source=src,observed=reason,verified=True,command=cmd,stdout=hashlib.sha256(r.stdout).hexdigest(),stderr=hashlib.sha256(r.stderr).hexdigest())
 proof=O/('active-'+name.replace('/','_')+'.json');proof.write_text(json.dumps(a,indent=1)+'\n')
 report[id]=dict(criterion=c[id]['criterion'],source=src,status='passed',proof=hashfile(proof),proofFile=str(proof),reason=reason)
(O/'incremental.json').write_text(json.dumps(report,indent=1)+'\n')
