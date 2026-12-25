"""Common reviewed batch preflight. Exact source spans and sealed generated products only."""
from rootproducts import *
from controllers import CONTROL,PRIOR
def baseline(name,digest):
 rows=pinned(name,digest)
 archive=jsonfile(base/'1.5/recovery.json');blob=get(base/'recovery/baseline.bin')
 demand(archive['verified'] and sha(blob)==archive['seal'],'baseline drift')
 refs={o['path']:o for o in archive['items']}
 chains=[pinned('operations.jsonl',FIRST),pinned('operations-supplement.jsonl','d7300337d6a474503ae0604e9437ebeced54425d570b7de1ee94df9527b8ad49'),pinned('operations-controllers.jsonl','1d4807b6a1d87f193e1a7530296f792d909b5b18947daf0adc010698d0664f99')]
 entries={};ops=[]
 for i,r in enumerate(rows):
  p=r['path'];safe(p);b=refs[p]
  demand(p not in entries and r.get('approved',r.get('approval')) is False and r['kind'] in ('mixed','partial') and b==r.get('backup',b),'source')
  raw=zlib.decompress(blob[b['offset']:b['offset']+b['length']]);demand(sha(raw)==b['sha256'],'seal drift')
  for group in chains:
   for o in group:
    if o['path']==p:raw=apply(pinned('guidance-active.jsonl',o['sourceHash'])[o['index']] if o['phase']=='guidance' else o,raw)
  demand(raw==get(ROOT/p) and r.get('id',b['id'])==b['id'] and r.get('mode',b['mode'])==b['mode'],'drift')
  entries[p]=dict(original=raw,modified=apply(r,raw),record=r)
  op=dict(root='checkout',phase='guidance' if 'packaging' in name else 'gameplay',kind=r['kind'],mode=b['mode'],id=b['id'],path=p,backup=b,sourceHash=digest,index=i,before=r['before'],after=r['after'],ranges=r['ranges'],flags=['independent-review'])
  ops.append(op)
 return entries,ops,archive['seal']
def verify_scope(o):
 p=o['path']
 if o['phase']=='products':
  demand(re.fullmatch(r'ANDND-0\.(?:4[2-9]|5[0-9]|6[01])\.apk',p) and o['after'] is None,'APK scope')
 elif o['phase']=='guidance':
  safe(p);demand(o['after'] and p.endswith(('.md','.sh','.cjs')) and p.startswith(('android/','draft/rebuild/','draft/rebuild02/','game/','campaign/mapmaking/v2/release/','campaign/offline/release/','README.md','TESTING.md','Demo.md')),'packaging scope')
 else:allowed(o)
 demand(o['id']==sha(os.fsencode('checkout:'+p)) and o['mode'] in (0o600,0o644,0o700,0o755),'identity')
def perform(root,entries,ops,journal=None):
 identities={}
 for o in ops:
  p=o['path'];verify_scope(o)
  with destination(root,p) as (fd,name):
   st=os.stat(name,dir_fd=fd,follow_symlinks=False)
   identities[p]=(st.st_dev,st.st_ino,st.st_ctime_ns)
   if journal and 'dev' in o:demand((st.st_dev,st.st_ino)==(o['dev'],o['ino']),'file moved')
   check(fd,name,o,identities[p])
 def log(x):
  if journal:journal.write(row(x));journal.flush();os.fsync(journal.fileno())
 for o in ops:
  p=o['path'];log(dict(id=o['id'],state='intent',before=o['before']))
  with destination(root,p) as(fd,name):
   check(fd,name,o,identities[p])
   if o['after'] is None:
    demand(o['kind']=='whole' and o['phase'] in ('products','copies'),'scope')
    os.unlink(name,dir_fd=fd)
   else:
    raw=entries[p]['modified'];demand(sha(raw)==o['after'],'after mismatch')
    tmp='.audit-'+secrets.token_hex(16)
    with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd),'wb') as f:
     f.write(raw);f.flush();os.fchmod(f.fileno(),o['mode']);os.fsync(f.fileno())
    check(fd,name,o,identities[p]);os.replace(tmp,name,src_dir_fd=fd,dst_dir_fd=fd)
   os.fsync(fd)
  verify_after(root,o);log(dict(id=o['id'],state='verified',after=o['after']))
 for o in ops:verify_after(root,o)
def launch(label,build):
 parser=argparse.ArgumentParser(description=__doc__);mode=parser.add_mutually_exclusive_group()
 mode.add_argument('--preview',action='store_true');mode.add_argument('--apply');parser.add_argument('--approval');args=parser.parse_args()
 if not args.preview and not args.apply:print('No action');return
 demand(ROOT==Path.cwd() and D.resolve()==ROOT/D,'checkout')
 entries,ops,seals=build(args.preview)
 demand(len(ops)==len(set(o['id'] for o in ops))==len(entries),'scope conflict')
 packet=''.join(map(row,ops)).encode();digest=sha(packet)
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py','products.py','rootproducts.py','controllers.py','followup.py',label+'.py')}
 manifest=D/('operations-'+label+'.jsonl');proof=D/('operations-'+label+'-proof.json')
 if args.preview:
  syntax=stage(entries,[o for o in ops if o['after']])
  with tempfile.TemporaryDirectory(prefix='andnd-followup-') as tmp:
   for o in ops:
    p=Path(tmp)/o['path'];p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(entries[o['path']]['original']);p.chmod(o['mode'])
   perform(Path(tmp),entries,ops)
  manifest.write_bytes(packet)
  save(proof,dict(manifest=digest,runner=runner,seals=seals,syntax=syntax,verified=len(ops),applied=False))
  print(digest,checksum(proof));return
 pin(args.apply);pin(args.approval)
 demand(args.apply==digest and get(manifest)==packet,'manifest drift')
 review=get(D/('coordinator-'+label+'.json'));demand(sha(review)==args.approval,'approval drift')
 approval=json.loads(review);evidence=jsonfile(proof)
 demand(approval['proof']==checksum(proof) and evidence['manifest']==digest and evidence['runner']==runner and evidence['seals']==seals,'preview drift')
 demand(validate_request(approval,digest,ops)==ops,'full batch only')
 with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
  fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB);perform(ROOT,entries,ops,receipt)
 print('Verified',len(ops))
def persist(label,packed,preview):
 folder=base/('recovery-'+label);file=folder/'sealed.bin'
 if preview and not folder.exists():
  folder.mkdir(mode=0o700)
  with file.open('xb') as f:f.write(packed);f.flush();os.fsync(f.fileno());os.fchmod(f.fileno(),0o400)
  folder.chmod(0o500)
 blob=get(file);demand(blob==packed and stat.S_IMODE(file.stat().st_mode)==0o400,'backup')
 return sha(blob)
