"""Independent exact-copy review for projected game aliases. No mutation without an additional approval."""
from supplemental import *
def review():
 first,items,ops,seal=prepare()
 known={o['id'] for o in first+ops}
 ledger=base/'4.5/legacy-aliases.json'
 digest='5fc668f1842f86153d9ff907d92fa3bce95ed5f6f164cae79fb971bc39762b9b'
 raw=get(ledger);demand(sha(raw)==digest,'copy review drift')
 meta=catalog();aliases=[]
 for i,r in enumerate(json.loads(raw)):
  m=meta[r['id']];p=m['path'];src=r['source']
  demand(p==r['path'] and eligible_copy(p) and p.split('/',3)[-1]==src and src in ('game/encounter.js','game/wolf-rules.js'),'copy source')
  demand(m['id'] not in known and r['match']=='exact' and r['parent'] is None,'conflict')
  known.add(m['id'])
  record=items[src]['record'];content=inventory.content(m,audit_policy)
  demand(content==items[src]['original'] and sha(content)==r['sha256']==record['base'],'copy mismatch')
  o=dict(root='checkout',phase='copies',kind='whole',mode=stat.S_IMODE(m['mode']),before=r['sha256'],after=None,source=src,index=i,sourceHash=digest,backup=record['backup'],flags=['inactive-copy-only'],**{k:m[k]for k in ('id','dev','ino','path')})
  demand(o['mode']==0o600,'deployment mode');o['restoreMode']=o['mode'];allowed(o);aliases.append(o)
 demand(len(aliases)==200,'scope')
 return aliases,seal,meta
def main():
 parser=argparse.ArgumentParser(description=__doc__)
 mode=parser.add_mutually_exclusive_group()
 mode.add_argument('--preview',action='store_true');mode.add_argument('--apply')
 parser.add_argument('--approval');args=parser.parse_args()
 if not args.preview and not args.apply:print('No action');return
 demand(ROOT==Path.cwd() and D.resolve()==ROOT/D,'checkout')
 ops,seal,meta=review()
 packet=''.join(map(row,ops)).encode();digest=sha(packet)
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py','legacy.py')}
 manifest=D/'operations-legacy.jsonl';proof=D/'operations-legacy-proof.json'
 if args.preview:
  with tempfile.TemporaryDirectory(prefix='andnd-legacy-') as tmp:run(Path(tmp),{},ops,meta,None,True)
  manifest.write_bytes(packet)
  save(proof,dict(manifest=digest,runner=runner,seal=seal,verified=len(ops),applied=False))
  print(digest,checksum(proof));return
 pin(args.apply);pin(args.approval)
 demand(args.apply==digest and get(manifest)==packet,'manifest drift')
 reviewbytes=get(D/'coordinator-legacy.json');demand(sha(reviewbytes)==args.approval,'approval drift')
 approval=json.loads(reviewbytes);evidence=jsonfile(proof)
 demand(approval['proof']==checksum(proof) and evidence['manifest']==digest and evidence['runner']==runner and evidence['seal']==seal,'preview drift')
 demand(validate_request(approval,digest,ops)==ops,'full copy batch only')
 prior='d7300337d6a474503ae0604e9437ebeced54425d570b7de1ee94df9527b8ad49'
 prev=pinned('operations-supplement.jsonl',prior)
 journal=get(D/('application-'+prior+'.jsonl'))
 demand(sha(journal)==approval['priorJournal'] and journal==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after'])) for o in prev).encode(),'supplement incomplete')
 for o in prev:allowed(o);verify_after(ROOT,o)
 with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
  fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB);run(ROOT,{},ops,meta,receipt,False)
 print('Verified copies',len(ops))
if __name__=='__main__':main()
