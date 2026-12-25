"""Independent, static chain check. Only sealed public game/campaign bytes."""
from pathlib import Path
import hashlib,json,zlib,subprocess,sys
P=Path('private/architecture-audit');A=P/'4.1';D=P/'5.4/code'
h=lambda b:hashlib.sha256(b).hexdigest()
def rows(file):return [json.loads(s) for s in file.read_text().splitlines()]
def apply(r,data):
 assert h(data)==r['before']
 for op in sorted(r['ranges'],key=lambda x:-x['start']):
  i,j=op['start'],op['end']
  assert h(data[i:j])==op['sha256']
  data=data[:i]+op.get('replacement','').encode()+data[j:]
 assert h(data)==r['after']
 return data
def check(name):
 ops=A/('operations-'+name+'.jsonl');manifest=h(ops.read_bytes())
 journal=A/('application-'+manifest+'.jsonl')
 records=rows(journal);verified={r['id']:r['after']for r in records if r['state']=='verified'}
 report={}
 with (P/'recovery/baseline.bin').open('rb') as recovery:
  for r in rows(ops):
   path=Path(r['path'])
   assert path.parts[0]in ('game','campaign') and '..'not in path.parts and path.resolve()==path.absolute()
   assert r['path']==r['backup']['path'] and r['id']==r['backup']['id']
   proposal=A/r['source']
   assert h(proposal.read_bytes())==r['sourceHash']
   original=rows(proposal)[r['index']]
   for span in original['ranges']:
    if not span['replacement']:span['operation']='delete'
   assert all(r[k]==original[k] for k in ('path','id','before','after','ranges','mode'))
   b=r['backup'];recovery.seek(b['offset']);data=zlib.decompress(recovery.read(b['length']));assert h(data)==b['sha256']
   for file,i in r['prior']:
    prev=rows(A/file)[i]
    assert prev['path']==str(path);data=apply(prev,data)
   assert any(x['id']==r['id']and x['state']=='intent' and x['before']==h(data) for x in records)
   current=apply(r,data)
   assert current==path.read_bytes() and verified[r['id']]==h(current)
   assert path.stat().st_mode&0o777==r['mode']
   subprocess.run(['node','--check'],input=current,check=True)
   report[str(path)]=dict(prior=len(r['prior']),before=r['before'],after=r['after'],original=b['sha256'],ranges=len(r['ranges']))
 assert len(report)==len(verified)==len(rows(ops))
 body=dict(manifest=manifest,journal=h(journal.read_bytes()),reviewed=report,scope='Static only. Intended and verified journal entries, exact public sealed originals, prior chains, scoped ranges, current bytes, mode and parse. No historical execution, publication or restore.')
 dest=D/(name+'-verified.json')
 text=json.dumps(body,indent=1)+'\n'
 if dest.exists():assert dest.read_text()==text
 else:dest.write_text(text)
 print(name,h(text.encode()),len(report),sum(a['ranges'] for a in report.values()))
for name in sys.argv[1:]:check(name)
