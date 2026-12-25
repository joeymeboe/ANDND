"""Static Android disassembly and asset classification, once per digest."""
import tempfile,subprocess,functools
from provenance import *
from members import io,zipfile,block
sdk=Path.home()/'Documents/Infinite Money/.android-dev'
build=sdk/'sdk/build-tools/35.0.0'
javap=sdk/'jdk-21.0.13.1+2/bin/javap'
dest=base/'1.3'
provenance_file=dest/'provenance.jsonl'
rows={m['id']:m for file in [dest/'members.jsonl',part,delta,provenance_file] for m in read(file)}
inputs={m['id']:m for m in read(entries) if m['id'] in rows}
@functools.lru_cache(maxsize=4)
def retrieve(key):
    r=rows[key]
    if not r['parent']: data=content(inputs[key],audit_policy)
    elif r['origin']=='zip':
        with zipfile.ZipFile(io.BytesIO(retrieve(r['parent']))) as z:
            info=z.infolist()[r['index']]
            assert info.filename==r['path'] and not block(info.filename,info)
            data=z.read(info)
    else: raise ValueError()
    assert sha(data)==r['sha256']
    return data
def run(args):
    sub=subprocess.run(args,capture_output=True,timeout=40)
    if sub.returncode: raise ValueError('decoder failed')
    return sub.stdout
def main():
    previous=list(read(dest/'decoded.jsonl')) if (dest/'decoded.jsonl').exists() else []
    seen={r['sha256'] for r in previous if r['status']=='decoded'}
    counts=collections.Counter()
    with tempfile.TemporaryDirectory() as tmp,(dest/'decoded.jsonl').open('w') as f:
        for x in previous: f.write(row(x))
        for key,r in rows.items():
            if not r.get('gap') or r.get('sha256') in seen: continue
            fmt=r.get('format')
            if fmt not in {'dex','class','binary-xml','arsc','bin'}:continue
            seen.add(r['sha256'])
            result=dict(id=key,sha256=r['sha256'],format=fmt)
            try:
                data=retrieve(key)
                if fmt=='bin':
                    assert r['path'].endswith('scene.bin')
                    result['producer']='game/export.py mesh data'
                elif fmt in ('dex','class'):
                    file=Path(tmp)/('code.'+fmt)
                    file.write_bytes(data)
                    raw=run([build/'dexdump','-d',file] if fmt=='dex' else [javap,'-c','-p',file])
                    result.update(disassembly=sha(raw),bytes=len(raw),methods=[x.decode('utf8','replace').strip() for x in raw.splitlines() if (b'name          :' in x if fmt=='dex' else x.endswith(b');'))])
                else:
                    file=Path(tmp)/'test.apk'
                    file.write_bytes(retrieve(r['parent']))
                    raw=run([build/'aapt2','dump','resources',file] if fmt=='arsc' else [build/'aapt2','dump','xmltree',file,'--file',r['path']])
                    result.update(structure=sha(raw),bytes=len(raw))
                result['status']='decoded'
            except (ValueError,AssertionError,subprocess.TimeoutExpired,OSError):result['status']='open'
            counts[fmt+' '+result['status']]+=1
            f.write(row(result))
    print(counts)
if __name__=='__main__': main()
