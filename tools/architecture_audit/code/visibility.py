"""Removal-only proposal. Preserve validation and refuse retired dispatch."""
from pathlib import Path
import hashlib,json,subprocess
def h(b):return hashlib.sha256(b).hexdigest()
root=Path('private/architecture-audit/4.1')
rows=[]
for path,spans in [('game/pack-adventure66.js',[(46,47,'','implicit level and active actor'),(53,58,'','local eligibility and subset assumptions')]),('game/gameplay67-engine.js',[(7,26,"    throw Error('Retired gameplay binding');\n",'remove alternate leader, availability, visibility, stale offers and settle exports. Preserve existing v1 refusal after validation.')])]:
 f=Path(path);st=f.stat();before=f.read_bytes();lines=before.splitlines(keepends=True);after=before;rs=[]
 for l,r,s,t in reversed(spans):
  i=len(b''.join(lines[:l-1]));j=len(b''.join(lines[:r]))
  cut=before[i:j]
  assert b'leader' in cut or b'function local' in cut
  rs.insert(0,dict(start=i,end=j,line=l,endLine=r,unit='byte',sha256=h(cut),operation='replace',replacement=s,symbol=t))
  after=after[:i]+s.encode()+after[j:]
 subprocess.run(['node','--check'],input=after,check=True)
 rows.append(dict(path=path,id=h(('checkout:'+path).encode()),dev=st.st_dev,ino=st.st_ino,mode=st.st_mode&0o777,before=h(before),after=h(after),ranges=rs,kind='mixed',group='visibility',rules=['3','8','13'],preserve='pack version and v2 replay rules discriminator, layouts, capacity, actor placement, backup envelope, expected-state checks and gameplay version rejection. Catalog66:48 is a validator only.',risk='Existing gameplay binding already throws on absent offer. Keep fail closed. No restore through retired gameplay.',approval=False))
out=root/'projected-visibility.jsonl'
blob=''.join(json.dumps(x,separators=(',',':'))+'\n' for x in rows).encode()
if out.exists():assert out.read_bytes()==blob
else:out.write_bytes(blob)
print(h(blob))
