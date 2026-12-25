"""Read-only, no execution and no decisions. Run at the checkout root."""
from pathlib import Path
from functools import lru_cache
from collections import defaultdict, Counter, deque
import hashlib,json,re,os,posixpath,sys
bell=sys.argv[1:]==["--bell54"]
assert bell or not sys.argv[1:]
base=Path('private/architecture-audit')
out=base/('5.4/inventory' if bell else '5.2/inventory')
def read(p):
 p=Path(p)
 assert p.absolute()==p.resolve() and p.is_file() and p.stat().st_nlink==1,p
 return p.read_bytes()
def sha(b):return hashlib.sha256(b).hexdigest()
def stable(x):return json.dumps(x,ensure_ascii=False,separators=(',',':')).encode()
def pin(x):return sha(stable(x))
def load(name):return json.loads(read(base/name))
def rows(name):
 with (base/name).open() as f:
  for line in f:yield json.loads(line)
def save(name,x):
 p=out/name
 assert not p.is_symlink() and p.resolve()==p.absolute()
 p.write_bytes(stable(x)+b'\n')
old=load('4.4/breakage-final.json')
c=load('5.1/contracts.json')
assert sha(read(base/'5.1/contracts.json'))=='b811cdd141f2e44a5859d97c0fcb8800bfcd40eb6cd88909002e5eb19e4638cb'
checks=c['checkFindings']
assert len(checks)==541 and set(checks)==set(old['affectedChecks'])
if bell:
 ext=load('5.4/code/bell-requirements.json')
 assert ext['base']==sha(read(base/'5.1/contracts.json')) and len(set(ext['checks'])|set(checks))==ext['union']==565
 checks={k:v['findings']for k,v in ext['checks'].items() if k not in checks}
 assert len(checks)==24
 for p,v in ext['checks'].items():
  for src in v['sources']:c['sourceFindings'][src]=sorted(set(c['sourceFindings'].get(src,[])+v['findings']))
aliases={x['path']:x['sha256'] for x in rows('2.3/aliases.jsonl') if not x['parent'] and x['path'].startswith(('game/','campaign/','android/','tests/','tools/'))}
assert checks.keys()<=aliases.keys()
added=set(load('5.3/inventory/scope.json')['pins'])|set(json.loads(read('campaign/offline/runtime/reader53.json')))
allow=aliases.keys()|{p for p in added if p.startswith(('game/','campaign/','android/','tests/'))}
adjoining={r['path'] for r in load('5.1/reader-review.json')['checks']['staticInputs']}-checks.keys()
if bell:adjoining=set()
wanted=checks.keys()|adjoining
oldLinks=defaultdict(set);reasons=defaultdict(set);historical=defaultdict(set)
for r in rows('2.3/imports.jsonl'):
 if r['path'] in allow:oldLinks[r['path']].update(f for f in r['candidates'] if f in allow)
for r in old['impactGraph']:
 for id in r['blockedChecks']:reasons[id].add(r['group'])
for name,r in old['dependencies'].items():
 for id in r['affectedChecks']:historical[id].add(name)
# All static links are candidates. Non-import consumers and runtime arguments stay open.
lit=re.compile(r'''\b(?:require(?:\.resolve)?|import)\(\s*['"]([^'"\n]+)['"]\s*\)''')
qpath=re.compile(r'''['"`\s](?:\.\./|\./|/)*(tests|campaign|android|game)/([a-zA-Z0-9._/-]+\.(?:cjs|js|mjs|py|sh|json|html))(?=['"`\s])''')
quoted=re.compile(r"""['"`]([^'"\n`]{1,128})['"`]""")
risks={
 'hardware or system':r'\badb\b|\bemulator\b|\bsystemctl\b|\bkdeconnect\b|/sdcard/',
 'host or protected input':r'private[/\\]|\bprivate[\x22\x27]|world75-house-fixture|\.sqlite3\b|\.keyring\b|process\.env\.(?:HOME|USER)',
 'package or delivery':r'\b(?:apksigner|keytool)\b|release\.sh|publish\.py|\.apk\b|--publish|--deliver|--install',
 'network or provider':r'\bfetch\(|https?://|\b(?:connect|listen)\(|OPENAI|\bcurl\b',
 'generated product':r'ANDND-Play\.html|Briarwick-Play\.html|ANDND-0\.\d+-Play\.html',
 'child process or write':r'child_process|spawnSync|execFile|subprocess\.|writeFileSync|rmSync|write_text|unlinkSync',
 'browser':r'playwright|chromium|puppeteer|page\.goto\(',
 'dynamic input':r'''require\(\s*[^\s'"]|readFile(?:Sync)?\(|process\.argv|sys\.argv'''}
