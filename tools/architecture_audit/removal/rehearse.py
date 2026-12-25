"""Validate proposals against a frozen checkout. Operate only in fresh disposable stages."""
import argparse,collections,json,os,re,stat,sys,tempfile,zlib,subprocess,ast
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'inventory'))
import protect as inventory
from scan import base,read,row,save,sha
if not __debug__:raise RuntimeError('optimized mode is not supported')
D=base/'4.1'
def demand(condition,message):
    if not condition:raise ValueError(message)
def safe(p):
    demand(isinstance(p,str) and re.fullmatch(r'[\w.-]+(?:/[\w.-]+)*',p) and not any(t.startswith('.') for t in p.split('/')) and not p.startswith('private/') and p!='AGENTS.md','invalid path')
def get(p):
    demand(stat.S_ISREG(p.lstat().st_mode) and p.lstat().st_nlink==1 and p.resolve()==p.absolute(),'metadata link or alias')
    return p.read_bytes()
def apply(r,raw):
    demand(sha(raw)==r['before'],'before drift')
    previous=len(raw)
    ends=set()
    for span in sorted(r['ranges'],key=lambda x:(x['start'],x['end']),reverse=True):
        i,j=span['start'],span['end']
        demand(span['unit']=='byte' and type(i)==type(j)==int and 0<=i<=j<=previous and i not in ends,'overlap or bounds')
        demand(span['sha256']==sha(raw[i:j]),'range drift')
        op=span.get('operation','delete')
        demand(op in ('delete','replace','insert') and ((op=='insert')==(i==j)),'bad operation')
        repl=span.get('replacement','').encode()
        demand(not repl if op=='delete' else bool(repl),'invalid replacement')
        raw=raw[:i]+repl+raw[j:]
        ends.add(i)
        previous=i
    demand((sha(raw) if raw else None)==r['after'] and (not raw)==(r['kind']=='whole'),'after mismatch')
    return raw
def restrictions(r):
    p=r['path']
    flags=[]
    if p in ('ROADMAP.md','TODO.md') and any('[x]' in x.get('replacement','') or '**100%**' in x.get('replacement','') for x in r['ranges']):flags.append('stale completion')
    if p in ('game/expedition65/combat.js','game/expedition65/world.js','game/world.js','game/bell-quest.js','game/square.js','game/explore.js'):
        flags.append('authored facts and consequences require retained source')
    if p=='campaign/player37-play.cjs' and any(x['line']<=24<=x['endLine'] for x in r['ranges']):flags.append('resume returns no validated state')
    if p.startswith('campaign/content-packs/') and p.rsplit('/',1)[1] in ('field.cjs','host.cjs','play-session.cjs','play-map.cjs','play.cjs'):
        flags.append('owner-backup requires validated replay, preserve verifier')
    if p.startswith('evidence/'):flags.append('historical evidence, owner review of supersession only')
    if p in ('android/build.sh','android/publish.py','android/release.sh','campaign/offline/release/unit.cjs'):flags.append('release guard requires designated review')
    return flags
def validate(selections):
    recovery=json.loads(get(base/'1.5/recovery.json'))
    blob=get(base/'recovery/baseline.bin')
    demand(recovery['verified'] and sha(blob)==recovery['seal'],'baseline not verified')
    originals={x['path']:x for x in recovery['items']}
    items={}
    for src in selections:
        demand(re.fullmatch(r'(?:gameplay|guidance)(?:-v[0-9]+|-active)?',src),'source denied')
        packet=get(D/(src+'.jsonl'))
        proof=json.loads(get(D/(src+'-proof.json')))
        demand(proof['sha256']==sha(packet) and proof['recovery']==recovery['seal'],'proposal pin')
        records=[json.loads(x) for x in packet.splitlines()]
        demand(len(records)==proof['count'] and sum(len(r['ranges'])for r in records)==proof['ranges'],'proposal census')
        for i,r in enumerate(records):
            p=r['path'];safe(p)
            demand(p not in items and r['approval'] is False,'conflict or self approval')
            b=originals[p]
            demand(r['backup']==b and r['mode']==b['mode'] and r['id']==b['id'] and r['before']==b['sha256'],'recovery mismatch')
            items[p]=dict(record=r,source=src,sourceHash=proof['sha256'],index=i)
    seen=set()
    for m in read(inventory.entries):
        p=m['path']
        if p not in items:continue
        demand(p not in seen and m['root']=='checkout' and m['kind']=='file' and m['nlink']==1,'entry collision')
        seen.add(p)
        item=items[p];r=item['record'];b=r['backup']
        demand(all(r[k]==m[k] for k in ('id','dev','ino')) and stat.S_IMODE(m['mode'])==r['mode'],'file identity')
        raw=zlib.decompress(blob[b['offset']:b['offset']+b['length']])
        demand(inventory.content(m)==raw,'changed source')
        item.update(original=raw,modified=apply(r,raw),entry=m)
    demand(seen==items.keys(),'missing file')
    return items
