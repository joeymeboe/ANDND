"""Generate a bounded removal-only ledger. Inspect bytes without evaluating legacy code."""
import json,hashlib,subprocess
from pathlib import Path
P=Path('private/architecture-audit');A=P/'4.1'
inspection=json.loads((P/'5.4/ui/factory-inspection.json').read_text())
sha=lambda x:hashlib.sha256(x).hexdigest()
def emit(p,text):
 if p.exists():assert p.read_text()==text,p
 else:p.write_text(text)
rows=[];contracts=[]
def propose(name,edits,preserve,check):
 path='campaign/'+name+'.cjs';p=Path(path)
 assert p.resolve()==p.absolute() and p.stat().st_nlink==1
 data=p.read_bytes();st=p.stat();lines=data.splitlines(keepends=True)
 assert sha(data)==inspection['sources'][path]
 after=data;end=len(data);ranges=[]
 for a,b,label,t in sorted(edits,reverse=True):
  assert 1<=a<=b<=len(lines)
  i=sum(map(len,lines[:a-1]));j=sum(map(len,lines[:b]))
  assert j<=end;end=i
  ranges.append(dict(start=i,end=j,line=a,endLine=b,unit='byte',sha256=sha(data[i:j]),operation='replace',replacement=t,symbol=label))
  # Save historical field checks and identities as data, not an executable copy.
  facts=[s.strip() for s in data[i:j].decode().splitlines() if any(t in s for t in ['check(','assert','throw Error','expected','hash(','digest(','verify(','validate(','canonical(','history','head:','revision:','fields(','limits(','version:','restore(','commands','cache.get(','writeFileSync(','readFileSync('])]
  contracts.append(dict(path=path,lines=[a,b],sha256=sha(data[i:j]),checks=facts,condition=preserve))
  after=after[:i]+t.encode()+after[j:]
 subprocess.run(['node','--check'],input=after,check=True)
 assert all(k.encode() in after for k in check),path
 rows.append(dict(path=path,id=sha(('checkout:'+path).encode()),dev=st.st_dev,ino=st.st_ino,mode=st.st_mode&0o777,before=sha(data),after=sha(after),ranges=ranges,kind='mixed',group='factory54',rules=['3','8','13','32'],preserve=preserve,risk='Unreachable prior command interfaces. Keep sealed original and factory54-facts-v3.json checks. Incomplete replay must refuse before returning a game or writing any progress.',approval=False))
def refuse(what,indent=2):return ' '*indent+"throw Error('"+what+" unavailable.');\n"
propose('consequences/bridge',[(2,2,'obsolete trusted control promotion',''),(35,56,'adapter, wrap, open, restore and returned options, apply and submit',refuse('Campaign replay'))],
 'Keep actor and consequence validation, clock equality, world/source identity, previous exact journal and checkpoint comparisons. No step authorization.',
 ['actors.validate(state)','core.create(s.seconds)','journal.digest','Campaign replay unavailable'])
propose('content-packs/host',[(21,21,'missing request call; retain unconditional unavailable protocol',"   return {state:'unavailable'};\n")],
 'Keep exact unavailable response after close or any request. No installation, storage, data reader or transport changes.',
 ["state:'unavailable'",'module.exports={open}'])
propose('continuity63',[(36,38,'step/options session and checkpoint return',refuse('Campaign replay')),(42,45,'unavailable journal replay',refuse('Campaign replay'))],
 'Keep original checkpoint validation, exact 50,000-command cap, history, world digest, party and journal facts. Only the original sync engine accepts an active checkpoint.',
 ['commands.length<=50000','sync.inspect(cp)','module.exports={open,restore,digest}'])
propose('dm-session40',[(87,87,'unavailable reader cannot open private content',"module.exports={open(){throw Error('Campaign choice unavailable.')}};\n"),(55,57,'unavailable start for archived session',''),(60,79,'choices and advance of missing campaign reader',refuse('Campaign choice',4))],
 'Preserve audited admission, source pin, permissions, saved revision, tag, command counts, role and audience requirements and check of final replay. No replay can return a newly verified state.',
 ['tag(saved)===expected','commands.length<=A.maxHistory','history.length<=A.maxHistory','guarded(restore)'])
