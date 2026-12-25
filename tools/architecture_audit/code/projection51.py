"""Preserve inert legacy field and validation facts. Never evaluate a player."""
from pathlib import Path
import json,hashlib,re,subprocess,sys
base=Path('private/architecture-audit/4.1')
h=lambda b:hashlib.sha256(b).hexdigest()
part='projection'
spec={'game/party73-house.js':[(9,52,'debit and rebuild gear in place'),(53,131,'restrict party, gates, sheet, buffs and class projections')]}
rows=[];facts=[]
for path,spans in spec.items():
 f=Path(path);st=f.stat();before=f.read_bytes();lines=before.splitlines(keepends=True);after=before;rs=[]
 for l,r,t in reversed(spans):
  i=len(b''.join(lines[:l-1]));j=len(b''.join(lines[:r]))
  cut=before[i:j]
  assert cut.count(b'{')==cut.count(b'}')
  rs.append(dict(start=i,end=j,line=l,endLine=r,unit='byte',sha256=h(cut),operation='replace',replacement='',symbol=t))
  after=after[:i]+after[j:]
  facts.append(dict(path=path,span=[l,r],sha256=h(cut),fields=sorted(set(re.findall(r'\b[A-Za-z_$][\w$]*',cut.decode()))),literals=re.findall(r"'([^'\n]*)'|\b(\d+)\b",cut.decode()),validation=[z.strip() for z in cut.decode().splitlines() if 'check(' in z or 'award.queue' in z or 'a.hitDice<=' in z]))
 subprocess.run(['node','--check'],input=after,check=True)
 rows.append(dict(path=path,id=h(('checkout:'+path).encode()),dev=st.st_dev,ino=st.st_ino,mode=st.st_mode&0o777,before=h(before),after=h(after),ranges=rs,kind='mixed',group='projection',rules=['3','8','13'],preserve='Unreferenced nonexported projections only. Historical wire fields, validation facts and recovery constraints in '+part+'-facts.json. Exact source remains in sealed audit recovery only. No change to saves, authenticated readers, House rules or canonical class helpers.',risk='Former transfer projection mutated nested references, altered effects, required advancement and selected a resource subset. It is unsafe for restore. Use full verified identity and prior evidence or refuse.',approval=False))
for name,data in [(part+'-facts.json',json.dumps(dict(records=facts,notes=['Only historical comparison. No active player, launch or migration authority. Keep archived creator2 sheet v1 with houseVersion 1, immutable initial grants, linked play and exact expected command results.','Spent grants and owned loot stay attributed. Supplies tracked both loose and nested. Water debit 400 hundredths, empty skin remains. Blessed vial 100 hundredths. Do not recredit original quantities.','Old intermediate projection assumed emerged, unbound, alive and empty advancement queue. Historical constraints only. Preserve real effects, slots, armor, initiative, charges, aid, strain, buffs, fatigue and clock at exact prior values on resume. Never reconstruct missing values from these labels.']),indent=2)),('projected-'+part+'.jsonl',''.join(json.dumps(x,separators=(',',':'))+'\n' for x in rows))]:
 f=base/name
 if f.exists():assert f.read_text()==data
 else:f.write_text(data)
 print(f,h(data.encode()))
