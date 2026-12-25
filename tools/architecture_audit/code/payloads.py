"""AST index for nested, approved members in 1.3. No extraction to disk."""
import index, members, io, zipfile, json, subprocess, collections
from index import p, here
base=p.base/'2.3'
index.out=base/'payloads'
index.out.mkdir(exist_ok=True)
ledger=p.base/'1.3/members.jsonl'
records={r['id']:r for r in p.read(ledger) if r['status']=='approved'}
files={m['id']:m for m in p.read(p.entries) if m['id'] in records}
children=collections.defaultdict(list)
for m in records.values():
    if m['parent']:children[m['parent']].append(m)
proc=subprocess.Popen(['node','--expose-internals',str(here/'payloads.cjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
idx=index.Index()
seen=set();parts=collections.Counter()
def walk(m,data):
    assert p.sha(data)==m['sha256']
    if m['parent']:
        kind=m['format']
        if kind in ('js','cjs','mjs'):
            idx.emit('aliases',dict(id=m['id'],path=m['path'],parent=m['parent'],sha256=m['sha256'],unit='bundle:'+m['sha256']))
            if m['sha256'] not in seen:
                seen.add(m['sha256'])
                proc.stdin.write(json.dumps(data.decode(),ensure_ascii=False)+'\n');proc.stdin.flush()
                result=json.loads(proc.stdout.readline())
                if isinstance(result,dict):idx.emit('gaps',dict(unit=m['sha256'],kind='payload parse',**result))
                else:
                    for r in result:
                        body=r.pop('body',None)
                        r.update(bundle=m['sha256'],unit=r['sha256'][:24]+'.js')
                        mapout.write(p.row(r));parts['occurrences']+=1
                        if body is not None:
                            parts['unique']+=1
                            idx.add(body.encode(),dict(id='part:'+r['sha256'],path='part/'+r['sha256']+'.js',sha256=r['sha256']))
        elif kind=='html':
            idx.emit('aliases',dict(id=m['id'],path=m['path'],parent=m['parent'],sha256=m['sha256'],unit='html:'+m['sha256']))
            if b'javascript:' in data.lower() or b'<script src' in data.lower():idx.emit('gaps',dict(unit=m['sha256'],kind='inline/external script'))
        elif kind in index.types: idx.add(data,m)
        elif kind in ('dex','class','elf','binary-xml'):idx.emit('gaps',dict(unit=m['sha256'],kind='opaque '+kind,id=m['id']))
    child=children.get(m['id'])
    if not child:return
    if m['format']=='zip':
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            infos=z.infolist()
            for c in child:
                info=infos[c['index']]
                assert info.filename==c['path'] and not members.block(info.filename,info)
                walk(c,z.read(info))
    else:
        choice={c['index']:c for c in child}
        for i,(name,b,offset) in enumerate(members.candidates(data,m['format'])):
            if i in choice:
                c=choice.pop(i)
                assert c['path']==name and c['offset']==offset
                walk(c,b)
            if not choice:break
        assert not choice
with (index.out/'segments.jsonl').open('w') as mapout:
    for mid,meta in files.items():
        if mid in children:walk(records[mid],p.content(meta))
proc.stdin.close();assert proc.wait()==0
idx.finish()
p.save(index.out/'proof.json',dict(parts=parts,ledger=p.sha(ledger.read_bytes()),bundles=len(seen)))
