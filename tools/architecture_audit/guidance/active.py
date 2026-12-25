"""Filter out historical evidence from the proposed changes. Freeze active index scope."""
from proposals import *
def run():
    prior=out41/'guidance-v2.jsonl';target=out41/'guidance-active.jsonl'
    proof=json.loads((out41/'guidance-v2-proof.json').read_text())
    assert pin(prior)==proof['sha256']
    active=[];history=[];patch=[]
    for r in p.read(prior):
        path=r['path']
        if path.startswith('evidence/'):
            history.append(dict(path=path,sha256=r['before'],action='retain original bytes. Inherit scoped evidence limits from active parent and exclude historical launch commands from current recommendation.'))
            continue
        m,src=current(path)
        assert digest(src)==r['before'] and m['id']==r['id'] and m['nlink']==1
        data=src
        for e in reversed(r['ranges']):
            assert digest(src[e['start']:e['end']])==e['sha256']
            data=data[:e['start']]+e['replacement'].encode()+data[e['end']:]
        assert digest(data)==r['after']
        active.append(r)
        patch.extend(difflib.unified_diff(src.decode().splitlines(True),data.decode().splitlines(True),fromfile='a/'+path,tofile='b/'+path))
    assert len(history)==8 and len(active)==32
    with target.open('w') as f:
        for r in active:rows(f,r)
    patch=''.join(patch)
    (out41/'guidance-active.patch').write_text(patch)
    proof.update(prior=pin(prior),sha256=pin(target),patch=digest(patch.encode()),count=len(active),ranges=sum(len(r['ranges'])for r in active),history=history,active=True)
    (out41/'guidance-active-proof.json').write_text(json.dumps(proof,indent=1))
    print(proof['sha256'],proof['ranges'])
if __name__=='__main__':run()
