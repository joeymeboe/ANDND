"""Independent third gameplay pass. Include only exact inactive character-ui copies."""
from supplemental import *
CONTROL='b44413230807607574bcc88d18b9b6ba0f1dda3b275b97e000d86e438a72293c'
PRIOR='a5d674b1571e6cabcbdd33a23346a69e65a8dc70a920b9a346daee4632ca4d92'
def assemble_controls():
 first,items,ops,seal=prepare()
 prior={o['path']:o for o in first+ops}
 rows=pinned('projected-controllers.jsonl',CONTROL)
 archive=jsonfile(base/'1.5/recovery.json')
 refs={o['path']:o for o in archive['items']}
 blob=get(base/'recovery/baseline.bin');demand(sha(blob)==seal,'seal')
 v4=pinned('gameplay-v4.jsonl','fc1274918f81647ea8e125636c830d4922c50cb266626a63854d196aa816be45')
 plan=[];entries={}
 for i,r in enumerate(rows):
  p=r['path'];safe(p);b=refs[p]
  demand(p not in entries and r['approved'] is False and r['backup']==b and r['base']==b['sha256'] and r['kind']=='partial','scope')
  raw=zlib.decompress(blob[b['offset']:b['offset']+b['length']]);demand(sha(raw)==b['sha256'],'seal')
  if p in items:raw=items[p]['modified']
  elif p in prior:raw=apply(v4[prior[p]['index']],raw)
  else:demand(p=='game/character-ui.js','unreviewed')
  demand(raw==get(ROOT/p) and all(s.get('operation','delete')=='delete' for s in r['ranges']),'drift')
  entries[p]=dict(original=raw,modified=apply(r,raw),record=r)
  op=dict(root='checkout',phase='gameplay',kind='partial',mode=b['mode'],id=b['id'],path=p,backup=b,sourceHash=CONTROL,index=i,before=r['before'],after=r['after'],ranges=r['ranges'],flags=['projection-and-controller-review'])
  allowed(op);plan.append(op)
 demand(len(plan)==11 and sum(len(o['ranges']) for o in plan)==68,'census')
 name='game/character-ui.js';src=entries[name];modes=collections.Counter()
 for m in sorted(catalog().values(),key=lambda x:x['path']):
  p=m['path']
  if not p.endswith('/'+name) or not eligible_copy(p):continue
  demand(p.split('/',3)[-1]==name and p not in prior and p not in entries,'inactive target')
  raw=inventory.content(m,audit_policy)
  demand(raw==src['original'],'variant');mode=stat.S_IMODE(m['mode']);modes[mode]+=1
  op=dict(root='checkout',phase='copies',kind='whole',mode=mode,restoreMode=mode,id=m['id'],dev=m['dev'],ino=m['ino'],path=p,backup=refs[name],sourceHash=CONTROL,before=sha(raw),after=None,flags=['inactive-only'])
  allowed(op);plan.append(op);entries[p]=dict(original=raw,modified=b'')
 demand(modes=={0o600:100},'alias count')
 return entries,plan,seal
def main():
 parser=argparse.ArgumentParser(description=__doc__);mode=parser.add_mutually_exclusive_group()
 mode.add_argument('--preview',action='store_true');mode.add_argument('--apply')
 parser.add_argument('--approval');args=parser.parse_args()
 if not args.preview and not args.apply:print('No action');return
 demand(ROOT==Path.cwd() and D.resolve()==ROOT/D,'checkout')
 entries,ops,seal=assemble_controls()
 packet=''.join(map(row,ops)).encode();digest=sha(packet)
 runner={name:checksum(Path(__file__).with_name(name)) for name in ('execute.py','rehearse.py','supplemental.py','controllers.py')}
 manifest=D/'operations-controllers.jsonl';proof=D/'operations-controllers-proof.json'
 if args.preview:
  syntax=stage(entries,ops[:11])
  with tempfile.TemporaryDirectory(prefix='andnd-controls-') as tmp:
   for o in ops:
    p=Path(tmp)/o['path'];p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(entries[o['path']]['original']);p.chmod(o['mode'])
   process(Path(tmp),entries,ops)
  manifest.write_bytes(packet)
  save(proof,dict(manifest=digest,runner=runner,seal=seal,verified=len(ops),syntax=syntax,applied=False,preserve=['House source bookmark supplies portrait ownership','Retain witnessed records and non-overlapping House to Village revisions','Bell Lane draft validation before creation','Keep shared actors, orbit, HUD, 3D and source geometry intact']))
  print(digest,checksum(proof));return
 pin(args.apply);pin(args.approval)
 demand(args.apply==digest and get(manifest)==packet,'manifest drift')
 review=get(D/'coordinator-controllers.json');demand(sha(review)==args.approval,'approval drift')
 approval=json.loads(review);evidence=jsonfile(proof)
 demand(approval['proof']==checksum(proof) and evidence['manifest']==digest and evidence['runner']==runner and evidence['seal']==seal,'preview drift')
 demand(validate_request(approval,digest,ops)==ops,'full controller batch only')
 prev=pinned('operations-legacy.jsonl',PRIOR)
 journal=get(D/('application-'+PRIOR+'.jsonl'))
 demand(sha(journal)==approval['priorJournal'] and journal==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after'])) for o in prev).encode(),'legacy incomplete')
 for o in prev:allowed(o);verify_after(ROOT,o)
 with (D/('application-'+digest+'.jsonl')).open('x') as receipt:
  fcntl.flock(receipt,fcntl.LOCK_EX|fcntl.LOCK_NB);process(ROOT,entries,ops,receipt)
 print('Verified controllers',len(ops))
if __name__=='__main__':main()