risks={k:re.compile(v,re.I) for k,v in risks.items()}
hashes={};graph={};meta={};binding=defaultdict(set);sources={}
def inspect(p):
 if p in graph:return
 graph[p]=[]
 if p not in allow or not os.path.isfile(p):hashes[p]=None;return
 b=read(p);hashes[p]=sha(b)
 if not p.endswith(('.cjs','.js','.mjs','.sh','.py','.html')):return
 text=b.decode('utf8','replace')
 links=set(oldLinks[p]) if aliases.get(p)==hashes[p] else set()
 direct=set();missing=set()
 for v in lit.findall(text):
  if not v.startswith('.'):continue
  path=posixpath.normpath(posixpath.join(posixpath.dirname(p),v))
  opts=[path,path+'.js',path+'.json',path+'/index.js']
  resolved=next((k for k in opts if k in allow),None)
  if resolved:links.add(resolved);direct.add(resolved)
  elif path.startswith(('game/','campaign/','android/','tests/')):missing.add(path)
 graph[p]=sorted(links)
 if p.startswith('tests/'):
  hazard={k:text.count('\n',0,m.start())+1 for k,rx in risks.items() if (m:=rx.search(text))}
  ext=sorted(set(a+'/'+v for a,v in qpath.findall(text))-(links|{p}))
  flags=sorted(set(re.findall(r'(?<!\w)--[a-z][a-z0-9-]+',text)))
  meta[p]={'risks':hazard,'pathHints':ext,'argumentHints':flags,'unresolvedLocalReferences':sorted(missing),
           'directImports':sorted(direct),'exports':bool(re.search(r'module.exports|^exports\.',text,re.M)),
           'mainGuard':bool(re.search(r'require.main\s*===?\s*module|__name__\s*==',text))}
  for key in set(quoted.findall(text))&c['capability'].keys():binding[key].add(p)
 for child in graph[p]:inspect(child)
for p in sorted(wanted):inspect(p)
@lru_cache(None)
def closure(p):
 q=deque([p]);seen={p:[]}
 while q:
  here=q.popleft()
  for nxt in graph.get(here,[]):
   if nxt not in seen:seen[nxt]=seen[here]+[nxt];q.append(nxt)
 return seen
# Old evidence paths come only from the approved public evidence census.
evidence=defaultdict(list);documents={};byName={Path(k).name:k for k in wanted}
duplicates=Counter(Path(k).name for k in wanted)
sourceRefs=re.compile(r'(?<![\w.-])(?:tests/)?(?:[\w.-]+/)*[\w.-]+\.(?:cjs|py|sh)\b')
pinned=Counter()
def indexDoc(path,prior):
 if not os.path.isfile(path):return
 b=read(path)
 if prior and sha(b)!=prior:pinned['changedEvidence']+=1;return
 hits=defaultdict(list)
 for n,line in enumerate(b.decode('utf8','replace').splitlines(),1):
  for m in sourceRefs.finditer(line):
   key=m.group();leaf=key.rsplit('/',1)[-1]
   id=key if key in wanted else byName.get(leaf) if duplicates[leaf]==1 and '/' not in key else None
   if id and (not hits[id] or hits[id][-1]!=n):hits[id].append(n)
 if hits:
  documents[path]=sha(b)
  for k,lines in hits.items():evidence[k].append({'document':path,'lines':lines})
