"""Strict extensions for the post-packaging owner and inactive duplicate pass."""
from followup import *
from staged import pattern
def verify_scope(o):
 p=o['path']
 if o['phase']=='draft':
  demand(re.fullmatch(r'draft/rebuild(?:02)?/game/(?:main|navigation|travel|combat)\.js',p) and o['kind']=='partial' and o['after'],'draft scope')
 elif o['phase']=='archive':
  demand((re.fullmatch(pattern,p) or p in {'draft/from-tmp/briar-travel-check/demo.html','draft/pre-rename-test.html','draft/rebuild/Briarwick-Play.html','draft/rebuild02/ANDND-Play.html','ANDND-Spells.html','private/android/next/android/build.sh','private/android/next/android/release.sh','private/android/next/ANDND-0.3.apk','private/android/next/ANDND-0.4.apk','private/android/pre-rename-test.apk','ANDND-0.2-source.zip','ANDND-0.3-source.zip','Briarwick-0.1-source.zip','private/android/next/android/push.py'}) and o['kind']=='whole' and o['after'] is None,'retired output')
 elif o['phase']=='products':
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
    demand(o['kind']=='whole' and o['phase'] in ('products','copies','archive'),'scope')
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
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py','products.py','rootproducts.py','controllers.py','followup.py','extension.py','staged.py',label+'.py')}
 manifest=D/('operations-'+label+'.jsonl');proof=D/('operations-'+label+'-proof.json')
 if args.preview:
  syntax=stage(entries,[o for o in ops if o['after']])
  with tempfile.TemporaryDirectory(prefix='andnd-followup-') as tmp:
   for o in ops:
    p=Path(tmp)/o['path'];p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(entries[o['path']]['original'] if 'original' in entries[o['path']] else inventory.content(entries[o['path']]['metadata'],audit_policy));p.chmod(o['mode'])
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
