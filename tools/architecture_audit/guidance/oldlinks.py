from post import *
def run():
    a=list(p.read(base/'4.1/projected-local-v2.jsonl'))
    m={x['id']:x for x in p.read(d/'latest-map.jsonl') if x['path'].startswith('private/zerotier44/release') and any(x['path'].endswith('/'+r['path']) for r in a)}
    prior={x['id']:x for x in p.read(p.entries) if x['id'] in m}
    retired={k for k,x in gate().items() if x['after'] is None}
    results=[];counts=Counter()
    tests={'dm-link-ui.js':('async function play(',"kind:'campaign'",'await io(wire)'),'zero-link44.js':('async function play(','exchange(', 'return reply.view'), 'session-ui.js':('function start(','link.play(', 'link.linked()'),'creator-ui.js':('DMConnect.linked()',),'house-offline.js':('await remote()',)}
    for k,x in m.items():
        if k in retired:continue
        b=p.content(prior[k],provenance.audit_policy);assert digest(b)==x['sha256']
        src=next(r for r in a if x['path'].endswith('/'+r['path']));name=Path(src['path']).name
        terms=tests[name]
        found=[dict(line=i,term=t,sha256=digest(l)) for i,l in enumerate(b.splitlines(),1) for t in terms if t.encode() in l]
        confirmed=len({q['term'] for q in found})==len(terms)
        role=('ui only' if name=='creator-ui.js' else 'remote caller') if confirmed else 'no direct proof'
        results.append(dict(id=k,path=x['path'],source=src['path'],sha256=x['sha256'],match='exact' if x['sha256']==src['before'] else 'variant',proof=found,role=role))
        counts[(name,role)]+=1
    (d/'local-aliases.json').write_text(json.dumps(results))
    print(counts,pin(d/'local-aliases.json'))
if __name__=='__main__':run()
