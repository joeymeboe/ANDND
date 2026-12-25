"""Detached, read-only module boundary checks. Never instantiate or load a play."""
from recheck import *
import re,subprocess
a=base/'4.1';manifest=a/'projected-bell54.jsonl'
assert pin(manifest)=='e0cea92f1cb91e01c93f117b35078eeede75257084f8b591439526ffc0c11c13'
sources={};before=set()
for x in p.read(manifest):
 b=current(x['path'])[1]
 if digest(b)==x['before']:
    before.add(x['path'])
    for r in x['ranges']:
        lo,hi=r['start'],r['end'];assert digest(b[lo:hi])==r['sha256']
        b=b[:lo]+r['replacement'].encode()+b[hi:]
 assert digest(b)==x['after']
 sources[x['path']]=b
assert len(before) in [0,len(sources)]
def read(path):return (sources[path] if path in sources else current(path)[1]).decode()
tests={}
for f in ['campaign/dm-scene.cjs','campaign/player-migration.cjs']:
 names=re.search(r'const (?:modules|files)=\[(.*?)\];',read(f),re.S)[1]
 ids=['game/'+k+'.js' for k in re.findall("'([a-z0-9-]+)'",names)]
 script='\n;'.join(map(read,ids))+'\n;Object.fromEntries(Object.entries({BellQuest,Party,WolfRules,WolfDuel,BellSave'+(',Explore' if 'game/explore.js' in ids else '')+'}).map(([k,v])=>[k,Object.keys(v)]))'
 run=subprocess.run(['node','-e',"console.log(JSON.stringify(require('node:vm').runInNewContext(require('node:fs').readFileSync(0,'utf8'),{TextEncoder})))"],input=script,text=True,capture_output=True)
 tests[f]=dict(modules=ids)
 if run.returncode:
    tests[f]['blocked']=[x[:130] for x in run.stderr.splitlines() if 'Error:' in x]
 else:
    api=json.loads(run.stdout)
    assert api['BellQuest']==[] and api['Party']==['attach','upgrade','validate','signed']
    assert not ('act' in api.get('Explore',[]) or 'step' in api['WolfDuel'])
    tests[f]['api']=api
print(tests)
refs={}
for root in ['game','campaign','tools','tests']:
 for path in Path(root).rglob('*'):
    if path.suffix not in ['.js','.cjs','.mjs','.html','.py','.sh'] or str(path).startswith('tools/architecture_audit/') or path.is_symlink():continue
    if p.classify(p.metadata(str(path)))[0]!='approved':continue
    b=read(str(path))
    seen=sorted(set(re.findall(r'\b(?:BellQuest|BellSave|ExploreUI|Explore|Party|WolfDuel|WolfRules|CharacterUI|StreetParty|Interiors|Bell)\.[a-zA-Z]+',b)))
    if seen:refs[str(path)]=seen
print({k:v for k,v in refs.items() if not k.startswith('tests/')})
assert 'game/build.cjs' not in refs and 'campaign/game-runtime.cjs' not in refs
for name in ['reader41','reader53']:
 assert not sources.keys() & json.loads(Path('campaign/offline/runtime/'+name+'.json').read_text()).keys()
for name,needle in [('game/explore.js','!reason(pending,i)&&same(destination(s,i),i.cell)&&eq(cells,path(s,id,i.cell'),('game/wolf-duel.js','R.attackRoll(b,'),('game/bell-ui.js','function validateBypass'),('game/bell-save.js','Explore.validate(s)'),('game/party.js','s.members.some(id=>canHeal')]:
 assert needle in read(name)
out=(a/'bell54-preview.json' if before else d/'bell54-verified.json')
out.write_text(json.dumps(dict(manifest=pin(manifest),preview=bool(before),setupOnly=tests,selectors=refs,limits='No original saves accessed. No claim of successful restore. Historical award, pending attack and spell checks depend on missing award, attackRoll and ready. Preserve fail-closed evidence for separate migration.'),indent=2)+'\n')
print(pin(out))
