"""Independent inert checkpoint for public work paused before the late review."""
from pathlib import Path
import stat,hashlib,json,zlib
base=Path('private/architecture-audit')
def digest(b):return hashlib.sha256(b).hexdigest()
def collect():
 ids=set('campaign/offline/runtime/reader53.json campaign/offline/sync/snapshots.cjs game/legacy-recovery.js game/session-ui.js game/object-session.js game/creator-ui.js game/minimap.js game/hero-appearance.js campaign/terrain53.cjs game/build.cjs game/house-offline.js campaign/offline/sync/engine.cjs campaign/offline/runtime/entry.cjs campaign/offline/worker.js'.split())
 for f in (base/'5.3/inventory/scope.json',base/'5.3/code/example.json',Path('campaign/offline/runtime/reader53.json')):
  j=json.loads(f.read_bytes()); ids.update(p for p in j.get('pins',j) if p.startswith(('game/','campaign/')))
 return sorted(ids)
def run():
 out=base/'5.4/inventory/pause54.bin'; record=base/'5.4/inventory/pause.json'
 blob=bytearray();items=[]
 for name in collect():
  p=Path(name)
  assert '..' not in p.parts and 'private' not in p.parts and p.suffix in ('.js','.cjs','.json')
  assert not any(q.is_symlink() for q in (p,*p.parents)) and p.is_file()
  raw=p.read_bytes(); packed=zlib.compress(raw,9)
  items.append(dict(path=name,mode=stat.S_IMODE(p.stat().st_mode),offset=len(blob),length=len(packed),size=len(raw),sha256=digest(raw)))
  blob.extend(packed)
 if not out.exists():
  with out.open('xb') as f:f.write(blob)
  out.chmod(0o400)
 check=out.read_bytes()
 for r in items:
  raw=zlib.decompress(check[r['offset']:r['offset']+r['length']])
  assert digest(raw)==r['sha256'] and Path(r['path']).read_bytes()==raw
 manifest=dict(items=items,seal=digest(check),verified=True,scope='Public runtime, reader, client and worker. Not release evidence.',held='Pause before supplemental review. Legacy adoption, synthetic migration and candidate assembly still open.')
 if not record.exists():
  with record.open('x') as f:json.dump(manifest,f,indent=2)
 assert json.loads(record.read_bytes())==manifest
 print(len(items),digest(check),digest(record.read_bytes()))
if __name__=='__main__':run()
