"""Final grouped dormant default review. No gameplay restoration."""
import level
from inactive import *
def build(preview):
 entries,ops,seals=level.build(preview)
 retention=D/'projection-retention.json'
 demand(checksum(retention)=='b808fc2cae801f5fa3c7c6875815d8d0eaa0a8d67660c04b9d7cd563a8e75e87','missing prior guards')
 facts=D/'projection-facts.json'
 demand(checksum(facts)=='f6c50ce8be64f4aceb5c0d919d7034c3508fe4f53c7a6fb69b74a6472bcbecec','projection review')
 group,edits,basepins=project([
 ('projected-defaults-v2.jsonl','f1549754f169e8587587bcf0647f21aeeec8729978d78281d587cb9683431998',{'game/expedition65/world.js','game/world72.js','game/party73.js','game/party73-cards.js','game/party73-pugilist.js'}),
 ('projected-projection.jsonl','77f6fbd472ccbf087bcfa5e1c4dd56ad062b7cdeffc7155b444b6fdcf718acc2',{'game/party73-house.js'})])
 demand(basepins==seals[:3],'baseline drift')
 entries.update(group);ops.extend(edits)
 demand(len(entries)==len(ops)==7 and sum(len(o['ranges'])for o in ops)==12,'census')
 for o in ops:
  demand(o['prior'] and o['after'] and o['kind']=='mixed','prior or partial')
  for s in o['ranges']:
   demand(s.get('replacement','').strip() in ('',"throw Error('Retired expedition gameplay');","throw Error('Retired campaign renderer');",'const room=s=>pack.areas[s.area];'),'non-removal')
 mine=entries['game/expedition65/world.js']
 for token in [b'const props=',b'function objective(',b"const revision='mine-2014-v1'"]:
  demand(token in mine['modified'],'data loss')
 demand(mine['original'].split(b"const revision='mine-2014-v1'")[1]==mine['modified'].split(b"const revision='mine-2014-v1'")[1],'replay change')
 spans={(s['line'],s['endLine'],s['sha256'])for s in ops[-1]['ranges']}
 demand(spans=={(*r['span'],r['sha256']) for r in jsonfile(facts)['records']},'facts mismatch')
 return entries,ops,seals+[checksum(retention),checksum(facts),checksum(Path(level.__file__))]
if __name__=='__main__':launch('defaults',build)
