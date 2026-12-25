"""Classify production roots without executing build or service code."""
from index import p,out
from collections import defaultdict,Counter
import re,json,os
from pathlib import Path
alias={};adj=defaultdict(set);miss=defaultdict(set)
for layer in [out,out/'supplement',out/'late']:
 for a in p.read(layer/'aliases.jsonl'):
  if not a.get('parent'):alias[a['path']]=a
for r in p.read(out/'imports.jsonl'):
 if r['path'] not in alias:continue
 if r['candidates']:adj[r['path']].update(r['candidates'])
 else:miss[r['path']].add(r['target'])
def read(f):
 b=Path(f).read_bytes();assert p.sha(b)==alias[f]['sha256'],f
 return b.decode().splitlines()
def names(f,ranges):
 return {'game/'+name+'.js' for n,line in enumerate(read(f),1) if any(a<=n<=b for a,b in ranges)
 for name in re.findall("'([a-z][a-z0-9/-]*)'",line) if 'game/'+name+'.js' in alias}
client=names('game/build.cjs',[(7,8),(43,50),(54,61)])|{'game/hero-styles.js','campaign/consequences/core.cjs'}
rules=names('campaign/game-runtime.cjs',[(4,6)])
assert 'game/house-members.js' in rules and 'game/area-play.js' not in rules and 'game/expedition65/client.js' in client
live='private/zerotier44/release153a/'
pins=set(json.loads('\n'.join(read('campaign/offline/runtime/reader41.json'))))
worker=pins|rules|{'campaign/offline/'+x+'.cjs' for x in ['departure75','pack/worker','pack/read','pack/format','sync/phone','sync/common','sync/engine','sync/reports','runtime/entry','runtime/shims']}|{'campaign/offline/worker.js'}
def closure(paths):
 done=set();todo=list(paths)
 while todo:
  f=todo.pop()
  if f in done:continue
  done.add(f);todo.extend(adj[f]-done)
  if f.endswith('/game-runtime.cjs'):todo.extend(f[:-len('campaign/game-runtime.cjs')]+r for r in rules)
 return done
roots={'client':client,'workerApproved':worker,'service':closure(['campaign/session-zero44.cjs']),'live':closure([live+'campaign/session-zero44.cjs']),'generator':closure(['game/build.cjs','campaign/offline/runtime/bundle.cjs'])}
reach=defaultdict(set);paths=defaultdict(set)
for group,files in roots.items():
 for f in files:
  if f in alias:
   u=alias[f]['unit'];reach[u].add(group);paths[u].add(f)
scope=Counter();computed=defaultdict(Counter);unknown=Counter();nohits=Counter()
for r in p.read(out/'calls.jsonl'):
 if r['status']!='computed':continue
 unit=r['source'].split(':')[0];scope[','.join(sorted(reach.get(unit,[]))) or 'outsideMatchedRoots']+=1
 if unit in reach:computed[unit][r['line']]+=1
for r in p.read(out/'definitions.jsonl'):
 if r['allNameReferences']==0:nohits[','.join(sorted(reach.get(r['id'].split(':')[0],[]))) or 'outsideMatchedRoots']+=1
for f,targets in miss.items():
 if f in alias:unknown[','.join(sorted(reach.get(alias[f]['unit'],[]))) or 'outsideMatchedRoots']+=len(targets)
details=[];top=Counter()
for r in p.read(out/'edges.jsonl'):
 unit=r['source'].split(':')[0]
 if unit not in computed or r['kind'] not in ('call','event','lexical-call') or '?' not in r['target']:continue
 t=r['target'];label='dynamic module' if 'require' in t else 'member' if not t.endswith('?') else 'indexed or returned function'
 top[t]+=1;details.append([unit,r['line'],t,label])
doc=dict(roots={k:sorted(v) for k,v in roots.items()},unindexed={k:sorted(v-alias.keys()) for k,v in roots.items()},computed=scope,noReference=nohits,missByUnit=unknown,miss={f:sorted(miss[f]) for files in roots.values() for f in files if miss[f]},dynamic=details,units={u:sorted(v) for u,v in paths.items()},limits='Root membership and imports are upper bounds. Worker pins include lazy readers. Live rules derive from loader references. Presence is not execution. Generated assets treated separately.')
p.save(out/'production.json',doc)
print({k:len(v) for k,v in roots.items()},scope,nohits,len(details),top.most_common(14),len(doc['miss']),list(doc['miss'].items())[:6],{k:len(v) for k,v in doc['unindexed'].items()})
