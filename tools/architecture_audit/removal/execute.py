"""Preview or apply a coordinator-pinned selection. No actions without a mode.
Never builds, restores over a checkout, follows links or contacts a service.
"""
from rehearse import *
import contextlib,fcntl,secrets
from provenance import audit_policy
ROOT=Path(__file__).resolve().parents[3]
steps=['guidance','gameplay','copies']
def jsonfile(path):return json.loads(get(path))
def checksum(file):return sha(get(file))
def pin(s):
    demand(isinstance(s,str) and re.fullmatch('[a-f0-9]{64}',s),'invalid digest')
    return s
def eligible_copy(p):
    return bool(re.fullmatch(r'ANDND-0\.(?:[1-9]|[1-9]\d|1[0-4]\d|15[0-4])\.apk',p) or
      re.fullmatch(r'private/android/build\.[a-zA-Z0-9]+/(?:assets/ANDND-Play\.html|(?:aligned|game|signed)\.apk)',p) or
      re.fullmatch(r'private/zerotier44/release(?!146a/|153a/)\d+[a-z]?/(?:campaign/content-packs/(?:play-map|play-session)\.cjs|game/content-packs/play\.js|ANDND-Play\.html|campaign/expedition-demo\.cjs|(?:game|campaign)/(?:[\w-]+/)*[\w-]+\.c?js)',p))
def allowed(op):
    p=op['path']
    demand(op['phase'] in steps and op['mode'] in (0o600,0o644,0o700,0o755) and op['id']==sha(os.fsencode('checkout:'+p)),'identity or mode')
    if op['phase']=='copies':
        demand(eligible_copy(p) and op['after'] is None,'non-copy or protected deployment')
    else:
        safe(p)
        demand(p.startswith(('game/','campaign/','tools/campaign64/','tests/','design/production/','android/','draft/rebuild02/android/')) or p in ('TODO.md','ROADMAP.md'),'forbidden root')
        demand(not p.endswith(('.service','.xml','.apk','.json','.bin')) and not p.startswith(('game/architecture_audit/','campaign/adventures/','campaign/memory/')),'protected input')
def catalog():
    return {m['id']:m for m in read(inventory.entries) if m['kind']=='file' and m['root']=='checkout' and m['nlink']==1}
def copied(name,whole,meta):
    doc=jsonfile(D/(name+'.json'))
    demand(doc['verified'],'unverified copies')
    location=doc.get('sealedPath','recovery-copies/copies.bin')
    demand(location in {'recovery-copies/copies.bin','recovery-extra/copies.bin','recovery-launchers/copies.bin'},'copy seal location')
    stream=get(base/location)
    demand(sha(stream)==doc['seal'],'copy seal changed')
    if name in ('extra-copies','launcher-copies'):
        for file,h in doc['inputs'].items():
            demand(file in [str(base/'3.5/v4/retirement.json'),str(base/'3.5/v4/extra.json')] and checksum(Path(file))==h,'alias proof drift')
    result=[]
    for i,x in enumerate(doc['records']):
        if not x['eligible'] or not any(t['source'] in whole for t in x['proof']):continue
        if name in ('extra-copies','launcher-copies'):demand(x['path'].split('/',3)[-1]==x['proof'][0]['source'],'source mismatch')
        m=meta[x['id']]
        demand(m['path']==x['path'] and eligible_copy(m['path']),'ineligible source '+m['path'])
        off,n=x['recovery']
        raw=zlib.decompress(stream[off:off+n])
        demand(sha(raw)==x['before'] and stat.S_IMODE(m['mode'])==x['mode'],'backup mismatch')
        result.append(dict(root='checkout',phase='copies',id=x['id'],path=x['path'],dev=m['dev'],ino=m['ino'],mode=x['mode'],
            group=x['kind'],kind='whole',before=x['before'],after=None,source=name,index=i,sourceHash=None,
            backup=dict(seal=doc['seal'],offset=off,length=n),proof=x['proof'],approval=False,expected='Generated copy unavailable. Keep independent rollback and live delivery intact.'))
    h=checksum(D/(name+'.json'))
    for x in result:x['sourceHash']=h
    return result
def facts(items):
    t=jsonfile(D/'retained-facts.json')
    demand(checksum(D/'inert.json')==t['inert'],'inert facts drift')
    report={}
    for x in t['items']:
        item=items[x['path']]['record']
        demand(x['before']==item['before'] and item['backup']==x['backup'],'fact backup mismatch')
        preserved={(a['start'],a['end'],a['sha256']) for a in x['ranges'] if a['facts']}
        for s in item['ranges']:
            demand((s['start'],s['end'],s['sha256']) in preserved,'missing fact span '+x['path'])
        report[x['path']]=len(item['ranges'])
    return report
