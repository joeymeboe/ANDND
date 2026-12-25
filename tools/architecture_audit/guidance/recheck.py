"""Independent read-only V4+ supplement review against sealed bytes."""
from publish_results import *
import zlib
d=base/'4.5'
def readseal():
    doc=json.loads((base/'1.5/recovery.json').read_text())
    blob=(base/'recovery/baseline.bin').read_bytes()
    assert digest(blob)==doc['seal']
    for m in doc['items']:
        payload=zlib.decompress(blob[m['offset']:m['offset']+m['length']])
        assert digest(payload)==m['sha256']
        yield m['path'],payload
def cut(data,op):
    assert digest(data)==op['before']
    last=len(data)
    for e in sorted(op['ranges'],key=lambda x:-x['start']):
        a,b=e['start'],e['end']
        assert b<=last and digest(data[a:b])==e['sha256']
        data=data[:a]+data[b:];last=a
    assert digest(data)==op['after']
    return data
def review():
    v4={x['path']:x for x in p.read(base/'4.1/gameplay-v4.jsonl')}
    supp={x['path']:x for x in p.read(base/'4.1/projected-supplement.jsonl')}
    for path,data in readseal():
        if path not in supp: continue
        if path in v4:data=cut(data,v4[path])
        target=cut(data,supp[path])
        print(path)
        for e in supp[path]['ranges']:
            t=data[e['start']:e['end']].decode()
            print(e['symbol'], ' '.join(t.split())[:83])
if __name__=='__main__':review()