public=set()
for r in rows('2.2/paths.jsonl'):
 p=r['path']
 if r['context']=='public evidence' and p.startswith('evidence/production/') and p.endswith(('.md','.json')):
  public.add(p);indexDoc(p,r['sha256'])
newReport='evidence/production/architecture-audit/5.3/inventory/receipt.md'
indexDoc(newReport,None)
# Execution is grouped by exact input identity, never by basename or similar prose.
work={};records={};bound=defaultdict(list);ownerMap=defaultdict(list)
for gr in old['impactGraph']:
 for p in gr['owners']:ownerMap[p].append(gr['group'])
pins53=set(added)
for p in sorted(wanted):
 assert p in meta,p
 info=meta[p];paths=closure(p)
 missing=sorted(k for k in paths if not hashes[k])
 linked=sorted(paths.keys()&c['sourceFindings'].keys())
 touched=sorted(k for k in paths if hashes[k]!=aliases.get(k))
 owners={k:paths[k] for k in sorted(paths.keys()&ownerMap.keys())}
 roots=sorted(set(g for k in owners for g in ownerMap[k]))
 auth=sorted({g for k in linked for g in c['sourceFindings'][k]})
 hazards={name:[k,line] for k in sorted(paths.keys()&meta.keys(),reverse=True) for name,line in meta[k]['risks'].items()}
 hazards.update({name:[p,n] for name,n in info['risks'].items()})
 prior=checks.get(p,[]) if bell else c['checkFindings'].get(p,[])
 block=[]
 if missing:block.append('Missing dependency: '+', '.join(missing))
 if info['unresolvedLocalReferences']:block.append('Resolve local references: '+', '.join(info['unresolvedLocalReferences']))
 for issue in ('hardware or system','package or delivery','host or protected input','network or provider','generated product','child process or write'):
  if issue in hazards:block.append('Review '+issue+' at '+':'.join(map(str,hazards[issue])))
 if touched:block.append('Changed input closure, compare the mapped paths with any prior evidence')
 if p=='tests/offline-sync-recovery.cjs':block.insert(0,'Observed incompatible new draft:null setup at line 46 after successful crash and downgrade checks')
 if p=='tests/offline-pack-install.cjs':block.insert(0,'Recorded isolated installer success. Reconfirm applicability to current bytes before issuing any receipt')
 if not linked and p in checks:block.append('Historical caller group only, trace non-import selectors before classifying unaffected')
 if not evidence[p]:block.append('No matching public receipt reference in approved evidence')
 else:block.append('Verify historical result, arguments and exact inputs against the current candidate')
 task='dependency' if missing else 'isolated review' if any(k in hazards for k in list(risks)[:6]) else 'browser review' if 'browser' in hazards else 'scope review'
 if info['exports'] and not info['mainGuard']:task='helper review' if not missing else task
 inputKey=pin(sorted((k,hashes[k]) for k in paths))
 id=pin([p,hashes[p],inputKey])
 work[id]={'path':p,'source':hashes[p],'candidateClosure':inputKey,'class':task,'argumentReview':info['argumentHints'],'execute':False}
 records[p]=dict(status='open',criterion=pin(prior) if prior else None,work=id,findings=prior,
  historicalSources=sorted(historical[p]),historicalGroups=sorted(reasons[p]),nowGroups=roots,currentOwners=owners,
  currentSourceFindings=auth,currentSources=linked,delta=touched,missing=missing,risks=hazards,
  importedTests=sorted((paths.keys()&wanted)-{p}),details=info,priorReferences=evidence[p],blockers=block)
 if p in checks:
  for n in prior:bound[n].append(p)
assert bell or all(r['missing'] in records[r['consumer']]['missing'] for r in c['blockedImports'])
selection={k:records[k] for k in checks}
summary=dict(total=len(checks),work=len({r['work'] for r in selection.values()}),criterionLinks=sum(map(len,checks.values())),
 historicalMapped=sum(bool(r['historicalSources']) for r in selection.values()),currentMapped=sum(bool(r['currentSources']) for r in selection.values()),
 changedClosure=sum(bool(r['delta']) for r in selection.values()),missing=sum(bool(r['missing']) for r in selection.values()),
 cited=sum(bool(r['priorReferences']) for r in selection.values()),documents=len(documents),adjacent=len(adjoining),statuses=Counter(r['status'] for r in selection.values()),
 classes=Counter(work[r['work']]['class'] for r in selection.values()),capabilities=len(c['capability']),literalCandidates=sum(bool(binding[k]&checks.keys()) for k in c['capability']))
