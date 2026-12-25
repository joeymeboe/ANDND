import index,provenance,decode,json,collections
from index import p
base=index.out
index.out=base/'late'
index.out.mkdir(exist_ok=True)
idx=index.Index()
known={r['sha256']:r['unit'] for folder in (base,base/'payloads',base/'supplement') for r in p.read(folder/'aliases.jsonl')}
entries={r['id']:r for r in p.read(p.entries)}
items={r['id']:r for name in ('builds','provenance') for r in p.read(p.base/('1.3/'+name+'.jsonl')) if r['status']=='approved'}
for r in items.values():
    if r['format'] not in index.types:continue
    if r['sha256'] in known:idx.emit('aliases',dict(path=r['path'],id=r['id'],parent=r['parent'],sha256=r['sha256'],unit=known[r['sha256']]))
    elif r['origin']=='embedded':
        m=items[r['parent']]
        data=decode.retrieve(m['id']) if m['parent'] else p.content(entries[m['id']],provenance.audit_policy)
        idx.add(data[r['offset']:r['offset']+r['size']],r)
    elif not r['parent']:idx.add(p.content(entries[r['id']],provenance.audit_policy),r)
    elif r['id'] in decode.rows:idx.add(decode.retrieve(r['id']),r)
    else:idx.emit('gaps',dict(id=r['id'],kind='unmatched container'))
idx.finish()