def ordered(items):
    # Callers before providers. Record strongly connected remainder for joint treatment.
    pending={p:{c for c in i['record'].get('callers',()) if c in items and c!=p} for p,i in items.items()}
    n=0
    while pending:
        heads=sorted(k for k,v in pending.items() if not (v&pending.keys()))
        joint=not heads
        if joint:heads=sorted(pending)
        for p in heads:
            item=items[p];r=item['record']
            yield dict(root='checkout',path=p,id=r['id'],dev=r['dev'],ino=r['ino'],mode=r['mode'],before=r['before'],after=r['after'],group=r['group'],kind=r['kind'],
                source=item['source'],sourceHash=item['sourceHash'],index=item['index'],backup=r['backup'],wave=n,jointReview=joint,
                ranges=[{k:v for k,v in x.items() if k!='replacement'}|dict(replacementHash=sha(x.get('replacement','').encode()))for x in r['ranges']],
                preserve=r['preserve'],callers=r['callers'],aliases=r.get('aliases',[]),producer=r.get('producer','2.4/authority.json and 2.5/producers.json'),
                findingIds=r.get('findingIds',[]),rules=r.get('rules',r.get('rule')),approval=False,flags=restrictions(r),
                expected=r.get('expected',r.get('risk')))
            del pending[p]
        n+=1
def stage(items,manifest):
    # Only this process creates the destination. Never accept a path from the packet.
    with tempfile.TemporaryDirectory(prefix='andnd-check-') as folder:
        root=Path(folder)
        profile=root/'profile'
        profile.mkdir(mode=0o700)
        records={'saved':b'{"revision":5,"character":"synthetic"}','pending':b'{"actions":[1,2]}','prior':b'{"revision":4}'}
        for name,body in records.items():(profile/name).write_bytes(body)
        for op in manifest:
            p=op['path'];safe(p)
            item=items[p];target=root/'project'/p
            target.parent.mkdir(parents=True,exist_ok=True)
            demand(target.parent.resolve()==target.parent and not target.exists(),'nonempty target')
            with target.open('xb') as out:out.write(item['original'])
        for op in manifest:
            p=op['path'];target=root/'project'/p
            raw=get(target);new=apply(items[p]['record'],raw)
            demand(new==items[p]['modified'],'different preview')
            if new:
                temp=target.with_name(target.name+'.candidate')
                with temp.open('xb') as out:out.write(new)
                temp.replace(target)
                demand(sha(get(target))==op['after'],'stage drift')
            else:
                target.unlink()
                demand(not target.exists(),'whole-file preview')
        result={}
        for op in manifest:
            target=root/'project'/op['path']
            if op['after'] is not None:
                data=get(target)
                if target.suffix=='.py':ast.parse(data)
                if target.suffix=='.sh':demand(subprocess.run(['/usr/bin/bash','--noprofile','--norc','-n'],input=data,env={'PATH':'/usr/bin'},capture_output=True).returncode==0,'shell syntax')
                if target.suffix in ('.js','.cjs'):result[op['id']]=data.decode()
        check="""const acorn=require('internal/deps/acorn/acorn/dist/acorn');for(const [id,text] of Object.entries(JSON.parse(require('fs').readFileSync(0))))try{acorn.parse(text,{ecmaVersion:'latest',allowHashBang:true})}catch{console.log(id)}"""
        proc=subprocess.run(['node','--expose-internals','-e',check],input=json.dumps(result).encode(),capture_output=True)
        demand(not proc.returncode and not proc.stdout,'staged syntax failure')
        for op in manifest:
            target=root/'project'/op['path']
            target.write_bytes(items[op['path']]['original'])
            target.chmod(op['mode'])
            demand(sha(get(target))==op['before'] and stat.S_IMODE(target.stat().st_mode)==op['mode'],'restore failure')
        for name,body in records.items():demand(get(profile/name)==body,'synthetic profile touched')
        return dict(restored=len(manifest),syntheticPreserved=len(records),syntaxJS=len(result))
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources',nargs='+',default=['guidance-active','gameplay-v4'])
    parser.add_argument('--preview',action='store_true')
    parser.add_argument('--subset',help='Reviewed selection JSON with manifest, IDs and reviewer')
    args=parser.parse_args()
    if not args.preview:
        print('No operation. --preview is disposable only.')
        return
    items=validate(args.sources)
    manifest=list(ordered(items))
    packet=''.join(row(x)for x in manifest).encode()
    digest=sha(packet)
    if args.subset:
        doc=json.loads(get(D/('selection-'+str(int(args.subset))+'.json')))
        demand(doc['manifest']==digest and doc['approved'] is True and doc['reviewer']=='coordinator','approval mismatch')
        wanted=set(doc['ids'])
        manifest=[x for x in manifest if x['id'] in wanted]
        demand(0<len(wanted)==len(manifest)==len(doc['ids']) and not any(x['flags'] for x in manifest),'blocked or unknown subset')
    report=stage(items,manifest)
    report.update(sha256=digest,approval=False,applied=False,disposable=True,count=len(manifest),ranges=sum(len(x['ranges'])for x in manifest),
        groups=collections.Counter(x['group']for x in manifest),flags=collections.Counter(f for x in manifest for f in x['flags']))
    if not args.subset:
        (D/'combined.jsonl').write_bytes(packet)
        save(D/'combined-proof.json',report)
    print(report)
if __name__=='__main__':main()