save('check-map.json',dict(summary=summary,checks=selection,adjacent={p:records[p] for p in sorted(adjoining)},
 sources={k:hashes[k] for k in sorted(hashes)},documents=documents,findings=bound,staticEdges=graph,
 contract=sha(read(base/'5.1/contracts.json')),method='Pinned prior import graph plus current literal local edges. No runtime resolution claimed. Path and argument hints, historical citations and quoted identifiers are not approvals.'))
save('execution.json',dict(queue={k:v for k,v in work.items() if v['path'] in checks},adjacent={k:v for k,v in work.items() if v['path'] not in checks},
 caveat='One inspection per check path and candidate closure. Verify fixture, executable role and every required argument profile before any invocation. No automatic execution.'))
print(json.dumps(summary))
if bell:
 save('coverage-join.json',dict(total=565,base=sha(read(base/'5.2/inventory/check-map.json')),supplement=sha(read(out/'check-map.json')),source=sha(read(base/'5.4/code/bell-requirements.json')),status='open'))
 sys.exit()
# Historical role and price rows, current effect owners and candidate receipts.
# Never promote an equal source digest to a witness of a runtime transition.
e=load('3.1/expected.json');groups=load('3.1/groups.json');cmp=load('3.2/comparison.json')
ident={r['id']:r for r in cmp['results']}
roles={r['id']:r for g in groups['groups'].values() for r in g}
assert ident.keys()==roles.keys()==c['capability'].keys()
context={'build and growth':'growth','feature':'feature','equipment choices':'equipment','spell':'spell','psionic':'psionic','earned action':'action'}
oldKeys=['3.1/expected.json','3.1/groups.json','3.2/comparison.json','3.2/actions.json','4.4/breakage-final.json','5.1/contracts.json']
newKeys=['5.3/code/example.json','5.3/code/controls.json','5.3/code/resolved.json','5.3/inventory/recovery.json','5.3/inventory/backlog.json','5.2/inventory/consumer.json']
auditPins={k:sha(read(base/k)) for k in oldKeys+newKeys}
for name in ('3.1/groups.json','3.2/comparison.json','4.4/breakage-final.json'):
 assert c['pins'][str(base/name)]==auditPins[name]
csv='campaign/character-build/classes/expected.csv'
assert any(x.get('path')==csv and x['status']=='approved' for x in rows('1.4/provenance.jsonl'))
public.add(csv)
def reviewPins(pins):
 out={}
 for p,prior in pins.items():
  if p in public or p in allow or p.startswith('tools/architecture_audit/code/') or p=='AGENTS.md' or p=='private/architecture-audit/2.1/rules.json':
   now=sha(read(p)) if os.path.isfile(p) else None
   out[p]=dict(before=prior,now=now,match=now==prior)
  else:out[p]=dict(before=prior,match=None)
 return out
baseline=reviewPins(e['pins']);vertical=load('5.3/code/example.json');verticalPins=reviewPins(vertical['pins'])
owners={}
for role,paths in cmp['owner'].items():
 owners[role]=[]
 for ref in paths:
  p=ref.split(':')[0]
  assert p in allow
  now=sha(read(p)) if os.path.isfile(p) else None
  owners[role].append(dict(baselineLocation=ref,before=aliases.get(p),now=now,same=now==aliases.get(p),
   linkedChecks=sorted(k for k in checks if p in closure(k))))
