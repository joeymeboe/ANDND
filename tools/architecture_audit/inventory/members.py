"""Offline nested container ledger. Never extract member paths or load code."""
from protect import *
import io,zipfile,base64
def fmt(name,data):
    for marker,form in [(b'PK\x03\x04','zip'),(b'PK\x05\x06','zip'),(b'\xca\xfe\xba\xbe','class'),(b'dex\n','dex'),(b'\x7fELF','elf'),(b'\x89PNG','png'),(b'\x1f\x8b','gzip'),(b'\x03\x00\x08\x00','binary-xml'),(b'\x02\x00\x0c\x00','arsc')]:
        if data.startswith(marker): return form
    if b'<html' in data[:1000].lower() or b'<!doctype html' in data[:1000].lower(): return 'html'
    return name.rsplit('.',1)[-1].lower()
def ident(parent,i,path):
    return sha(os.fsencode(parent+':'+str(i)+':'+path))
def block(name,info):
    if '\\' in name or name.startswith('/') or '..' in name.split('/') or ':' in name or name!=info.orig_filename: return 'unsafe path'
    if (info.external_attr>>16)&0o170000==stat.S_IFLNK: return 'link'
    if info.flag_bits&1: return 'encrypted'
    if info.file_size>128*1024**2: return 'inspection budget'
    if sensitive.search(name) or {'private','node_modules'} & set(name.lower().split('/')): return 'protected'
    return None
def candidates(data,kind):
    if kind=='html':
        for i,match in enumerate(re.finditer(rb'<(script|style)\b[^>]*>(.*?)</\1\s*>',data,re.I|re.S)):
            yield str(i)+('.js' if match[1].lower()==b'script' else '.css'),match[2],match.start(2)
    if kind in ('html','js','css','cjs','svg'):
        for i,match in enumerate(re.finditer(rb'data:([\w.+/-]+);base64,([\w+/=]+)',data)):
            yield str(i)+'.'+match[1].split(b'/')[-1].decode(),base64.b64decode(match[2],validate=True),match.start(2)
    if kind=='map':
        m=json.loads(data)
        for i,line in enumerate(m.get('sourcesContent',())):
            if isinstance(line,str): yield str(i)+'.js',line.encode(),None
def inspect(r,data,out,depth=0):
    kind=fmt(r['path'],data)
    r.update(format=kind,sha256=sha(data),size=len(data),status='approved')
    if kind in {'class','dex','elf','gzip','binary-xml','arsc','bin','apk','jar'}:
        r['gap']='opaque or unexpected format'
    if depth>=7: r['gap']='depth guard'
    elif kind=='zip':
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                infos=z.infolist()
                r['expected']=len(infos)
                r['listed']=0
                for i,info in enumerate(infos):
                    name=info.filename
                    child=dict(id=ident(r['id'],i,name),parent=r['id'],index=i,path=name,origin='zip')
                    reason=block(name,info)
                    if info.is_dir(): child['status']='dir'
                    elif reason: child.update(status='unresolved',gap=reason)
                    elif info.file_size>budget[0]: child.update(status='unresolved',gap='container budget')
                    else:
                        budget[0]-=info.file_size
                        try: payload=z.read(info)
                        except (zipfile.BadZipFile,RuntimeError,OSError,EOFError,ValueError):
                            child.update(status='unresolved',gap='unreadable')
                        else:
                            inspect(child,payload,out,depth+1)
                    if 'sha256' not in child: out.write(row(child))
                    r['listed']+=1
        except (zipfile.BadZipFile,ValueError,EOFError): r['gap']='malformed zip'
    elif kind in ('html','js','css','cjs','svg','map'):
        try:
            for i,(name,payload,offset) in enumerate(candidates(data,kind)):
                child=dict(id=ident(r['id'],i,name),parent=r['id'],index=i,path=name,origin='embedded',offset=offset)
                inspect(child,payload,out,depth+1)
        except (ValueError,UnicodeError): r['gap']='undecoded inline payload'
    out.write(row(r))
if __name__=='__main__':
    dest=base/'1.3/members.jsonl'
    with dest.open('w') as out:
        for m in read(entries):
            status,reason=classify(m)
            if status!='approved': continue
            r=dict(id=m['id'],path=m['path'],parent=None,origin=reason)
            try: data=content(m)
            except (OSError,ValueError):
                r.update(status='unresolved',gap='changed input')
                out.write(row(r))
                continue
            budget=[512*1024**2]
            inspect(r,data,out)
    ids=set()
    refs=set()
    hashes=set()
    gaps=collections.Counter()
    origins=collections.Counter()
    containers=members=0
    for r in read(dest):
        assert r['id'] not in ids
        ids.add(r['id'])
        if r['parent']: refs.add(r['parent'])
        if 'sha256' in r: hashes.add(r['sha256'])
        if 'expected' in r:
            containers+=1
            assert r['expected']==r['listed']
            members+=r['listed']
        if 'gap' in r: gaps[(r.get('format','unknown')+' '+r['gap'])]+=1
        origins[r['origin']]+=1
    assert not refs-ids and members==origins['zip']
    report=dict(records=len(ids),unique=len(hashes),containers=containers,origins=origins,gaps=gaps,sha256=sha(dest.read_bytes()),input=sha(approved.read_bytes()))
    save(base/'1.3/proof.json',report)
    print(report)
