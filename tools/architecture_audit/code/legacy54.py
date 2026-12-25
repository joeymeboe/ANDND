"""Removal proposal only. Keep source validators and immutable data intact."""
from pathlib import Path
import json,hashlib,subprocess,re
B=Path('private/architecture-audit/4.1')
sha=lambda b:hashlib.sha256(b).hexdigest()
spec={
'game/dm-world.js':('Independent story owner. Compiles player command API, RNG, branching travel and endings including platform-independent speech commands. Production-world-import returns this API after data validation.',[
 (218,246,'remember meet create'),(281,374,'legal options announce apply settle advance'),(405,464,'view request say step'),
 (480,480,'exported gameplay entry','create,view,'),(480,480,'exported decision methods','request,say,step,'),(488,488,'writer empty-store auto-start')]),
'campaign/production-world.cjs':('A command-line sequence of arbitrary authored action IDs drives the independent world via game.create and game.step.',[(4,14,'launch walk and CLI'),(15,15,'command export',',walk')]),
'campaign/production-market.cjs':('Independent market controller predecessor and direct CLI. Preserve original upgrade and replay safety checks.',[(80,80,'move alias'),(130,139,'market player CLI')]),
'campaign/production-world-post.cjs':('Orphan command forwarding closure. Keep source definition, grant constraints and historical comparison.',[(76,76,'apply alias')]),
'campaign/runtime64/battle.cjs':('Disconnected legacy foe projection assigns count, DEX modifier and piercing to every authored encounter. Original profile inputs and dice expression preserved as inert evidence. Keep ordinary sheet and feedback readers.',[(16,20,'profile')]),
'campaign/production-world.html':('Inactive registration of independent command engine.',[(142,142,'world player script')])}
rows=[];facts=[]
for path,(risk,spans) in spec.items():
 p=Path(path);assert p.resolve()==p.absolute() and p.stat().st_nlink==1
 st=p.stat();b=p.read_bytes();lines=b.splitlines(keepends=True);rs=[];after=b
 for l,r,label,*needle in spans:
  assert r<=len(lines),(path,r,len(lines))
  start=len(b''.join(lines[:l-1]));end=len(b''.join(lines[:r]))
  if needle:
   n=needle[0].encode();assert b[start:end].count(n)==1
   start=b.index(n,start,end);end=start+len(n)
  q=b[start:end]
  rs.append(dict(start=start,end=end,line=l,endLine=r,unit='byte',sha256=sha(q),operation='replace',replacement='',symbol=label))
  facts.append(dict(path=path,span=[l,r],label=label,digest=sha(q),ids=sorted(set(re.findall(r'\b[A-Za-z_$][\w$]*',q.decode()))),constraints=[line.strip() for line in q.decode().splitlines() if any(needle in line for needle in ('check(','valid(','fields(','expect','foe.damage','keys('))],literals=re.findall(r"'([^'\n]*)'|\b(\d+)\b",q.decode())))
 rs.sort(key=lambda q:-q['start']);tail=len(b)
 for q in rs:
  assert q['end']<=tail;tail=q['start'];after=after[:tail]+after[q['end']:]
 if p.suffix!='.html':subprocess.run(['node','--check'],input=after,check=True)
 if path=='game/dm-world.js':
  assert b'function step(' not in after and b'function create(' not in after and b'{basis,packet,save,restore}' in after
  assert b'check(d.quests.every' in after and b'check(s.head===v.head' in after
 rows.append(dict(path=path,id=sha(('checkout:'+path).encode()),dev=st.st_dev,ino=st.st_ino,mode=st.st_mode&0o777,before=sha(b),after=sha(after),ranges=rs,kind='mixed',group='legacy-world',rules=['3','8','13','17','32'],preserve='Keep source constraints, versioned data, fixtures, grants and immutable format evidence. Restore remains fail closed where replay is unavailable. No private data or live copies. See legacy-world-facts.json.',risk=risk,approval=False))
for name,data in [('legacy-world-facts.json',json.dumps(dict(records=facts,notes=['Replay needs trusted external receipt, exact prior command heads, witnesses, clocks, role and balance facts. Never trust a historical view or import fabricated replacements.','Original content, data schema, role definitions and grants remain. The unavailable legacy reader cannot write or promote data.']),indent=2)),('projected-legacy-world.jsonl',''.join(json.dumps(r,separators=(',',':'))+'\n' for r in rows))]:
 p=B/name
 if p.exists():assert p.read_text()==data
 else:p.write_text(data)
 print(p,sha(data.encode()))
