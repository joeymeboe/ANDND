"""No gameplay imports. Keep 14 prior decisions, package membership and deployment metadata distinct."""
from inactive import *
import recover_one
folder=base/'5.4/inventory'
def confirmed(path,digest):
 demand(checksum(path)==digest,'pin drift '+str(path))
 return jsonfile(path)
def protected():
 old=confirmed(D/'final54-hold.json','def23e46059245cea4a5c25c9a20312180f82a97a27ac692fda5dd17495d4e78')
 roots=('private/zerotier44/release146a','private/zerotier44/release153a')
 seen={}
 for m in read(inventory.entries):
  p=m['path']
  if p not in roots and not p.startswith(tuple(t+'/' for t in roots)):continue
  target=Path(p);s=target.lstat()
  demand(target.resolve()==target.absolute() and all(m[k]==getattr(s,'st_'+k) for k in ('dev','ino','mode','size','mtime_ns','ctime_ns','nlink')),'deployment metadata drift '+m['id'])
  seen[p]=m['id']
 demand(len(seen)==old['metadata'] and sha(row(seen).encode())==old['stages'],'held roots')
 demand(checksum(folder/'pause54.bin')==old['seal'],'prior custody')
 return old['stages']
def previous():
 doc=confirmed(base/'4/removal-amendment.json','27e717c9c099b98d347c577eedddfffaa9cb284f96eb6ab0805df82c4712453c')
 demand(doc['accepted'],'not accepted')
 for k,digest in doc['pins'].items():demand(checksum(base/(k+'.json'))==digest,'previous pin '+k)
 proofs=jsonfile(base/'4.3/cumulative.json')['batches']+[jsonfile(base/('4.3/'+k+'-delta.json'))['current'] for k in ('inactive','defaults','final54','bell54')]
 demand(len(proofs)==14 and sum(p['count'] for p in proofs)==doc['operations'],'prior count')
 for proof in proofs:
  name=proof['manifest'];suffix=name[10:-6]
  ops=pinned(name,proof['sha256'])
  demand(len(ops)==proof['count'],'prior operation count')
  a=confirmed(D/('coordinator'+(suffix or '-approval')+'.json'),proof['approval'])
  e=confirmed(D/('operations'+suffix+'-proof.json'),proof['proof'])
  demand(validate_request(a,proof['sha256'],ops)==ops and a['proof']==proof['proof'] and e['verified']==len(ops) and e['manifest']==proof['sha256'],'previous approval')
  demand(checksum(D/proof['journal'])==proof['journalSha'],'previous journal')
  demand(get(D/proof['journal'])==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after']))for o in ops).encode(),'previous actions')
 return proofs
def inventory_guard(selected):
 evidence=confirmed(folder/'consumer-evidence.json','9568a17246907ecf90a314927d5b99d16e475795f761ae5aa52af7b5b0a270dd')
 candidate=confirmed(folder/'candidate.json','1fce8f06cfd038d16c686555715e6f977c6bab261579ec3cabac998324193c73')
 snap=confirmed(folder/'pack-inspection.json','aaf08a79aba2132e80f3e8633c56a92de78d6c421dad2d3e79c7d0b717d9ecd5')
 demand(selected<=set(snap['chain']),'outside static review')
 groups={'client':evidence['client'],'worker':evidence['worker'],'desktop':list(candidate['inventory'])}
 demand([len(s) for s in groups.values()]==[88,289,324],'membership drift')
 active=set().union(*groups.values())
 for f in ('41','53'):
  reader='campaign/offline/runtime/reader'+f+'.json';active.update(jsonfile(Path(reader)));active.add(reader)
 active.update('campaign/playtesting70/registered.cjs campaign/playtesting70/model.cjs campaign/playtesting70/index.cjs campaign/import63r/index.cjs campaign/exceptions71/coverage.py campaign/catalog66/index.cjs game/expedition65/data.js'.split())
 demand(selected.isdisjoint(active),'reader overlap')
 generated={'campaign/offline/pack/'+f for f in ('content.bin','content.json','bindings.cjs')}
 files={}
 for f in sorted(active-generated):
  safe(f);demand(f.startswith(('game/','campaign/')) and Path(f).suffix in ('.js','.cjs','.json','.css','.html','.py'),'source classification '+f)
  files[f]=checksum(Path(f))
 for f in ('campaign/playtesting70/model.cjs','campaign/import63r/index.cjs','campaign/exceptions71/coverage.py','game/build.cjs','campaign/catalog66/index.cjs'):
  text=get(Path(f))
  demand(all(s not in text for s in (b'pack-adventure66',b'gameplay67-engine',b'expedition65/combat',b'PackAdventure66')),'legacy link '+f)
 return dict(guard=protected(),membership={k:len(v) for k,v in groups.items()},inputs=files,excluded=sorted(selected))
def check_custody(ops):
 index=recover_one.originals();recover_one.add_inactive(index);recover_one.add_final(index);recover_one.add_bell(index)
 demand(len(index)==6585,'prior recovery index')
 for o in ops:
  demand(o['prior'] and o['after'] and o['backup']['sha256']==sha(zlib.decompress(recover_one.recover(index[o['id']]))),'seal')
if __name__=='__main__':
 print('decisions',len(previous()));print('protected',len(inventory_guard(set())['inputs']))
