"""Gated retirement of previously sealed pack shells. No deployment or new identities."""
import inactive
from inactive import *
import packguard54 as guard
SOURCE='projected-pack54-v2.jsonl'
DIGEST='fd630e0ed2eae1387f94915e605b5e75961dba13d34212e0d5d46ce2bcb605f2'
FACTS='bcdce429c1c0893ff534cc9ea43c74cd5532df5b46815ba2799e6506278d3ce4'
FILES={'game/'+name+'.js' for name in ('pack-adventure66','expedition65/world','expedition65/client','campaign-catalog')}
SPAN_COUNT=13
def reviewed(selected):
 state,prior,refs,seal=original_chain(selected)
 for group in guard.previous()[10:]:
  for i,o in enumerate(pinned(group['manifest'],group['sha256'])):
   p=o['path']
   if p in selected:
    state[p]=apply(o,state[p]);prior[p].append([group['manifest'],i])
 return state,prior,refs,seal
def build(preview):
 pin(DIGEST);pin(FACTS)
 demand(checksum(D/'pack54-facts-v2.json')==FACTS,'retention facts')
 scope=guard.inventory_guard(FILES)
 inactive.original_chain=reviewed
 try:entries,ops,seals=project([(SOURCE,DIGEST,FILES)])
 finally:inactive.original_chain=original_chain
 demand(ops and len(ops)==len(FILES) and sum(len(o['ranges']) for o in ops)==SPAN_COUNT,'pack scope')
 guard.check_custody(ops)
 facts=jsonfile(D/'pack54-facts-v2.json')
 demand(facts['origin']==checksum(guard.folder/'pack-inspection.json'),'source origin')
 retained={r['path']:r for r in facts['records']}
 demand(set(retained)==FILES and sum(len(r['contracts']) for r in retained.values())==21,'missing retention contracts')
 for op in ops:
  p=op['path'];item=entries[p]
  demand(op['after'] and op['prior'] and op['phase']=='gameplay','unreviewed output')
  op['flags']=['retired pack shell, no deployment or data authority']
  b,a=item['original'],item['modified'];review=retained[p]
  demand(sha(b)==review['before'] and all(tok.encode() in a for tok in review['requirements']),'historical data obligations')
  for fact in review['contracts']:
   block=b''.join(b.splitlines(keepends=True)[fact['first']-1:fact['last']])
   demand(sha(block)==fact['sha256'] and block.decode().splitlines()==fact['text'],'contract drift')
  inputs={'game/pack-adventure66.js':b"require('./area.js')",'game/expedition65/world.js':b"require('./data.js')"}
  if p in inputs:
   demand(a.count(inputs[p])==1,'data dependency');a=a.replace(inputs[p],b'')
  demand(not re.search(rb'\b(?:module\.exports|localStorage|globalThis|window\.|require\(|import\(|eval\(|fetch\(|commit\(|fromHouse\(|start\(|function create\(|function restore\()',a),'active hook '+p)
 hold=D/'pack54-hold.json'
 if preview and not hold.exists():save(hold,scope)
 demand(jsonfile(hold)==scope,'protected input drift')
 paths=['inactive.py','packguard54.py','recover_one.py','cumulative.py']
 seals.extend(checksum(Path(__file__).with_name(name)) for name in paths)
 seals.extend([checksum(hold),FACTS,checksum(base/'4/removal-amendment.json')])
 return entries,ops,seals
if __name__=='__main__':launch('pack54',build)