casePins=[pin(row) for row in e['cases']]
data={};pairs=0
for key,v in c['capability'].items():
 group=v['group'];r=ident[key];g=roles[key]
 assert r['group']==group and r['disposition']==v['baseline']
 ids=sorted(set(r['profiles'])|{i for i,_ in g['earned']})
 indices=[{'case':n,'digest':casePins[n]} for n in ids]
 prices=[{'price':n,'digest':pin(e['catalog']['mrows'][n])} for n in g['prices']]
 seats=[('presentation','display')] if group=='presentation' else [(s,p) for s in ['hero','ally'] for p in ['exploration','encounter','resume']]
 pairs+=len(seats)
 data[key]=dict(authority=v['authority'],group=group,disposition=r['disposition'],roleDigest=pin(g),comparisonDigest=pin(r),ownerComparison=context.get(group),
  earned=indices,prices=prices,quotedBy=sorted(binding[key]&checks.keys()),keys=[stable([key,s,p]).decode() for s,p in seats],status='open',
  needed='Verify display meaning only' if group=='presentation' else 'Match grant, target, offered action or sourced condition, spend, persisted outcome and resume under the same owner')
# Findings 17 span the whole set. Keep lost-consumer links explicit and avoid
# treating a common gate membership as a witness for every domain.
effects={}
for f in c['findings']:
 n=f['id']
 refs={1:['3.1/groups.json','3.2/comparison.json','3.2/actions.json','5.3/code/example.json'],2:['5.3/code/controls.json','5.3/code/resolved.json','5.3/inventory/backlog.json'],3:['3.1/expected.json'],
  4:['5.2/inventory/consumer.json'],5:['5.2/inventory/consumer.json'],6:['5.2/inventory/consumer.json'],9:['5.3/inventory/recovery.json','5.3/inventory/backlog.json'],
  13:['5.3/inventory/recovery.json','5.3/inventory/backlog.json'],17:['4.4/breakage-final.json'],22:['5.3/inventory/recovery.json'],25:['5.2/inventory/consumer.json']}.get(n,[])
 effects[n]=dict(status='open',primary=f['primary'],owners={k:pin(c['contracts'][k]) for k in f['interfaces']},criterion=pin(f),
  required=f['check'],baseline=f['impact'],historicalChecks=sorted(bound[n]),recheckBySource=sorted(k for k,r in selection.items() if n in r['currentSourceFindings']),
  evidenceCandidates={k:auditPins[k] for k in refs},blocker='Owner and consumer equivalence needs review across remaining contexts' if refs else 'No scoped current outcome mapped, owner review required')
save('binding-candidates.json',dict(sources=auditPins,priorProfileInputs=baseline,priorOwners=owners,verticalInputs=verticalPins,effects=effects,identities=data,
 coverage=dict(policyRows=pairs,unchangedProfileInputs=sum(r['match'] is True for r in baseline.values()),changedProfileInputs=sum(r['match'] is False for r in baseline.values()),
  uninspectedInputs=sum(r['match'] is None for r in baseline.values()),driftedVertical=[k for k,v in verticalPins.items() if v['match'] is not True]),
 limit='Prior comparisons and exact source links. Vertical evidence belongs only to witnessed contexts. This file grants no check or action status.'))
print('owner links',len(effects),pairs,'profile drift',sum(r['match'] is not True for r in baseline.values()),'vertical drift',sum(r['match'] is not True for r in verticalPins.values()))
# One effect can cross many findings. Reuse only a common reviewed input tuple,
# and preserve exact test membership and the per-caller exclusions.
cohorts=defaultdict(list)
for id,r in selection.items():
 cohort=pin([r['findings'],r['currentSources'],r['nowGroups'],r['missing'],work[r['work']]['class']])
 cohorts[cohort].append(id)
review={}
for k,members in cohorts.items():
 r=selection[members[0]]
 review[k]=dict(members=members,findings=r['findings'],sources=r['currentSources'],groups=r['nowGroups'],missing=r['missing'],
  ownerChecks=sorted(set(s for n in r['findings'] for s in effects[n]['owners'])),
  status='open',required='Trace applicability per consumer. A shared execution only covers callers shown to consume the same verified effect and preserves their distinct negative checks.')
save('cohorts.json',dict(groups=review,links=sum(len(row['findings']) for row in selection.values()),shared=len(cohorts)))
print('review cohorts',len(cohorts))
