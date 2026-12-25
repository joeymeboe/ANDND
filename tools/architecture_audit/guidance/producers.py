"""Map catalog, staging, verification and release routes. Retain unresolved origins."""
from join import *
def emit():
    d=base/'2.3'
    units={r['unit']:r for r in p.read(d/'units.jsonl')}
    sides=collections.Counter()
    with (out25/'writers.jsonl').open('w') as dest:
        for part in ('','payloads','supplement','commonjs','late'):
            file=d/part/'edges.jsonl'
            units={r['unit']:r for r in p.read(d/part/'units.jsonl')}
            for raw in file.open():
                if not any(q in raw for q in ['"kind":"sink"','"kind":"inject"','"kind":"worker"','"kind":"event-write"']):continue
                r=json.loads(raw);u=r['source'].rsplit(':',1)[0]
                r['context']=str(file.relative_to(d))
                r['unit']=u;r['path']=units.get(u,{}).get('path')
                sides[r['kind']]+=1;rows(dest,r)
    products=collections.Counter()
    with (out25/'origins.jsonl').open('w') as dest:
        for name in ('members','supplement','builds','provenance'):
            fp=base/'1.3'/(name+'.jsonl')
            if not fp.exists():continue
            for r in p.read(fp):
                o=r['origin'];q=r['path'];parent=r.get('parent')
                if parent:kind='member via parent id'
                elif q.endswith('.apk'):kind='android/build.sh → android/publish.py or historical copy'
                elif 'ANDND-Play.html' in q:kind='game/build.cjs → android/build.sh or desktop copy'
                elif 'house-worker.js' in q:kind='campaign/offline/build-worker.cjs'
                elif o=='desktop stage code':kind='campaign/offline/release/stage.cjs or campaign/mapmaking/v2/release/manage.cjs'
                elif 'build' in o:kind='android/build.sh or fixture'
                elif 'handoff' in o:kind='tools/handoffs/work.py or staged input'
                elif 'proof' in o or 'evidence' in o:kind='author or verifier, follow citations'
                else:kind='author or generator, follow writer and import ledgers'
                products[kind]+=1
                rows(dest,dict(id=r['id'],sha256=r.get('sha256'),origin=o,parent=parent,candidate=kind,disposition='unresolved until source and context verified'))
    (out25/'counts.json').write_text(json.dumps(dict(products=products,sides=sides)))
if __name__=='__main__':emit()
