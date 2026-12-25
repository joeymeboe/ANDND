"""Independent exact alias and member checks. Active deployment surfaces stay metadata only."""
from publish_results import *
import io,zipfile,zlib
import decode
out35=base/'3.5/v4'
def run():
    ops=list(p.read(base/'4.1/gameplay-v4.jsonl'))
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
    matches=collections.defaultdict(list)
    for op in ops+list(p.read(base/'4.1/guidance-active.jsonl')):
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
    assert not missing
    print(groups)
if __name__=='__main__':out35.mkdir(exist_ok=True);run()
