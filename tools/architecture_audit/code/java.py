import index,decode,base64,subprocess,json,collections
from index import p,out
rows={}
for folder in (out,out/'payloads'):
    for a in p.read(folder/'aliases.jsonl'):
        if a['path'].endswith('.java'): rows.setdefault(a['unit'],a)
payload=b''
for unit,r in rows.items():
    data=decode.retrieve(r['id'])
    payload+=unit.encode()+b' '+base64.b64encode(data)+b'\n'
with (out/'java.tsv').open('wb') as f:
    subprocess.run([str(decode.javap.with_name('java')),'-XX:-UseContainerSupport',str(index.here/'JavaScan.java')],input=payload,stdout=f,check=True)
counts=collections.Counter();units=set()
for line in (out/'java.tsv').open():
    cols=line.split('\t')
    assert len(cols)==7
    units.add(cols[0]);counts[cols[2]]+=1
assert units==set(rows)
p.save(out/'java.json',dict(counts=counts,units=len(units),fields='unit ownerStart kind start end line name',offsets='UTF-16',mode='javac syntax only, no annotation processing or type analysis'))
print(len(units),counts['METHOD'],counts['LAMBDA_EXPRESSION'])
