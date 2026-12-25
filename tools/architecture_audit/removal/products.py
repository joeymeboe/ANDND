"""Detect exact approved retired byte ranges in authorized generated root artifacts only."""
from supplemental import *
import zipfile,io
def products():
 meta=catalog()
 ledger={r['path']:r for r in read(base/'1.3/members.jsonl') if r['parent'] is None and '/' not in r['path'] and r['path'].endswith(('.apk','.html'))}
 for p in sorted(os.listdir('.')):
  if not p.endswith(('.apk','.html')):continue
  r=ledger[p];m=meta[r['id']]
  demand(r['status']=='approved' and m['path']==p,'provenance')
  data=inventory.content(m,audit_policy);demand(sha(data)==r['sha256'],'product drift')
  if p.endswith('.apk'):
   with zipfile.ZipFile(io.BytesIO(data)) as z:
    members={i.filename:z.read(i) for i in z.infolist() if i.filename.endswith(('.js','.html')) and i.file_size<30000000}
  else:members={p:data}
  yield m,data,members
def samples():
 first,items,ops,seal=prepare()
 blob=get(base/'recovery/baseline.bin')
 refs={}
 for o in first+ops:
  if o['phase']!='gameplay' or not o['path'].endswith(('.js','.cjs')):continue
  b=o['backup'];raw=items[o['path']]['original'] if o in ops else zlib.decompress(blob[b['offset']:b['offset']+b['length']])
  demand(sha(raw)==o['before'],'bad source')
  for s in o['ranges']:
   val=raw[s['start']:s['end']]
   if len(val)<160:continue
   demand(sha(val)==s['sha256'],'range')
   refs[val]=dict(path=o['path'],symbol=s.get('symbol'),digest=sha(val),length=len(val))
 return refs
def collect():
 refs=samples();compiled=re.compile(b'|'.join(map(re.escape,sorted(refs,key=len,reverse=True))))
 cache={};out=[]
 for m,data,members in products():
  facts=[]
  for name,body in members.items():
   k=sha(body)
   if k not in cache:cache[k]=[dict(refs[m.group()],offset=m.start()) for m in compiled.finditer(body)]
   facts.extend(dict(f,member=name)for f in cache[k])
  out.append(dict(path=m['path'],id=m['id'],before=sha(data),proof=facts,members={name:sha(b)for name,b in members.items()}))
  print(m['path'],len(facts),len(members),flush=True)
 save(D/'products.json',out)
if __name__=='__main__':collect()