def assemble(gameplay,extra=False):
    demand(re.fullmatch('gameplay-v[0-9]+',gameplay),'expected versioned gameplay')
    sources=['guidance-active',gameplay]
    items=validate(sources)
    demand(gameplay=='gameplay-v4' and checksum(D/'gameplay-v4.jsonl')=='fc1274918f81647ea8e125636c830d4922c50cb266626a63854d196aa816be45' and checksum(D/'guidance-active.jsonl')=='9a4d5796725583daea297397e84d0e472681820754e715e8c98a5eb871e01c8a','unreviewed version')
    probe=jsonfile(D/'recovery-v4.json')
    demand(probe['passed'] and probe['ledger']==checksum(D/'gameplay-v4.jsonl') and probe['fixture']==checksum(Path('tests/overnight-packs-owner.cjs')) and probe['synthetic']==checksum(D/'field-fixture.json'),'recovery evidence mismatch')
    originals=jsonfile(base/'1.5/recovery.json')['items']
    for name in ('campaign/content-packs/owner-backup.cjs','campaign/catalog66/index.cjs','game/house-members.js'):
        demand(name not in items and checksum(Path(name))==next(m['sha256'] for m in originals if m['path']==name),'protected validation changed')
    confirmed=facts(items)
    manifest=[]
    for src,phase in zip(sources,steps):
        for op in ordered({p:x for p,x in items.items() if x['source']==src}):
            op['phase']=phase
            if op['path'] in confirmed:op['inertSpans']=confirmed[op['path']]
            if op['path']=='campaign/content-packs/host.cjs':op['expected']='Prior owner backup verification cannot replay its host. Backup and restore must stay closed, never acknowledge without validation.'
            if op['path']=='campaign/player37-play.cjs':demand(not any(x['line']<=24<=x['endLine'] for x in op['ranges']),'resume validation loss')
            if op['path'] in ('ROADMAP.md','TODO.md'):demand('stale completion' not in op['flags'],'stale statuses')
            manifest.append(op)
    whole={x['path'] for x in manifest if x['kind']=='whole'}
    meta=catalog()
    for name in (['copies','extra-copies','launcher-copies'] if extra else ['copies']):manifest.extend(copied(name,whole if name=='copies' else set(items),meta))
    demand(len(set(x['id']for x in manifest))==len(manifest),'duplicate operations')
    for op in manifest:allowed(op)
    return items,manifest
@contextlib.contextmanager
def destination(root,p):
    flags=os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW
    parent=os.open(root,flags)
    try:
        for part in p.split('/')[:-1]:
            demand(part not in ('.','..',''),'bad parent')
            new=os.open(part,flags,dir_fd=parent)
            os.close(parent);parent=new
        yield parent,p.rsplit('/',1)[-1]
    finally:os.close(parent)
def check(fd,name,op,expected):
    st=os.stat(name,dir_fd=fd,follow_symlinks=False)
    demand(stat.S_ISREG(st.st_mode) and st.st_nlink==1 and st.st_uid==os.getuid() and stat.S_IMODE(st.st_mode)==op['mode'],'alias, owner or mode')
    demand((st.st_dev,st.st_ino,st.st_ctime_ns)==expected,'identity changed')
    with os.fdopen(os.open(name,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd),'rb') as f:
        demand(os.fstat(f.fileno())==st,'changed open')
        demand(sha(f.read())==op['before'],'before drift')
def write_one(root,op,expected,after):
    allowed(op)
    with destination(root,op['path']) as (fd,name):
        check(fd,name,op,expected)
        if op['after'] is None:
            demand(not after and op['kind']=='whole','bad whole edit')
            os.unlink(name,dir_fd=fd)
        else:
            demand(sha(after)==op['after'],'replacement drift')
            temp='.audit-'+secrets.token_hex(16)
            with os.fdopen(os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd),'wb') as f:
                f.write(after);f.flush();os.fchmod(f.fileno(),op['mode']);os.fsync(f.fileno())
            check(fd,name,op,expected)
            os.replace(temp,name,src_dir_fd=fd,dst_dir_fd=fd)
        os.fsync(fd)
def verify_after(root,op):
    p=root/op['path']
    if op['after'] is None:demand(not os.path.lexists(p),'unexpected residual file')
    else:demand(checksum(p)==op['after'] and stat.S_IMODE(p.stat().st_mode)==op['mode'],'after drift')
