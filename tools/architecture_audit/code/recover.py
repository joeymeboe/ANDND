"""Supplement the frozen first index for commonjs top-level returns."""
import index
from index import p
base=index.out
index.out=base/'commonjs'
index.out.mkdir(exist_ok=True)
bad={r['unit'] for r in p.read(base/'gaps.jsonl') if r['kind']=='unparsed'}
paths={r['path'] for r in p.read(base/'units.jsonl') if r['unit'] in bad}
idx=index.Index()
for m in p.read(p.entries):
    if m['path'] in paths:idx.add(p.content(m),m)
idx.finish()
