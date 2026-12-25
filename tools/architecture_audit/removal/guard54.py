"""Compare protected stage metadata and offline audit captures before and after the supplement."""
from inactive import *
def inspect():
 roots=('private/zerotier44/release146a','private/zerotier44/release153a')
 hashes={}
 for m in read(inventory.entries):
  p=m['path']
  if p not in roots and not p.startswith(tuple(t+'/' for t in roots)):continue
  target=Path(p);s=target.lstat()
  demand(target.resolve()==target.absolute() and all(m[k]==getattr(s,'st_'+k) for k in ('dev','ino','mode','size','mtime_ns','ctime_ns','nlink')),'deployment metadata drift '+m['id'])
  hashes[p]=m['id']
 demand(len(hashes)>100 and jsonfile(base/'1.1/deployment.json')['exec'] in hashes,'deployment')
 captures={str(p):checksum(p) for p in (base/'5.3').rglob('*.png')}
 demand(len(captures)>0,'no captures')
 paused=jsonfile(base/'5.4/inventory/pause.json')
 demand(all(checksum(Path(m['path']))==m['sha256'] for m in paused['items']),'paused')
 result=dict(metadata=len(hashes),stages=sha(row(hashes).encode()),captures=len(captures),screenshots=sha(row(dict(sorted(captures.items()))).encode()),paused=len(paused['items']),seal=checksum(base/'5.4/inventory/pause54.bin'))
 out=D/'final54-hold.json'
 if not out.exists():save(out,result)
 demand(jsonfile(out)==result and result['seal']==paused['seal'],'protected drift')
 print(result)
if __name__=='__main__':inspect()
