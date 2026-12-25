"""Independent exact alias and member checks. Active deployment surfaces stay metadata only."""
from publish_results import *
import io,zipfile,zlib
import decode
out35=base/'3.5'
def run():
    ops=list(p.read(base/'4.1/gameplay-v2.jsonl'))
    copy=json.loads((base/'4.1/copies.json').read_text())
    records={r['id']:r for r in copy['records']}
    assert len(records)==len(copy['records']) and copy['verified']
    backup=base/'recovery-copies/copies.bin'
    with backup.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==copy['seal']
    active=json.loads((base/'1/scope.json').read_text())['deployment']
    sources={r['path']:r for r in ops}
    counts=collections.Counter()
    def held(path):
        return path.startswith('private/zerotier44/updates/') or path in ['ANDND-Play.html','ANDND-0.155.apk'] or any(path.startswith('private/zerotier44/'+prefix+'/')for prefix in active['held'] if prefix.startswith('release'))
    with backup.open('rb') as f,(out35/'copy-review.jsonl').open('w') as review:
        for key,r in records.items():
            meta=decode.inputs[key];path=r['path']
            assert meta['path']==path and decode.rows[key]['sha256']==r['before']
            assert r['eligible']!=held(path)
            assert not r['eligible'] or meta['nlink']==1
            if r['eligible']:
                payload=p.content(meta,provenance.audit_policy)
                offset,length=r['recovery']
                f.seek(offset);sealed=zlib.decompress(f.read(length))
                assert digest(payload)==r['before'] and payload==sealed and meta['mode']&0o777==r['mode']
                for proof in r['proof']:
                    source=sources[proof['source']]
                    assert source['kind']=='whole' and source['before']==proof['sha256']
                    member=decode.rows[proof['member']]
                    data=payload
                    if member['parent']:
                        assert member['parent']==key
                        with zipfile.ZipFile(io.BytesIO(payload)) as z:
                            item=z.infolist()[member['index']]
                            assert item.filename==member['path'] and not decode.block(item.filename,item)
                            data=z.read(item)
                    assert digest(data)==member['sha256']
                    begin=proof['offset'];end=begin+proof['length']
                    assert digest(data[begin:end])==source['before']
            counts[r['kind']]+=1
            rows(review,dict(id=key,path=path,sha256=r['before'],eligible=r['eligible'],kind=r['kind'],proof=r['proof'],method='independent byte slice and sealed restore' if r['eligible'] else 'held, metadata only',ino=meta['ino'],dev=meta['dev']))
    matches=collections.defaultdict(list)
    for op in ops+list(p.read(base/'4.1/guidance.jsonl')):
        for k in op['aliases']:matches[k].append(['exact',op['path']])
        for k in op.get('variants',[]):matches[k].append(['variant',op['path']])
    exact=collections.defaultdict(list)
    for op in ops:exact[op['before']].append(op)
    for key,r in decode.rows.items():
        for op in exact.get(r.get('sha256'),[]):
            if key!=op['id'] and ['exact',op['path']] not in matches[key]:matches[key].append(['exact',op['path']])
    groups=collections.Counter();missing=[]
    with (out35/'alias-review.jsonl').open('w') as ledger:
        for k,src in matches.items():
            r=decode.rows.get(k)
            if not r:missing.append(k);continue
            root=r
            while root.get('parent'):root=decode.rows[root['parent']]
            path=root['path']
            if root['id'] in records:context='copy-review'
            elif held(path):context='held-deployment'
            elif 'work-handoffs/attempts' in path:context='held-stage'
            elif path.startswith('private/android/next/'):context='held-historical-builder'
            elif path.startswith('private/zerotier44/release'):context='inherited-desktop'
            elif path.startswith('private/android/build.'):context='packaged-intermediate'
            else:context='other-member-or-source'
            groups[context]+=1
            rows(ledger,dict(id=k,root=root['id'],path=path,source=src,sha256=r['sha256'],context=context))
    print(counts,groups,len(missing))
    (out35/'copy-proof.json').write_text(json.dumps(dict(counts=counts,aliasContext=groups,missing=missing,source=pin(base/'4.1/gameplay-v2.jsonl'),copies=pin(base/'4.1/copies.json'),seal=copy['seal'],review=pin(out35/'copy-review.jsonl'),aliases=pin(out35/'alias-review.jsonl')),indent=1))
if __name__=='__main__':run()
