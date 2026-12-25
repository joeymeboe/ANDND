"""Root-only generated artifact review. Never operate in a nested directory."""
from products import *
NAMES=['ANDND-0.2-Play.html','ANDND-0.2.apk','Briarwick-0.1.apk','Briarwick-Play.html']
def verified():
 records=jsonfile(D/'products.json')
 refs=samples();byhash={sha(b):b for b in refs}
 index={o['path']:o for o in records};seen=set()
 for m,raw,members in products():
  p=m['path'];r=index[p]
  demand(r['before']==sha(raw) and r['id']==m['id'] and p not in seen and r['members']=={n:sha(b)for n,b in members.items()},'catalog drift')
  seen.add(p);facts=r['proof']
  if facts:
   for f in facts:
    b=byhash[f['digest']];start=f['offset']
    demand(members[f['member']][start:start+len(b)]==b and refs[b]['path']==f['path'],'span')
   reason='exact condemned source spans'
  elif p in NAMES:
   name,b=next(iter(members.items()))
   for token in (b'function beginBattle(',b'function endBattle(',b'function walkFrame(',b'function commit(',b'function tick(',b'function stickStart('):
    facts.append(dict(member=name,offset=b.index(token),symbol=token.decode(),digest=sha(token)))
   reason='Bell Lane standalone combat, local movement, alternate input variant'
  else:continue
  demand(re.fullmatch(r'(?:ANDND|Briarwick)-0\.\d+\.apk|(?:ANDND-Play|ANDND-Trials|ANDND-0.2-Play|Briarwick-Play)\.html',p) and m['nlink']==1 and m['kind']=='file','scope')
  yield dict(root='checkout',phase='products',mode=stat.S_IMODE(m['mode']),before=r['before'],after=None,id=m['id'],dev=m['dev'],ino=m['ino'],path=p,kind='whole',flags=[reason],proof=facts),raw
 demand(seen==index.keys(),'membership drift')
def assemble_root(create):
 path=base/'recovery-products';file=path/'products.bin'
 if create and not path.exists():path.mkdir(mode=0o700)
 ops=[];packed=bytearray()
 for o,b in verified():
  z=zlib.compress(b,1);o['backup']=[len(packed),len(z)];packed.extend(z);ops.append(o)
 demand(len(ops)==46 and {'ANDND-0.155.apk','ANDND-Play.html'}<={o['path']for o in ops},'count')
 if create and not file.exists():
  with file.open('xb') as f:f.write(packed);f.flush();os.fsync(f.fileno());os.fchmod(f.fileno(),0o400)
  path.chmod(0o500)
 blob=get(file);demand(blob==packed and stat.S_IMODE(file.stat().st_mode)==0o400,'recovery')
 for o in ops:
  i,n=o['backup'];demand(sha(zlib.decompress(blob[i:i+n]))==o['before'],'restore')
 return ops,blob
def retire(root,ops,journal=None):
 identity={}
 for o in ops:
  p=o['path'];demand('/' not in p and not p.startswith('.') and o['phase']=='products' and o['kind']=='whole' and o['after'] is None,'scope')
  st=(root/p).lstat();identity[p]=(st.st_dev,st.st_ino,st.st_ctime_ns)
  if journal:demand((st.st_dev,st.st_ino)==(o['dev'],o['ino']),'identity')
  with destination(root,p) as(fd,name):check(fd,name,o,identity[p])
 def log(x):
  if journal:journal.write(row(x));journal.flush();os.fsync(journal.fileno())
 for o in ops:
  p=o['path'];log(dict(id=o['id'],state='intent',before=o['before']))
  with destination(root,p) as(fd,name):
   check(fd,name,o,identity[p]);os.unlink(name,dir_fd=fd);os.fsync(fd)
  verify_after(root,o);log(dict(id=o['id'],state='verified',after=None))
 for o in ops:verify_after(root,o)
def main():
 parser=argparse.ArgumentParser(description=__doc__);mode=parser.add_mutually_exclusive_group()
 mode.add_argument('--preview',action='store_true');mode.add_argument('--apply');parser.add_argument('--approval');args=parser.parse_args()
 if not args.preview and not args.apply:print('No action');return
 demand(ROOT==Path.cwd() and D.resolve()==ROOT/D,'checkout')
 ops,blob=assemble_root(args.preview)
 packet=''.join(map(row,ops)).encode();digest=sha(packet)
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py','products.py','rootproducts.py')}
 manifest=D/'operations-products.jsonl';proof=D/'operations-products-proof.json'
 if args.preview:
  with tempfile.TemporaryDirectory(prefix='andnd-generated-') as tmp:
   for o in ops:
    p=Path(tmp)/o['path'];i,n=o['backup'];p.write_bytes(zlib.decompress(blob[i:i+n]));p.chmod(o['mode'])
   retire(Path(tmp),ops)
  manifest.write_bytes(packet)
  save(proof,dict(manifest=digest,runner=runner,seal=sha(blob),verified=len(ops),applied=False,scope='Generated root products only. Preserve source, checksums, feed, live state, older reader and rollback.'))
  print(digest,checksum(proof));return
 pin(args.apply);pin(args.approval)
 demand(args.apply==digest and get(manifest)==packet,'manifest drift')
 review=get(D/'coordinator-products.json');demand(sha(review)==args.approval,'approval drift')
 approval=json.loads(review);evidence=jsonfile(proof)
 demand(approval['proof']==checksum(proof) and evidence['manifest']==digest and evidence['runner']==runner and evidence['seal']==sha(blob),'preview drift')
 demand(validate_request(approval,digest,ops)==ops,'full product batch only')
 with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
  fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB);retire(ROOT,ops,receipt)
 print('Verified products',len(ops))
if __name__=='__main__':main()
