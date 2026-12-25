"""Final local startup and fallback audit with confirmed inactive transport and isolated QA copies."""
from extension import *
def verify_scope(o):
 if o['phase']=='qa':
  demand(re.fullmatch(r'private/death-house-playthrough/r1/1\.3/android/(?:fixture\.apk|build\.\w+/(?:assets/ANDND-Play\.html|(?:fixture|aligned|game)\.apk))',o['path']) and o['kind']=='whole' and o['after'] is None and o['id']==sha(os.fsencode('checkout:'+o['path'])) and o['mode'] in (0o600,0o644),'QA target')
 else:allowed(o)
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
    demand(o['kind']=='whole' and o['phase'] in ('qa','copies'),'scope')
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
def build(preview):
 entries,ops,seal=baseline('projected-local-v2.jsonl','0af3416fd69d66d79087cdf718b1ea8ccb97e3055179725b4f4a16ffe1483aa6')
 travel,edits,other=baseline('projected-travel.jsonl','df8b68986082c4f1fbed346da0627fcb8a98851a9d21153c6a7237a31416ec1d')
 demand(seal==other and len(ops)==5 and len(edits)==1,'scope')
 entries.update(travel);ops.extend(edits)
 for p,need in [('game/house-offline.js',[b"command.op!=='resume'||!legacy.has(play)",b'await prepare(',b'legacy.add(play)',b'if(conflict(play))']),('game/dm-link-ui.js',[b"'resume','rules-capability'"]),('game/zero-link44.js',[b'local.route(',b'!!local.local(id)'])]:
  demand(all(t in entries[p]['modified']for t in need),'recovery lost')
 first=pinned('operations.jsonl',FIRST)
 b=next(o['backup']for o in first if o['path']=='game/content-packs/play.js')
 blob=get(base/'recovery/baseline.bin')
 field=zlib.decompress(blob[b['offset']:b['offset']+b['length']])
 demand(sha(field)==b['sha256'] and len(field)==8133,'source')
 packed=bytearray();refs={};meta=catalog();counts=collections.Counter()
 for file,pinval in [('travel-aliases.json','4cb7b8d5918f7e5573961474823a4b95556323fb3ce581f9fa61f52b9dd8339f'),('local-aliases.json','e53d7672844edd933c88bc5710f884f74a1734e1433755d78584062fc64cd0dd'),('active-exceptions.jsonl','75e15579a2c437b2a1012aa1dce54a8aeb7f4da09d35bf133c103e860c4d203b')]:
  path=base/'4.5'/file;demand(checksum(path)==pinval,'review')
  qa=file.endswith('.jsonl')
  for r in (read(path) if qa else jsonfile(path)):
   m=meta[r['id']];p=m['path'];demand(p==r['path'] and p not in entries,'overlap')
   o=dict(root='checkout',id=m['id'],path=p,dev=m['dev'],ino=m['ino'],mode=stat.S_IMODE(m['mode']),phase='qa' if qa else 'copies',kind='whole',before=r['sha256'],after=None,sourceHash=pinval,flags=[r.get('role','historical executable')])
   verify_scope(o)
   raw=inventory.content(m,audit_policy);h=sha(raw);demand(h==o['before'],'alias drift')
   if qa:
    html=raw
    if p.endswith('.apk'):
     with zipfile.ZipFile(io.BytesIO(raw))as z:
      name='assets/ANDND-Play.html';demand(z.getinfo(name).file_size<30000000,'size')
      html=z.read(name)
    demand(sha(html)==r['proof'][0]['h'],'member mismatch')
    o['proof']=dict(offset=html.index(field),sha256=sha(field),length=len(field));counts['qa']+=1
   else:
    src=r['source'];demand(p.split('/',3)[-1]==src,'path');counts[src]+=1
    if src=='game/travel.js':
     demand(raw==entries[src]['original'],'variant');o['proof']=dict(source=src,match='exact')
    else:
     lines=raw.decode().splitlines()
     for s in r['proof']:
      line=lines[s['line']-1]
      demand(s['term'] in line and sha(line.encode())==s['sha256'],'proof mismatch')
     o['proof']=r['proof']
     tokens={'game/creator-ui.js':[b'DMConnect.linked()'],'game/session-ui.js':[b"op:'new'",b'if(!link.linked()){creator.review();return}'],'game/zero-link44.js':[b'async function play(request,signal,longWait)',b'await exchange('],'game/dm-link-ui.js':[b"kind:'campaign'",b'if(!linked()||dialog||job)fail();']}[src]
     demand(all(t in raw for t in tokens),'opaque transport')
   if h not in refs:
    z=zlib.compress(raw,1);demand(zlib.decompress(z)==raw,'recovery');refs[h]=[len(packed),len(z)];packed.extend(z)
   o['backup']=refs[h];ops.append(o);entries[p]=dict(metadata=m)
 demand(counts=={'qa':97,'game/travel.js':100,'game/dm-link-ui.js':100,'game/creator-ui.js':100,'game/session-ui.js':28,'game/zero-link44.js':28},'coverage')
 return entries,ops,[seal,persist('local',packed,preview)]
if __name__=='__main__':launch('local',build)
