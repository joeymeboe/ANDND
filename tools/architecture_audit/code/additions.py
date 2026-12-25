"""Join additional approved identities, keep syntax evidence by digest."""
import index,supplement,json,collections,re
from index import p
base=index.out
index.out=base/'supplement'
index.out.mkdir(exist_ok=True)
idx=index.Index()
known={r['sha256']:r['unit'] for folder in (base,base/'payloads') for r in p.read(folder/'aliases.jsonl')}
entries={r['id']:r for r in p.read(p.entries)}
items={r['id']:r for r in p.read(supplement.part) if r['status']=='approved' and r.get('format') in index.types}
for r in items.values():
    if r['sha256'] in known:
        idx.emit('aliases',dict(path=r['path'],id=r['id'],parent=r['parent'],sha256=r['sha256'],unit=known[r['sha256']]))
    elif r['parent'] and r['origin']=='embedded':
        m=entries[r['parent']]
        data=supplement.content(m,supplement.policy)
        idx.add(data[r['offset']:r['offset']+r['size']],r)
    elif not r['parent']:idx.add(supplement.content(entries[r['id']],supplement.policy),r)
    else:idx.emit('gaps',dict(kind='unrecognized nested input',id=r['id']))
# Explicitly model the generation slots, without executing either original.
for path,token,expr in [('evidence/production/spells/overnight/mystic-omens/omens.cjs',b'/*TABLE*/',b'[]       '),('tests/seamless-log.cjs',b'',b'')]:
    m=entries[p.sha(('checkout:'+path).encode())]
    data=p.content(m)
    if token:
        assert data.count(token)==1 and len(token)==len(expr)
        code=data.replace(token,expr)
    else:
        code=data.split(b"`const play=",1)[1].split(b"</script>",1)[0]
        code=b'const play='+code
    idx.add(code,dict(path='generated-static-body/'+path+'.js',id='template:'+m['id'],parent=m['id']))
idx.finish()