propose('player37-play',[(1,1,'retire obsolete writing guidance',''),(4,5,'retire unused legacy content imports',''),(34,38,'unreachable relay writer',''),(19,20,'newRun resume of missing player',refuse('Historical replay'))],
 'Keep exact digest, canonical body, receipt, seed, expected save and historical file bounds. No private files read or written.',
 ['digest(data)===receipt','A.canonical(doc)===data'])
propose('production-market',[(86,93,'game.create and retired dialogue command replay in upgrade',refuse('Market decision',4)),(121,124,'retired action replay',refuse('Market decision',4)),(126,126,'withdraw exposed stale market methods',refuse('Market decision'))],
 'Keep catalog, stock, weights, vendor schedule, quotes, value checks, basis, hash, history cap and no duplicate purse rule. Inert records retain prior outcomes and receipt requirements.',
 ['base.restore(text,head)','v.history.length<=4095','hash(text)===head','module.exports={catalog,compile}'])
propose('production-world-post',[(81,90,'rebuild through missing create, options and commands',''),(99,101,'unavailable Post Road command replay',refuse('Post Road checkpoint',4)),(103,103,'retire unusable Post Road player return',refuse('Post Road checkpoint'))],
 'Retain authored scenario, source pins, clock and role crosschecks, basis, canonical body, exact history, save text and expected-head requirements.',
 ['A.canonical(v)===text','reader.elapsed===world.time','a.digest===','module.exports={connect,connectPaid}'])
propose('runtime64/battle',[(2,3,'obsolete adapter description',''),(5,6,'unused event and combat dependencies',''),(25,25,'remove missing start, choices and advance aliases','throw Error(\'Retired battle binding.\');\n')],
 'Preserve existing actor measurements, chronological feedback and historical shared clock reference. No battle factory, turn command or synthetic profile.',
 ['F.timeline(rows)','C.profile(a)','Retired battle binding.'])
propose('runtime64/index',[(5,5,'unused battle factory dependency',''),(14,14,'withdraw retired reader recommendation',"  if(p.version!==1)throw Error('runtime64 supports version 1 only.');\n"),(28,37,'unavailable start, locate, view and mutable session',refuse('Historical campaign')),(41,49,'unavailable session.commit replay',refuse('Historical campaign'))],
 'Keep version, verified authored facts, goals, seed bounds, party data shape, snapshot and revision checks. Inert requirements retain ordered history and equal final save.',
 ['verify(copy(input))','Invalid session','Invalid party','Incompatible save','snapshot.pack!==pack.revision'])
emit(A/'factory54-facts-v3.json',json.dumps(dict(contracts=contracts,scope='Original exact bytes remain in sealed recovery with prior operation lineage. These checks alone cannot establish replay.'),indent=1)+'\n')
def output(name,rows):
 p=A/('projected-'+name+'.jsonl')
 emit(p,''.join(json.dumps(r,separators=(',',':'))+'\n'for r in rows));print(name,sha(p.read_bytes()),len(rows),sum(len(r['ranges'])for r in rows))
output('factory-campaign54-v3',rows)
game=A/'projected-factory-game54-v2.jsonl'
if game.exists():
 extra=list(map(json.loads,game.read_text().splitlines()))
 assert len({x['path']for x in rows+extra})==len(rows+extra)
 for r in extra:
  assert r['path'].startswith('game/')and not r['approval']
  data=Path(r['path']).read_bytes();assert sha(data)==r['before']
  for op in r['ranges']:
   i,j=op['start'],op['end'];assert sha(data[i:j])==op['sha256']
   data=data[:i]+op['replacement'].encode()+data[j:]
  assert sha(data)==r['after']
  subprocess.run(['node','--check'],input=data,check=True)
 output('factory54-v3',rows+extra)
