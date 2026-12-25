"""Controller-only overlay on verified post-supplement bytes. No project code execution."""
from index import p,here
from pathlib import Path
import json,zlib,subprocess
d=p.base/'4.1';v4={r['path']:r for r in p.read(d/'gameplay-v4.jsonl')}
supp={r['path']:r for r in p.read(d/'projected-supplement.jsonl')}
seal=(p.base/'recovery/baseline.bin').read_bytes()
rec=json.loads((p.base/'1.5/recovery.json').read_text());assert p.sha(seal)==rec['seal']
old={r['path']:r for r in rec['items']}
spec={
'game/world72.js':('member project mount','Competing projection, campaign menu and room lifecycles, limited inventory and sheet, combat route. Preserve 3D geometry, scenery, orbit, HUD, effect and actor modules. Camera constants retained as facts.'),
'game/party73.js':('inventory details','Distinct inventory and character details. Retain sheet fields, projection history, weight and source character data.'),
'game/expedition65/world.js':('inventory view enemies','Secondary inventory, offer view and foe spawn owner. Preserve measure, source pack, objective, schema, roster archive, licensed facts.'),
'game/gameplay67-engine.js':('switches inventory atPayment slot','Independent switch, fact inventory and payment policy. Keep visibility and source constraints.'),
'game/pack-adventure66.js':('view','Duplicates inventory, visible labels and encounter presentation. Keep compiler checks, history, layouts and saved fields.'),
'campaign/runtime64/index.cjs':('view','Independent action and inventory projection. Preserve compiler, seed, history, data and replay checks.'),
'game/character-ui.js':('create creator begin open sheet invite invitationCard showRest arcane restReview takeRest healing level back handle','Separate Bell character workflow, class-limited equipment, spell recovery and advancement. Preserve source sigils, pack descriptions, creator data and main shared creator.'),
'game/bell-ui.js':('resources journal talk dialogue routeChoice choice result restart street showExplore leaveExplore back','Separate quest journal, party stats, conversation controls and restart. Preserve backup, physical reader, restoration and legacy bypass validation.'),
'game/area-ui.js':('read rings journal menu','Separate adventure actions, bell puzzle and personal journal. Preserve import, backup, management and data.'),
'game/explore-ui.js':('show back confirm click bags shop chest exchangeText page panel footer delivery routes members tools toolPage','Own walking actions, trader and party menus. Retain board and interior visuals and trade history.'),
'game/square-ui.js':('inspect back showFight show handChoice waitChoice focusChoice','Independent sheet, fight transition, command ownership. Preserve SquareSurface and all shared tactics and rendering modules.')}
files=[]
for path in spec:
 f=Path(path);assert f.resolve()==f.absolute() and f.stat().st_nlink==1
 b=f.read_bytes();pin=supp.get(path,v4.get(path));assert p.sha(b)==(pin['after'] if pin else old[path]['sha256']),path
 m=old[path];assert p.sha(zlib.decompress(seal[m['offset']:m['offset']+m['length']]))==m['sha256']
 files.append([path,b.decode(),b.decode(),False])
src=(here/'remnants.cjs').read_text()
src=src[:src.index('const targets=')]+'const targets='+json.dumps({k:v[0] for k,v in spec.items()})+'; const extra={};\n'+src[src.index('function walk'):]
src=src.replace('path.slice(5,-3)','path')
report=json.loads(subprocess.check_output(['node','--expose-internals','-e',src],input=json.dumps(files).encode()))
for r in report['supp']:
 path=r['path'];r.update(rule=[3,6,8,13,17,32],kind='partial',base=old[path]['sha256'],backup=old[path],preserve=spec[path][1])
assert len(report['supp'])==len(spec)
result=d/'projected-controllers.jsonl'
data=''.join(map(p.row,report['supp'])).encode()
if result.exists():assert result.read_bytes()==data
else:result.write_bytes(data)
print(len(spec),sum(len(r['ranges']) for r in report['supp']),p.sha(data))