def run(root,items,ops,meta,receipt,simulate):
    expected={}
    for op in ops:
        allowed(op);p=op['path'];m=meta[op['id']]
        demand(m['path']==p and m['dev']==op['dev'] and m['ino']==op['ino'],'wrong source')
        raw=inventory.content(m,audit_policy)
        demand(sha(raw)==op['before'],'checkout drift')
        target=root/p
        if simulate:
            target.parent.mkdir(parents=True,exist_ok=True)
            with target.open('xb') as f:f.write(raw)
            target.chmod(op['mode'])
        st=target.lstat()
        expected[p]=(st.st_dev,st.st_ino,st.st_ctime_ns)
        with destination(root,p) as (fd,name):check(fd,name,op,expected[p])
    for op in ops:
        p=op['path']
        if receipt:
            receipt.write(row(dict(id=op['id'],state='intent',before=op['before'])));receipt.flush();os.fsync(receipt.fileno())
        write_one(root,op,expected[p],items[p]['modified'] if p in items else b'')
        verify_after(root,op)
        if receipt:
            receipt.write(row(dict(id=op['id'],state='verified',after=op['after'])));receipt.flush();os.fsync(receipt.fileno())
    for op in ops:verify_after(root,op)
def validate_request(approval,digest,manifest):
    demand(approval['manifest']==digest and approval['approved'] is True and approval['reviewer']=='coordinator' and approval['scope']=='exact-checkout-removal','unauthorized')
    ids=approval['ids'];wanted=set(ids);ops=[x for x in manifest if x['id'] in wanted]
    demand(ids==[x['id']for x in ops] and ids and len(set(ids))==len(ids),'scope ordering or completeness')
    demand(approval['riskReviewed']==[x['id']for x in ops if x.get('flags')],'explicit risk decisions required')
    return ops
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    runmode=parser.add_mutually_exclusive_group()
    runmode.add_argument('--preview',action='store_true')
    runmode.add_argument('--apply',metavar='MANIFEST_SHA256')
    parser.add_argument('--gameplay')
    parser.add_argument('--extra',action='store_true')
    parser.add_argument('--approval',metavar='APPROVAL_SHA256')
    args=parser.parse_args()
    if not args.preview and not args.apply:
        print('No operation. Explicit preview or coordinator-pinned application required.');return
    demand(Path.cwd()==ROOT and D.resolve()==ROOT/D,'wrong checkout')
    if args.apply:pin(args.apply);pin(args.approval)
    else:demand(not args.approval,'preview only')
    items,ops=assemble(args.gameplay,args.extra)
    packet=''.join(map(row,ops)).encode()
    digest=sha(packet)
    files={name:checksum(D/name)for name in ('inert.json','retained-facts.json','recovery-v4.json','field-fixture.json')}
    runner={name:checksum(Path(__file__).with_name(name)) for name in ['execute.py','rehearse.py']}
    meta=catalog()
    if args.preview:
        syntax=stage(items,[x for x in ops if x['phase']!='copies'])
        with tempfile.TemporaryDirectory(prefix='andnd-audit-stage-') as folder:
            root=Path(folder)
            profile=root/'profile';profile.mkdir()
            player={'save':b'{"revision":42}','mirror':b'{"revision":41}','queue':b'{"pending":true}'}
            for n,b in player.items():(profile/n).write_bytes(b)
            run(root,items,ops,meta,None,True)
            for n,b in player.items():demand(get(profile/n)==b,'profile changed')
        (D/'operations.jsonl').write_bytes(packet)
        proof=dict(manifest=digest,runner=runner,files=files,source=args.gameplay,extra=args.extra,counts=collections.Counter(x['phase']for x in ops),verified=len(ops),applied=False,syntax=syntax)
        save(D/'operations-proof.json',proof)
        print(digest,proof['counts']);return
    demand(digest==args.apply and get(D/'operations.jsonl')==packet,'manifest mismatch')
    proof=jsonfile(D/'operations-proof.json')
    demand(proof['manifest']==digest and proof['runner']==runner and proof['files']==files and proof['verified']==len(ops),'rehearsal required')
    review=get(D/'coordinator-approval.json')
    demand(sha(review)==args.approval,'approval drift')
    approval=json.loads(review)
    demand(approval['proof']==checksum(D/'operations-proof.json'),'proof changed')
    subset=validate_request(approval,digest,ops)
    with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
        fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB)
        run(ROOT,items,subset,meta,receipt,False)
    print('Verified operations',len(subset))
if __name__=='__main__':main()
