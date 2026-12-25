from decode import *
d=base/'1.4'
status={m['id']:m for file in [approved,extra,review,d/'provenance.jsonl'] for m in read(file)}
assert len(status)==sum(1 for _ in read(entries))
assert {r['id'] for r in rows.values() if r['parent']==None}=={k for k,v in status.items() if v['status']=='approved'}
assert len(rows)==sum(1 for file in [dest/'members.jsonl',part,delta,provenance_file] for _ in read(file))
assert all(r['parent'] is None or r['parent'] in rows for r in rows.values())
assert all(r.get('expected')==r.get('listed') for r in rows.values())
assert sum(r.get('expected',0) for r in rows.values())==sum(r['origin']=='zip' for r in rows.values())
decoded={r['sha256']:r for r in read(dest/'decoded.jsonl') if r['status']=='decoded'}
for r in read(dest/'inline.jsonl'):
    data=retrieve(r['id']) if rows[r['id']]['origin']!='embedded' else None
    for literal in r['matches']:
        if literal['format']=='open literal':
            assert literal['mime']=='image/png' and literal['bytes'] in (3,5,11)
            if data:
                i=literal['offset']
                assert data[i:i+literal['bytes']] in (b'iVBORw0KGgo',b'iVBOR',b'bad')
    decoded[r['sha256']]=r
result=dict(counts=collections.Counter(r['status'] for r in status.values()),
  unresolved=collections.Counter(r['reason'] for r in status.values() if r['status']=='unresolved'),
  records=len(rows),origins=collections.Counter(r['origin'] for r in rows.values()),unique=len(set(r.get('sha256') for r in rows.values())),
  containers=sum('expected' in r for r in rows.values()),decoders=collections.Counter(r.get('format','inline') for r in decoded.values()),
  openFormats=collections.Counter(r['format'] for r in rows.values() if r.get('gap') and r['sha256'] not in decoded),
  inputs={str(x):sha(x.read_bytes()) for x in [entries,approved,extra,review,d/'provenance.jsonl',d/'structure.jsonl',provenance_file,dest/'members.jsonl',part,delta,dest/'decoded.jsonl',dest/'inline.jsonl']})
overlay=list(read(d/'structure.jsonl'))
for r in overlay:
    k=r['id']
    assert status[k]['status'] in ('protected','unresolved')
    status[k].update(status='structural' if r['status']=='parsed' else ('protected' if r['status']=='protected' else 'limited'),reason=r['reason'])
result.update(final_counts=collections.Counter(x['status'] for x in status.values()),structure=collections.Counter(x['status'] for x in overlay))
assert not result['final_counts']['unresolved']
save(dest/'complete.json',result)
print(result['final_counts'],result['structure'])
print(result['counts'],result['records'],result['unique'],result['origins']['zip'],result['origins']['embedded'],result['containers'],result['decoders'],result['openFormats'])
