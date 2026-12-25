"""Second pass only. Reconstruct from sealed originals. Require the complete V4 journal before checkout application."""
from execute import *
FIRST='a7868ce852cacc759e9276bafa0ecc87eea9c06731908d5f5148d9a9713e4c6d'
SECOND='17c91028fcb0bb7fc5afdfe88ceaa958a945ffb459340f4b8119058e1f7f6569'
def pinned(name,digest):
 data=get(D/name);demand(sha(data)==digest,'changed '+name)
 return list(map(json.loads,data.splitlines()))
def prepare():
 first=pinned('operations.jsonl',FIRST)
 prior={o['path']:o for o in first}
 delta=pinned('projected-supplement.jsonl',SECOND)
 v4=pinned('gameplay-v4.jsonl','fc1274918f81647ea8e125636c830d4922c50cb266626a63854d196aa816be45')
 archive=jsonfile(base/'1.5/recovery.json')
 blob=get(base/'recovery/baseline.bin')
 demand(archive['verified'] and sha(blob)==archive['seal'],'seal drift')
 refs={o['path']:o for o in archive['items']}
 items={};ops=[];meta=catalog()
 for i,r in enumerate(delta):
  p=r['path'];safe(p);b=refs[p];m=meta[b['id']]
  demand(p not in items and p.startswith('game/') and p.endswith('.js') and r['approved'] is False and r['kind']=='partial','scope')
  demand(b==r['backup'] and m['path']==p and stat.S_IMODE(m['mode'])==b['mode'],'identity')
  raw=zlib.decompress(blob[b['offset']:b['offset']+b['length']])
  demand(sha(raw)==b['sha256']==r['base'],'seal mismatch')
  if p in prior:
   o=prior[p]
   demand(o['source']=='gameplay-v4' and o['backup']==b and o['after']==r['before'] and v4[o['index']]['path']==p,'wrong projection')
   raw=apply(v4[o['index']],raw)
  else:
   demand(p in ['game/encounter.js','game/wolf-rules.js'],'unexpected new path')
  demand(all(s.get('operation','delete')=='delete' for s in r['ranges']),'nondeletion')
  after=apply(r,raw)
  op=dict(path=p,id=b['id'],phase='gameplay',mode=b['mode'],kind='partial',before=r['before'],after=r['after'],backup=b,first=FIRST,sourceHash=SECOND,index=i,flags=['review-data-and-consumers'],ranges=r['ranges'])
  allowed(op);ops.append(op);items[p]=dict(record=r,original=raw,modified=after)
 demand(len(ops)==17 and sum(len(o['ranges'])for o in ops)==95,'wrong count')
 return first,items,ops,archive['seal']
def process(root,items,ops,receipt=None):
 identities={}
 for op in ops:
  p=op['path']
  with destination(root,p) as (fd,name):
   st=os.stat(name,dir_fd=fd,follow_symlinks=False)
   identities[p]=(st.st_dev,st.st_ino,st.st_ctime_ns)
   check(fd,name,op,identities[p])
 def log(record):
  if receipt:receipt.write(row(record));receipt.flush();os.fsync(receipt.fileno())
 for op in ops:
  p=op['path'];log(dict(id=op['id'],state='intent',before=op['before']))
  write_one(root,op,identities[p],items[p]['modified'])
  verify_after(root,op);log(dict(id=op['id'],state='verified',after=op['after']))
 for op in ops:verify_after(root,op)
def main():
 parser=argparse.ArgumentParser(description=__doc__)
 mode=parser.add_mutually_exclusive_group()
 mode.add_argument('--preview',action='store_true');mode.add_argument('--apply')
 parser.add_argument('--approval');args=parser.parse_args()
 if not args.preview and not args.apply:print('No action');return
 demand(ROOT==Path.cwd() and D.resolve()==ROOT/D,'checkout')
 first,items,ops,seal=prepare()
 packet=''.join(map(row,ops)).encode();digest=sha(packet)
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py')}
 manifest=D/'operations-supplement.jsonl';proof=D/'operations-supplement-proof.json'
 if args.preview:
  syntax=stage(items,ops)
  with tempfile.TemporaryDirectory(prefix='andnd-secondary-') as tmp:
   root=Path(tmp);(root/'game').mkdir()
   for op in ops:
    p=root/op['path'];p.write_bytes(items[op['path']]['original']);p.chmod(op['mode'])
   process(root,items,ops)
  manifest.write_bytes(packet)
  save(proof,dict(first=FIRST,manifest=digest,runner=runner,seal=seal,verified=len(ops),ranges=95,syntax=syntax,applied=False))
  print(digest,checksum(proof),syntax);return
 pin(args.apply);pin(args.approval)
 demand(args.apply==digest and get(manifest)==packet,'manifest drift')
 review=get(D/'coordinator-supplement.json');demand(sha(review)==args.approval,'approval drift')
 approval=json.loads(review);evidence=jsonfile(proof)
 demand(approval['proof']==checksum(proof) and evidence['manifest']==digest and evidence['runner']==runner and evidence['seal']==seal,'preview drift')
 demand(validate_request(approval,digest,ops)==ops,'full supplement only')
 journal=get(D/('application-'+FIRST+'.jsonl'))
 demand(sha(journal)==approval['priorJournal'] and journal==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after'])) for o in first).encode(),'prior incomplete')
 for o in first:allowed(o);verify_after(ROOT,o)
 with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
  fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB);process(ROOT,items,ops,receipt)
 print('Verified supplement',len(ops))
if __name__=='__main__':main()
