"""Heuristic reverse index. Node IDs within the same unit are candidates, never proof of lexical binding."""
from index import p,out
from collections import Counter,defaultdict
import re,os
counts=Counter();groups=defaultdict(list);definitions=defaultdict(list)
aliases=defaultdict(list);named=defaultdict(list)
def rows(f):
    for folder in (out,out/'commonjs'):
        yield from p.read(folder/(f+'.jsonl'))
for a in p.read(out/'aliases.jsonl'):aliases[a['unit']].append(a['path'])
def split(i):return i.rsplit(':',1)[0]
for s in rows('symbols'):
    sid=s['id'];unit=split(sid)
    if s['kind'] not in ['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression','FunctionDef','AsyncFunctionDef','ClassDef','ClassDeclaration','Lambda','method-header','table']: continue
    n=s['name']
    if n not in {'?','<callback>','Lambda'}:
        definitions[unit,n].append(sid)
        named[n].append(sid)
    if s['end']-s['start']>=80:
        groups[s['shape']].append([sid,n,s['exact'],s['literals']])
targets=Counter();refs=Counter();effects=defaultdict(set);evidence=defaultdict(set);imports=defaultdict(set)
with (out/'calls.jsonl').open('w') as calls:
    for e in rows('edges'):
        k,t,s=e['kind'],e['target'],e['source'];u=split(s)
        if k=='import': imports[u].add(t)
        if k in ('write','mutation','event-write','sink'):effects[s].add(t.split('.')[-1])
        if k not in ('call','event','lexical-call','reference'):continue
        name=e.get('handler',t).split('.')[-1]
        refs[name]+=1
        if k=='reference':continue
        local=definitions.get((u,name),[])
        if local and '.' not in t and '?' not in t:
            status='same-unit candidate' if len(local)==1 else 'shadowed candidates'
            for i in local:targets[i]+=1
        else:status='computed' if '?' in t else 'external or member'
        counts[status]+=1
        calls.write(p.row(dict(source=s,start=e['start'],line=e['line'],name=name,status=status,candidates=local)))
with (out/'definitions.jsonl').open('w') as f:
    for n,ids in sorted(named.items()):
        for i in ids:
            status='direct candidate' if targets[i] else 'ambiguous reference' if refs[n] else 'no name hit'
            counts[status]+=1
            f.write(p.row(dict(name=n,id=i,possibleLocalCalls=targets[i],allNameReferences=refs[n],status=status,
                          next='inspect exports, event wiring, injection and reflective consumers before any dead-code decision')))
with (out/'clones.jsonl').open('w') as f:
    for shape,group in groups.items():
        if len(group)<2:continue
        sameLiteral=len({x[3] for x in group})==1
        label='exact' if len({x[2] for x in group})==1 else 'normalized same literals' if sameLiteral else 'normalized varying literals'
        counts[label]+=1
        for row in group:row.append(sorted(effects.get(row[0],())))
        f.write(p.row(dict(shape=shape,label=label,members=group)))
allpaths={path for paths in aliases.values() for path in paths}
with (out/'imports.jsonl').open('w') as f:
    for unit,targets in imports.items():
        for path in aliases[unit]:
            for t in sorted(targets):
                if not t.startswith('.'):continue
                dest=os.path.normpath(os.path.join(os.path.dirname(path),t))
                opts=[v for suffix in ['', '.js','.cjs','.json','/index.js','/index.cjs'] if (v:=dest+suffix) in allpaths]
                f.write(p.row(dict(path=path,target=t,candidates=opts)))
                counts['relative import matches' if opts else 'unmatched relative imports']+=1
p.save(out/'reverse.json',dict(counts=counts,limitations='Lexical candidates only. Uses are not proof of liveness, missing uses are not proof of dead code. Full paths via aliases. Clone floor 80 source units only for triage. Shapes include all named and anonymous definitions.'))
print(counts)
