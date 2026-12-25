from index import p,out
import json,os,re,collections
from pathlib import Path
load=lambda f:json.loads((p.base/f).read_text())
x=load('2.3/production.json')
known={r['path']:r for r in p.read(p.entries) if r['root']=='checkout'}
live='private/zerotier44/release153a/'
assert all(f.startswith(live) for f in x['miss'])
refs=[]
for f,miss in x['miss'].items():
 b=p.content(known[f]);lines=b.decode().splitlines()
 for t in miss:
  dest=os.path.normpath(os.path.join(os.path.dirname(f),t))
  sites=[i+1 for i,l in enumerate(lines) if t in l]
  refs.append(dict(path=f,target=dest,exists=dest in known,working=dest[len(live):] in known,sites=sites,
    status='stage metadata only' if dest in known else 'absent staged lazy registration' if '/spell-build/routes.cjs' in f else 'absent staged dependency'))
groups=collections.Counter();details=[];paths=x['units'];cache={}
for u,line,t,k in x['dynamic']:
 if u not in cache:
  f=paths[u][0];raw=p.content(known[f]);assert p.sha(raw).startswith(u[:24])
  cache[u]=raw.decode().splitlines()
 l=cache[u][line-1]
 label=('module selection' if re.search(r'\brequire\(\s*[^\s\x27"]',l) else
        'injection' if re.search(r'\b(?:eval|Function|runInThisContext|runInNewContext)\(',l) else
        'collection or built-in candidate' if re.search(r'\.(includes|test|every|filter|map|some|sort|join|entries|push|find|reduce|forEach|replace|slice|flatMap|has|split|trim|startsWith|endsWith|indexOf|toString|at|findIndex|match|keys|values|concat|replaceAll|toLowerCase|reverse|mapValues|toUpperCase|add|delete|get|set|matchAll|pop|splice|flat|fill|shift|unshift|padStart|subarray|toFixed|charCodeAt)$',t) else
        'indexed dispatch' if re.search(r'\]\s*(?:\?\.)?\(',l) else 'higher order or expression' if t=='?' else 'receiver expression')
 groups[label]+=1;details.append([u,line,t,label])
print(groups,collections.Counter(r['status'] for r in refs))
owners=list(p.read(p.base/'4.1/gameplay-v4.jsonl'));files={r['path']:r for r in owners}
for row in owners:
 row['surfaces']=[g for g,roots in x['roots'].items() if row['path'] in roots or live+row['path'] in roots]
syms=collections.defaultdict(set)
for r in p.read(out/'symbols.jsonl'):
 if r['path'] in files and r['kind'] in ('FunctionDeclaration','ArrowFunctionExpression','FunctionExpression') and r['end']-r['start']>140:
  if any(a['line']<=r['line']<=a['endLine'] for a in files[r['path']]['ranges']):syms[r['exact']].add(r['path'])
hits=collections.defaultdict(set)
for r in p.read(out/'payloads/symbols.jsonl'):
 if r['exact'] in syms:hits[r['id'].split(':')[0]].update(syms[r['exact']])
members=collections.defaultdict(list)
for f in ['members','supplement','builds','provenance']:
 for r in p.read(p.base/('1.3/'+f+'.jsonl')):
  if r.get('sha256'):members[r['sha256']].append(r['id'])
payload=[]
for r in p.read(out/'payloads/segments.jsonl'):
 if r['unit'] in hits or r['name'] in files:
  payload.append(dict(bundle=r['bundle'],members=members[r['bundle']],segment=r['unit'],line=r['line'],owners=sorted(hits[r['unit']]|({r['name']} if r['name'] in files else set()))))
print('aliases',len(payload),len(set(r['bundle'] for r in payload)))
p.save(p.base/'2.4/production.json',dict(stageImports=refs,counts=groups,dynamic=details,limits='Surface memberships use 2.3/production.json. A static expression class does not mean every runtime receiver or selected branch was exercised. Missing lazy handlers are differences, not necessarily triggered.'))
p.save(p.base/'4.1/supplement-code.json',dict(ledger=p.sha((p.base/'4.1/gameplay-v4.jsonl').read_bytes()),surfaces={r['path']:r['surfaces'] for r in owners},aliases=payload,disposition='Hold all package and deployed aliases intact. Exact body match or named worker factory is a provenance candidate only. No package deletion. Keep production-world deterministic sample walker as authoring instrument. Keep House adapter. Existing field backup refuses projected host. Replay expressions kept in V4 must remain blocked pending reader migration.',approved=False))
