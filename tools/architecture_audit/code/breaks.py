"""Static reverse consumer collection. Never runs projected source. Use --actual only after coordinator authorization."""
from index import p,out,here
import sys,os,collections,subprocess,json,zlib,re
from pathlib import Path
sys.path.insert(0,'tools/architecture_audit/removal')
from rehearse import apply
base=p.base;actual='--actual' in sys.argv
label='post-supplement' if '--after-supplement' in sys.argv else 'actual'
manifest=base/'4.1/gameplay-v4.jsonl';rows={r['path']:r for r in p.read(manifest)}
recovery=json.loads((base/'1.5/recovery.json').read_text());seal=(base/'recovery/baseline.bin').read_bytes()
assert p.sha(seal)==recovery['seal']
saved={r['path']:r for r in recovery['items']}
def data(f):
 m=saved[f];b=zlib.decompress(seal[m['offset']:m['offset']+m['length']]);assert p.sha(b)==m['sha256'];return b
def state(f):
 if actual:
  if not os.path.lexists(f):return b''
  assert Path(f).is_file() and Path(f).resolve()==Path(f).absolute() and Path(f).stat().st_nlink==1
  return Path(f).read_bytes()
 return apply(rows[f],data(f)) if f in rows else data(f)
later={}
if '--controllers' in sys.argv or '--owners' in sys.argv:
 label='post-controllers'
 later.update({r['path']:r for r in p.read(base/'4.1/projected-controllers.jsonl')})
if '--owners' in sys.argv:
 label='post-owners'
 later.update({r['path']:r for r in p.read(base/'4.1/projected-drafts.jsonl')})
 later.update({r['path']:r for r in p.read(base/'4.1/projected-owners.jsonl')})
if '--local' in sys.argv:
 assert '--owners' in sys.argv and actual
 label='post-local'
 for r in p.read(base/'4.1/projected-local-v2.jsonl'):later[r['path']]=r
 for r in p.read(base/'4.1/operations-local.jsonl'):
  if r['path'].startswith('game/'):later[r['path']]=r
 for r in p.read(base/'4.1/operations-residual.jsonl'):
  if r['path'].startswith('tests/') and r['after']:later[r['path']]=r
files=[];hashes={}
for f in sorted(set(rows)|set(later)|{'game/encounter.js','game/wolf-rules.js'}):
 b=state(f);hashes[f]=p.sha(b) if b else None
 if f.endswith(('.js','.cjs','.mjs')):files.append([f,data(f).decode(),b.decode(),actual])
def run(files):
 return json.loads(subprocess.check_output(['node','--expose-internals',str(here/'remnants.cjs')],input=json.dumps(files).encode()))
probe=run(files)
for r in probe['supp']:
 f=r['path'];r.update(backup=saved[f],base=saved[f]['sha256'],rule=[3,7,13,32],kind='partial',preserve='Keep validated recovery, schemas, canonical shared helpers, presentation and unaffected authored facts. Only competing play and registration proposed.')
if not actual:
 dest=base/'4.1/projected-supplement.jsonl'
 expected=''.join(p.row(r) for r in probe['supp'])
 if dest.exists():assert dest.read_text()==expected
 else:dest.write_text(expected)
print(len(probe['supp']),sum(len(r['ranges']) for r in probe['supp']),sum(len(r['missing']) for r in probe['results']),flush=True)
supp={r['path']:r for r in p.read(base/'4.1/projected-supplement.jsonl')}
scope=set(rows)|set(supp)|set(later)
groups=collections.defaultdict(set)
for f in sorted(scope):
 groups[rows.get(f,{}).get('group','legacy')].add(f)
graph=collections.defaultdict(set);reverse=collections.defaultdict(set)
for r in p.read(out/'imports.jsonl'):
 if r['path'] not in saved:continue
 for dest in r['candidates']:
  if dest not in saved:continue
  graph[r['path']].add(dest);reverse[dest].add(r['path'])
def consumers(seed):
 found=set(seed);todo=list(seed)
 while todo:
  f=todo.pop()
  for dest in reverse[f]:
   if dest not in found:todo.append(dest);found.add(dest)
 return sorted(found-set(seed))
# Include bare globals, readFile, snippets, shell and independent fixture paths.
terms=collections.defaultdict(set)
for f in sorted(scope):
 for v in [f,Path(f).name]:
  if len(v)>8 and v not in {'index.cjs','manage.cjs','client.js','world.js','build.cjs','battle.cjs','transfer.cjs','publish.cjs'}:terms[v].add(f)
 for n in re.findall(r'^(?:const|function) ([A-Z][A-Za-z0-9_]{3,})\b',data(f).decode(),re.M):
  if n!='AreaPlay' and f.startswith('game/') and n not in ('Roll','Timing'):terms[n].add(f)
