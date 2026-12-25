"""5.1 source join only. Never create a crossing or run a game."""
from readers import *
def collect():
 path='campaign/adventures/pool-road-preview/'
 pack=obj(path+'pack.json');world=obj(path+'world.json')
 [survey]=[v for v in world['surveys'] if v['id']=='village']
 [anchor]=[v for v in json.loads(survey['text'])['actions']if v['id']=='E7']
 [event]=[v for v in pack['events']if v['id']==survey['bindings']['E7']]
 [area]=[v for v in pack['areas']if v['id']==event['area']]
 layer,y,x=anchor['at']
 require(anchor['verb']=='inspect' and event['at']==[x,y] and area['grid'][y][x]=='.','E7')
 fixtures=[v for v in json.loads(world['furniture'])if v['map']=='village' and v['floor']==layer and v['label']=='Death House']
 edges={(v['x'],v['y'])for v in fixtures if v['blocks']}
 require(edges=={(a,b)for a in range(100,108)for b in range(41,47)},'exterior')
 neighbors=[[a,b]for a,b in [(x-1,y),(x+1,y),(x,y-1),(x,y+1)]if area['grid'][b][a]=='.' and (a,b) not in edges]
 require(b'[99,45]' in read('tests/world75-party.cjs'),'arrival')
 mine=obj(base/'4.1/inert.json')
 return dict(source=[ref(path+k+'.json')for k in ('pack','world','interiors')],actor=event['at'],actorProof='tests/world75-party.cjs:57-73',area=area['id'],generalSpawn=area['spawn'],survey=anchor,exterior=dict(cells=len(edges),x=[100,107],y=[41,46],westStreetNeighbors=neighbors,threshold='Portico named exterior, no House exterior walk mesh. Use authored reverse endpoint and actual lawful plan. Source event only inspects. No new enter permission from furniture.',references=['campaign/dm-house43.cjs:531-536','campaign/dm-house-crossings43.cjs:89','evidence/production/world74/source/receipt.md:12','evidence/production/world75/receipt.md:7-11']),encounters=[{k:r[k]for k in ('id','source','area','at','foe','requires','effects')} for r in pack['encounters']],mine=dict(data='4.1/inert.json#tables.encounters',variantCount=len(mine['tables']['encounters']),counts=mine['pack']['encounters']),interface='campaign/shared-world/data.cjs load() supplies validated, serializable data to shared-world/index.cjs compile(load()) through the same worker shim. No source strings interpreted as logic. Keep the base House generation separate and preserve old heads on resume. New world revision on first accepted command only.')
if __name__=='__main__':
 data=collect()
 path=base/'5.1/frontage.json'
 body=json.dumps(data,indent=2,sort_keys=True).encode()+b'\n'
 if path.exists():require(path.read_bytes()==body,'drift')
 else:
  with path.open('xb')as f:f.write(body)
 print(sha(body),data['exterior']['westStreetNeighbors'])
