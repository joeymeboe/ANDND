from decode import *
import base64
pattern=re.compile(rb'data:([\w.+/-]+);base64,([\w+/=]+)')
def payload(key):
    r=rows[key]
    if r['origin']!='embedded':return retrieve(key)
    start=r['offset']
    data=payload(r['parent'])[start:start+r['size']]
    assert sha(data)==r['sha256']
    return data
if __name__=='__main__':
    seen=set()
    types=collections.Counter()
    with (dest/'inline.jsonl').open('w') as out:
        for key,r in rows.items():
            if r.get('gap')!='undecoded inline payload' or r['sha256'] in seen:continue
            seen.add(r['sha256'])
            data=payload(key)
            found=[]
            for m in pattern.finditer(data):
                try:
                    b=base64.b64decode(m[2],validate=True)
                    result=dict(format=reader.fmt('image.'+m[1].split(b'/')[-1].decode(),b),bytes=len(b),digest=sha(b))
                except ValueError:
                    result=dict(format='open literal',bytes=len(m[2]),mime=m[1].decode())
                types[result['format'],result['bytes'] if 'open' in result['format'] else 'literal']+=1
                found.append(dict(offset=m.start(2),**result))
            out.write(row(dict(id=key,sha256=r['sha256'],matches=found)))
    print(types.most_common(14))
