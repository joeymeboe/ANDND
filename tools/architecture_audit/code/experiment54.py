"""Offline structural reachability only. Never import or invoke generator code."""
from pathlib import Path
import json,hashlib,collections,re,subprocess,sys
B=Path('private/architecture-audit')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def rows(p):
 with p.open() as f:
  for line in f:yield json.loads(line)
inputs=[B/'4.1'/('projected-'+n+'.jsonl') for n in ['legacy-world','legacy-bell','remnants54-v2']]
if sys.argv[1:]:inputs=[B/'4.1'/sys.argv[1]]
models={r['path']:r for p in inputs for r in rows(p)}
assert len(models)==sum(1 for p in inputs for _ in rows(p))
models={k:r for k,r in models.items() if k.startswith(('game/','campaign/'))}
bell=any('bell54' in p.name for p in inputs)
assert len(models)==(14 if bell else 24)
base=json.loads((B/'4.4/breakage-final.json').read_text())
prior=set(base['affectedChecks'])
if bell:
 prev=B/'5.4/code/legacy-requirements.json'
 assert sha(prev)=='ad61327e92345a03d707a71a0931289d32662b6106d9e80638f3e8d005f7754f'
 old=json.loads(prev.read_text())
 prior.update(old['checks'])
 assert len(prior)==560
approved={r['path'] for r in rows(B/'1.4/classification.jsonl') if r['status']=='approved' and r['path'].startswith(('game/','tests/','tools/','campaign/'))}
reverse=collections.defaultdict(set)
for r in rows(B/'2.3/imports.jsonl'):
 if r['path'] in approved:
  for k in r['candidates']:
   if k in approved:reverse[k].add(r['path'])
def trans(k):
 seen={k};todo=[k]
 while todo:
  for a in reverse[todo.pop()]-seen:seen.add(a);todo.append(a)
 return sorted(seen-{k})
names={Path(k).name:k for k in models}
explicit=collections.defaultdict(set)
pattern=re.compile(r'(?<![\w.-])('+'|'.join(map(re.escape,names))+r')\b')
symbols={'bell-quest':'BellQuest','bell-ui':'Bell','explore':'Explore','explore-ui':'ExploreUI','party':'Party','character-ui':'CharacterUI','interiors':'Interiors','joystick':'Joystick','navigation':'bakeryWait|laneFollower|laneClearance|walkPath','combat':'Combat','wolf-rules':'WolfRules','wolf-duel':'WolfDuel','main':'maraBtn|goalTag','tactics-ui':'TacticsUI|cyclePanelFocus'}
def bellRefs(text):
 for stem,sym in symbols.items():
  if (re.search(r'(?<![\w/-])(?:game/)?'+stem+r'\.js\b',text) or re.search(r'\b(?:'+sym+r')\s*[.({]',text)
      or (re.search(r"[\x22\x27](?:bell-quest|wolf-rules|wolf-duel|bell-ui|explore-ui|tactics-ui|navigation|spell-practice)[\x22\x27]",text) and re.search(r"[\x22\x27]"+stem+r"[\x22\x27]",text))):
   yield 'game/'+stem+'.js'
# Resolve dynamic array loads against actual directories, not bare words in messages.
resolve={'tests/production-dm-reconcile29.cjs':set(), # tactics-ui names archived proof bytes only
 'tests/combat.cjs':{'game/navigation.js'}, # combat itself comes from tests/legacy06
 'tests/tactics-map.cjs':{'game/navigation.js'}} # party is a console label
for k in sorted(approved):
 p=Path(k)
 if not k.startswith('tests/') or p.suffix not in ('.js','.cjs','.py','.sh') or not p.is_file() or p.resolve()!=p.absolute():continue
 if bell:
  for key in (resolve[k] if k in resolve else bellRefs(p.read_text())):explicit[key].add(k)
 else:
  for word in set(pattern.findall(p.read_text())):explicit[names[word]].add(k)
affected=set();changes={}
for k,r in models.items():
 p=Path(k);assert k in approved and p.resolve()==p.absolute(),k
 actual=sha(p);assert actual in (r['before'],r['after']),k
 if actual==r['after'] and p.suffix in ('.cjs','.js'):subprocess.run(['node','--check'],input=p.read_bytes(),check=True)
 callers=trans(k);tests={x for x in callers if x.startswith('tests/')}|explicit[k]|set(base['dependencies'].get(k,{}).get('affectedChecks',[]))
 affected.update(tests)
 changes[k]=dict(applied=actual==r['after'],sha=actual,imports=sorted(reverse[k]),historicalCallers=callers,checks=sorted(tests),added=sorted(tests-prior))
