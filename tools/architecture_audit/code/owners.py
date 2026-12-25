"""Remaining verified gameplay paths after controller revision. Requires original sealed bytes."""
from index import p,here
from pathlib import Path
import json,zlib,subprocess,collections
d=p.base/'4.1'
seal=(p.base/'recovery/baseline.bin').read_bytes()
rec=json.loads((p.base/'1.5/recovery.json').read_text());assert p.sha(seal)==rec['seal']
old={r['path']:r for r in rec['items']}
spec={
'campaign/production-world-preview.js':('answer select suggestions commit render','Browser owns slots, writes independent commands and private answers to localStorage, offers parties and transitions. Preserve fixture, both key formats and checks as inert facts.'),
'game/dm-world.js':('', 'Remove writer.send compare-and-swap channel only. Keep deterministic authoring walk, source compiler, load, head, save and restore.'),
'game/tactics-ui.js':('controls choice reaction decision dispatch show inspect spells pause select tile click','Bell encounter UI mounts its own class-limited turn panel, automatic actions and separate spell selection. Keep reusable focus, board geometry and visual helpers.'),
'game/dm-tactics-ui.js':('compose review submit open resume','Alternative interactive decision screen commits a proposed board through apply. Retain draft and revision checks.'),
'game/dm-tactics.js':('options roam combat','Alternate tactical command generation and cost policy. Preserve evidence and replay checks, remove live Square.step arm.'),
'campaign/production-market.cjs':('create choices view request say step','Independent inventory, attunement, party, rest and combat decisions over authoring input. Keep trusted catalog, rules validation, upgrade and checkpoint parsing.'),
'campaign/production-world-post.cjs':('create options view request step','Secondary combined story and AreaPlay decision machine, including separate interruption and travel gates. Preserve geography, source pins, rebuild and restore conditions.'),
'campaign/continuity63.cjs':('options step','Alternate street handoff filters advancement, rolls on separate journal and executes world commands. Preserve official House, sync, checkpoint, digest, save state and replay guards.'),
'campaign/consequences/bridge.cjs':('options apply submit','Secondary continuity command and event route. Preserve original consequence core, actor rules, world pin, legacy binding and replay verification.'),
'campaign/player-settlement.cjs':('move advance step','Settlement-specific routes, rest and activities change equipment and time through independent journal. Preserve qualification, guide, settlement, historical fields and clocks.'),
'campaign/dm-session40.cjs':('start choices advance offers choose','Earlier desktop writer controls commands and encounter transitions with separate class assumptions. Preserve source pins and trusted old replay, scene and witness checks. House openPlaytest uses dm-house43 instead.'),
'campaign/dm-encounter40.cjs':('options execute','Older desktop tactical decision and actor projection. Keep board, status, map and encounter inputs.')}
# All line selectors are applied to byte-identical source, never fuzzy matches.
extra={'campaign/production-world-preview.js':[196,239],'game/dm-world.js':[497,504],'game/tactics-ui.js':[474,474]}
files=[]
def baseline(path):
 f=Path(path);assert f.resolve()==f.absolute() and f.stat().st_nlink==1
 b=f.read_bytes();m=old[path]
 assert p.sha(b)==m['sha256'] and zlib.decompress(seal[m['offset']:m['offset']+m['length']])==b,path
 return b
for path in spec:
 b=baseline(path)
 files.append([path,b.decode(),b.decode(),False])
src=(here/'remnants.cjs').read_text()
src=src[:src.index('const targets=')]+'const targets='+json.dumps({k:v[0] for k,v in spec.items()})+'; const extra='+json.dumps(extra)+';\n'+src[src.index('function walk'):]
src=src.replace('path.slice(5,-3)','path').replace("targets[id].split(' ')","targets[id].split(' ').filter(Boolean)").replace('!targets[id]','!Object.hasOwn(targets,id)')
src=src.replace('assert(!names.size',"""if(path==='game/dm-tactics.js'){
 const a='else board=Square.step(doc,board,{...command,revision:board.revision});';
 const i=text.indexOf(a);assert(i>0);take(i,i+a.length,'live dispatch');
}
assert(!names.size""")
report=json.loads(subprocess.check_output(['node','--expose-internals','-e',src],input=json.dumps(files).encode()))
path='campaign/production-world.html';b=baseline(path);script=b'<script src="production-world-preview.js"></script>';assert b.count(script)==1
start=b.index(script);line=b[:start].count(b'\n')+1
report['supp'].append(dict(path=path,before=p.sha(b),after=p.sha(b.replace(script,b'')),ranges=[dict(start=start,end=start+len(script),line=line,endLine=line,symbol='browser script',sha256=p.sha(script),unit='byte')],facts=[[line,'script','production-world-preview.js']],approved=False))
spec[path]=('','Only interactive script registration. Retain inert template, credits and dependency references for review.')
for r in report['supp']:
 path=r['path'];r.update(rule=[3,6,7,8,13,17,32],kind='partial',base=old[path]['sha256'],backup=old[path],preserve=spec[path][1])
assert len(report['supp'])==len(spec)
result=d/'projected-owners.jsonl'
data=''.join(map(p.row,report['supp'])).encode()
if result.exists():assert result.read_bytes()==data
else:result.write_bytes(data)
print(len(spec),sum(len(r['ranges']) for r in report['supp']),p.sha(data))
aliases=[]
for row in p.read(p.base/'2.3/aliases.jsonl'):
 for f in spec:
  if row['path'].endswith('/'+f) and Path(row['path']).exists():
   aliases.append(dict(source=f,id=row['id'],path=row['path'],match='exact' if row['sha256']==old[f]['sha256'] else 'variant',sha256=row['sha256']))
p.save(p.base/'4.5/owner-aliases.json',aliases)
print(collections.Counter((a['source'],a['match']) for a in aliases))
