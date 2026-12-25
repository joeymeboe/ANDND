"""Reconcile historical generator inputs with reviewed archive members. No activation or extraction."""
from extension import *
def targets():
 ledger=base/'4.5/aged-review.jsonl'
 demand(checksum(ledger)=='8db582808d240f24ffa2664908bb473d3741edb1fb014df877f6a22ed120b672','ledger')
 demand(checksum(D/'staged.json')=='385d86beab1ab82e6a47302a6ef8d3b93150781a02ce181bedb17f7ca28bd100','stages')
 seen=set()
 for r in jsonfile(D/'staged.json'):
  if not r['proof']:continue
  seen.add(r['path']);yield r,'staged'
 for r in read(ledger):
  p=r['path']
  if p in seen:continue
  if p.startswith('private/zerotier44/') and p.endswith('/ANDND-Play.html') and eligible_copy(p):yield r,'linked'
  elif p in ('private/android/next/android/build.sh','private/android/next/android/release.sh','private/android/next/android/push.py'):yield r,'launcher'
  elif p in ('ANDND-0.2-source.zip','ANDND-0.3-source.zip','Briarwick-0.1-source.zip'):yield r,'generator'
  elif p=='ANDND-Spells.html':yield r,'standalone'
  elif p in ('draft/from-tmp/briar-travel-check/demo.html','draft/pre-rename-test.html','draft/rebuild/Briarwick-Play.html','draft/rebuild02/ANDND-Play.html','private/android/next/ANDND-0.3.apk','private/android/next/ANDND-0.4.apk','private/android/pre-rename-test.apk'):yield r,'bell'
def evidence(raw,r,reason,refs):
 proof=[];member=None;b=raw;p=r['path']
 if p.endswith(('.apk','.zip')):
  with zipfile.ZipFile(io.BytesIO(raw)) as z:
   if reason=='generator':
    demand({'game/main.js','game/build.cjs','android/build.sh'}<=set(z.namelist()),'generator')
    member='game/main.js'
   else:
    [member]=[n for n in z.namelist() if n.endswith('.html')]
   demand(z.getinfo(member).file_size<30000000,'member')
   b=z.read(member)
 if reason=='staged':
  demand(member==r['member'] and sha(b)==r['body'],'stage drift')
  for f in r['proof']:
   i=f['offset'];demand(sha(b[i:i+f['size']])==f['sha256'],'embedded drift')
  proof=r['proof']
 elif reason=='launcher':
  link=refs['draft/rebuild02/android/'+Path(p).name]
  demand(sha(raw)==link['sha256'],'launcher variant');proof=[link]
 else:
  if reason=='standalone':tokens=[b'function cast(state,id,level)',b'state.slots[level-1]--',b'localStorage.setItem(key,JSON.stringify(state))',b'cast(state,selection.id,slot)',b'const book=openSpells(']
  elif reason=='linked':tokens=[b'await link.play({...command,play:id',b'if(!link.linked()){creator.review();return}',b'if(!link.linked()){connect(()=>resume(id',b"op:'choose'",b'Campaign paused']
  else:tokens=[b'function beginBattle(',b'function endBattle(',b'function walkFrame(',b'function commit(',b'function stickStart(']
  proof=[dict(offset=b.index(t),match=t.decode(),sha256=sha(t)) for t in tokens]
 return dict(member=member,sha256=sha(b),finding=reason,proof=proof)
def build(preview):
 entries,ops,seal=baseline('projected-restore.jsonl','28f4395bd59ff97dd6e50aac4de0071e966ac89ad721067eb882e9fca77b9ca4')
 demand(len(ops)==5 and all(o['path'].startswith('tests/')for o in ops),'tests')
 for o in ops:o['flags']=['retired test selector']
 meta=catalog();refs={r['path']:r for r in jsonfile(base/'1.5/recovery.json')['items']}
 folder=base/'recovery-residual';path=folder/'sealed.bin'
 if preview and not folder.exists():folder.mkdir(mode=0o700)
 fresh=preview and not path.exists()
 offsets={};counts=collections.Counter()
 with path.open('xb' if fresh else 'rb') as file:
  for r,label in targets():
   m=meta[r['id']];p=m['path']
   demand(r['path']==p and p not in entries,'path')
   o=dict(root='checkout',path=p,id=m['id'],dev=m['dev'],ino=m['ino'],phase='copies' if label=='linked' else 'archive',mode=stat.S_IMODE(m['mode']),kind='whole',before=r.get('before',r.get('sha256')),after=None,flags=[label])
   verify_scope(o);raw=inventory.content(m,audit_policy);h=sha(raw);demand(h==o['before'],'product drift')
   o['evidence']=evidence(raw,r,label,refs);counts[label]+=1
   if h not in offsets:
    z=zlib.compress(raw,1);offsets[h]=[file.tell(),len(z)]
    if fresh:file.write(z)
    else:demand(zlib.decompress(file.read(len(z)))==raw,'seal')
   o['backup']=offsets[h];entries[p]=dict(metadata=m);ops.append(o)
  if fresh:file.flush();os.fsync(file.fileno());os.fchmod(file.fileno(),0o400)
 if fresh:folder.chmod(0o500)
 demand(counts=={'staged':336,'linked':28,'launcher':3,'generator':3,'standalone':1,'bell':7},'count')
 demand(path.resolve()==path.absolute() and path.lstat().st_nlink==1 and stat.S_IMODE(path.stat().st_mode)==0o400,'seal permissions')
 import hashlib
 with path.open('rb') as file:
  digest=hashlib.sha256()
  for h,(offset,n) in offsets.items():
   demand(file.tell()==offset,'offset');z=file.read(n);digest.update(z);demand(sha(zlib.decompress(z))==h,'sealed recovery')
  demand(not file.read(1),'trailer')
 return entries,ops,[seal,digest.hexdigest()]
if __name__=='__main__':launch('residual',build)