pilot={}
for k,token in [('game/creator-growth43.js','  function apply(a,step){'),('campaign/dm-house43.cjs',"const runVersion='house.1.reader.7';"),('campaign/game-runtime.cjs',';return {TarocchiDeck44,'),('game/creator-ui.js','Includes Exaltation and Soothing Presence.'),('campaign/mystic/final-orders.cjs','const initial=()=>({units:'),('campaign/mystic/final-orders.cjs','owner:actor,units:')]:
 assert k in approved and token not in Path(k).read_text(),k
 pilot.setdefault(k,[]).append(token)
applied=all(m['applied'] for m in changes.values())
out=B/'4.4'/(('bell-impact' if bell else 'legacy-impact')+('' if applied else '-preview')+'.json')
if applied:
 assert len(inputs)==1
 journal=B/'4.1'/('application-'+sha(inputs[0])+'.jsonl')
 verified={r['id']:r for r in rows(journal) if r['state']=='verified'}
 assert len(verified)==sum(1 for r in rows(inputs[0]))
 assert all(verified[r['id']]['after']==r['after'] for r in models.values())
report=dict(journal=sha(journal) if applied else None,inputs={p.name:sha(p) for p in inputs},historicalScope='approved project structural imports, current test references, prior dependencies. Consumer candidates only, not proof of failure.',changes=changes,prior=len(prior),affected=len(affected),added=sorted(affected-prior),union=len(prior|affected),missingGeneratorAnchors=pilot,ordersAlreadyExists=Path('game/mystic-orders10.js').exists(),pilotConsumers={k:trans(k) for k in sorted(approved) if k.startswith('campaign/mystic/') and k.endswith(('-stage.cjs','-patch.cjs','release-author.cjs'))})
if bell:
 controls=['game/'+x+'.js' for x in ['campaign-app','creator-ui','session-ui','object-session','minimap','room-travel','combat-hud','room-orbit']]+['game/build.cjs','campaign/game-runtime.cjs']
 report['canonicalChecks']={k:list(bellRefs(Path(k).read_text())) for k in controls}
 report['resolution']={k:sorted(v) for k,v in resolve.items()}
out.write_text(json.dumps(report,indent=2)+'\n')
print(out,sha(out),len(changes),len(affected),report['union'],report['added'][:12])
if applied and bell:
 assert sha(B/'5.1/contracts.json')==old['base']
 extra={k:dict(findings=[11,15,17,18],sources=sorted(p for p,r in changes.items() if k in r['added'])) for k in sorted(affected-prior)}
 supplement=prev.with_name('bell-requirements.json')
 result=dict(task='5.4',base=old['base'],previous=sha(prev),evidence=sha(out),prior=len(prior),existingOverlap=len(affected&prior),union=len(prior|affected),checks={**old['checks'],**extra},requirements=old['requirements']+['Keep Bell geometry, historical pending action constraints, actor upgrade and rest validation, visual assets and free-street stick settings. Unavailable historical commands must not mutate saves or initialize a second player. Bind any active controls only to the canonical session.'],status=old['status'])
 supplement.write_text(json.dumps(result,indent=2)+'\n')
 print(supplement,sha(supplement))
if applied and not bell:
 contract=B/'5.1/contracts.json'
 assert sha(contract)=='b811cdd141f2e44a5859d97c0fcb8800bfcd40eb6cd88909002e5eb19e4638cb'
 assert set(json.loads(contract.read_text())['checkFindings'])==prior
 assert len(affected-prior)==19 and len(affected)==112
 supplement=B/'5.4/code/legacy-requirements.json'
 supplement.parent.mkdir(parents=True,exist_ok=True)
 extra={k:dict(findings=[3,10,15,17,26],sources=sorted(p for p,r in changes.items() if k in r['added'])) for k in sorted(affected-prior)}
 conditions=['Retain data authoring, grant, validation, historical state and migration inputs. Treat unsupported writes or missing authenticated replay as explicit recovery holds. Do not infer prior state from a UI snapshot.',
 'Keep deterministic authoring tests isolated from player decisions. Test approvals and named or reverse links via the shared session and movement actors if a player route is needed. Never reconnect historical writer imports to pass checks.',
 'Preserve original inventory, gear, story and class facts, read-only validation, cost and resource constraints. No source-side command, seed or journal assignments from prior experiments.',
 'No rebuilding historical release copies, service controls or player data changes. No alternate player or gameplay generator promotion. Retain class-only arithmetic and staging evidence.']
 supplement.write_text(json.dumps(dict(task='5.4',base=sha(contract),evidence=sha(out),prior=541,existingOverlap=len(affected&prior),union=560,checks=extra,requirements=conditions,status='Review dependencies only. Evidence of breakage requires a specific failed symbol or assertion.'),indent=2)+'\n')
 print(supplement,sha(supplement))