for k,f in {'ContentPackPlay':'game/content-packs/play.js','LocalAdventure':'tools/campaign64/play.js','content-play':'campaign/content-packs/host.cjs','CampaignShelf66':'game/campaign-catalog.js','departure75':'campaign/offline/departure75.cjs','Adventure65':'game/expedition65/world.js','ExpeditionUI65':'game/expedition65/client.js','AreaPlay':'game/area-play.js'}.items():terms[k].add(f)
pat=re.compile(r'(?<![\w-])(?:'+'|'.join(map(re.escape,sorted(terms,key=len,reverse=True)))+r')(?![\w-])')
refs=[];excluded=[];old=[]
for f in saved:
 if Path(f).suffix not in {'.js','.cjs','.mjs','.py','.sh','.html','.java','.service','.xml'}:continue
 if f.startswith(('evidence/','handoffs/','tools/architecture_audit/')):continue
 b=state(f)
 for m in pat.finditer(text:=b.decode()):
  name=m.group()
  if name=='AreaPlay' and f in ('campaign/game-runtime.cjs','game/house-members.js'):continue
  if name in ('Bell','Party','Explore','Square','Lantern','AreaPlay','Trials') and not re.match(r'(?:[.?]|\s*[,;}]|\s*\()',text[m.end():]):continue
  for dest in sorted(terms[name]-{f}):refs.append([f,text.count('\n',0,m.start())+1,name,dest])
profiles={
 'legacy':('Prior play, restore and old fixture menus','Preserve historical formats and distinguish controllers from renderer or migration dependencies.'),
 'field':('Desktop field commands, projected backup and restore blocked','Verify original journal, permit and receipt validation with approved recovery reader.'),
 'desktop':('Standalone web host and replay','Keep data compiler and verify input constraints and archive import.'),
 'threshold':('House exit, transfer request and return','Preserve traveler state and require two-way transitions without duplicate replay.'),
 'standard':('Standard-pack verification, travel, saves and combat','Keep maps, layout, authored interactions, integrity checks and independent admission.'),
 'mine':('Mine start, travel, checkpoint and restore','Preserve original command history, state comparison and all encounter facts.'),
 'dispatch':('Campaign selection, client assembly and menu registration','Verify shared selection, ability and recovery entry paths.'),
 'expedition':('Expedition party, spell, combat and resources','Verify complete earned choices, costs, deaths, equipment and restore for both seats.')}
impacts=[]
for g,fileset in groups.items():
 j,condition=profiles[g];direct=set.union(set(),*(reverse[f] for f in fileset))
 indirect=set(consumers(fileset));dynamic={f for f,_,_,t in refs if t in fileset}
 impacts.append(dict(group=g,journey=j,condition=condition,rules=[3,7,8,13,17,32],owners=sorted(fileset),direct=sorted(direct),downstream=sorted(indirect-direct),nonImportCandidates=sorted(dynamic-direct),blockedChecks=sorted(f for f in (indirect|dynamic) if f.startswith('tests/')),status='expected breakage and collateral review, checks not executed'))
receipts=[dict(path=f,after=hashes[f],before=rows[f]['before'],matchesV4=hashes[f]==rows[f]['after']) for f in rows]
vanished={f for f in hashes if hashes[f] is None}
missing=[dict(consumer=f,missing=t,reason='whole-file retirement',rule=8,condition='Recover through a compatible validated reader or retire dependent assertion after review.') for t in sorted(vanished) for f in sorted(reverse[t]-vanished) if t in state(f).decode() or Path(t).name in state(f).decode()]
baseFailures=json.loads((base/'2.4/production.json').read_text())['stageImports']
if actual:
 assert p.sha((base/'4.1/projected-supplement.jsonl').read_bytes())=='17c91028fcb0bb7fc5afdfe88ceaa958a945ffb459340f4b8119058e1f7f6569'
 if label=='actual':assert all(r['matchesV4'] for r in receipts)
report=dict(later={f:{'before':r['before'],'after':hashes[f],'matches':hashes[f]==r['after']} for f,r in later.items()},mode='actual' if actual else 'V4 preview',ledger=p.sha(manifest.read_bytes()),receipts=receipts,impacts=impacts,missingImports=missing,lexicalCandidates=probe['results'],references=refs,preexisting=dict(stage=len(baseFailures),source='2.4/production.json',pins=json.loads((base/'3.1/expected.json').read_text())['catalog']['pinsFailed']),collateral=['catalog66/index.cjs:48 admission and forge63/compile.cjs:149 validation require pack creator.','House service and backup integration require separate review of signature changes.','owner-backup.cjs:84-86 verified fail closed in recovery-v4.json.','No conclusion about save compatibility from JSON shape alone. Prior validation expressions remain.'],limits='Static projected source and full baseline import graph only. Removed local declaration references include shadowed names. Literal fallbacks and tests are candidates only. Separate stage, generated and installed ledgers. No build or application execution.')
p.save(base/'4.4'/(f'breakage-code-{label}.json' if actual else 'breakage-code-filtered.json'),report)
if later:assert all(hashes[f]==r['after'] for f,r in later.items())
survivors=[]
for f,r in supp.items():
 raw=state(f)
 for span in r['ranges']:
  found=raw[span['start']:span['end']]
  survivors.append(dict(path=f,symbol=span['symbol'],exact=p.sha(found)==span['sha256'],expectedAfter=hashes[f]==r['after'],scope='relative to V4 only'))
p.save(base/'4.5'/(f'survivors-code-{label}.json' if actual else 'survivors-code-preview.json'),dict(survivors=survivors,generated='4.1/supplement-code.json',limits='Not independent acceptance. Update after actual edits from the frozen tree and independently challenge structural, generated and stored copies.'))
print('missing',len(missing),'dynamic refs',len(refs),'consumers',len(set(x[0] for x in refs)),'groups',[(g['group'],len(g['blockedChecks'])) for g in impacts])
