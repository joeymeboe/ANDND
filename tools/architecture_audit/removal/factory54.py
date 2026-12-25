"""Fifteen-decision, exact-source preview. No old or new executable is loaded."""
from packguard54 import *
import inactive,pack54
SOURCE='projected-factory54-v3.jsonl'
DIGEST='12018a582cfd96d669425ddcf01d88c615a92c56f1eb7823a025c3512cf4b249'
FACTS='ad969e49df90524359df2eaa32168be6bddba0c818447b54e700f08919d326c5'
DELTA='720a246f0bfcb3d9394fe259dec5c291316d85bca825a1de2392af0ae1ec0a77'
CAMP='consequences/bridge content-packs/host continuity63 dm-session40 player37-play production-market production-world-post runtime64/index runtime64/battle'
GAME='area-store area-ui dm-tactics-ui dm-tactics dm-world encounter trials-ui trials world'
FILES={'game/'+n+'.js' for n in GAME.split()}|{'campaign/'+n+'.cjs'for n in CAMP.split()}
def scope_guard():
 prior=confirmed(base/'4.3/pack54-delta.json',DELTA)
 s=inventory_guard(pack54.FILES)
 demand(confirmed(D/'pack54-hold.json',prior['held']['proof'])==s,'protected membership drift')
 excludes=set(s['inputs'])|pack54.FILES
 demand(FILES.isdisjoint(excludes),'protected overlap')
 found=collections.Counter()
 for row0 in read(inventory.entries):
  p=row0['path']
  if not p.startswith('private/zerotier44/release') or p.split('/',3)[-1] not in FILES:continue
  if p.split('/')[2] in ('release146a','release153a'):found['held']+=1
  else:
   demand(not os.path.lexists(p),'revived alias');found['retired']+=1
 demand(found=={'retired':1380,'held':8},'alias scope')
 s.update(excluded=sorted(FILES),aliases=dict(found))
 return s
def reviewed(selected):
 prior=confirmed(base/'4.3/pack54-delta.json',DELTA);g=prior['current']
 demand(previous()==prior['prior'],'prior scope')
 digest=g['sha256'];ops=pinned(g['manifest'],digest)
 a=confirmed(D/'coordinator-pack54.json',g['approval'])
 e=confirmed(D/'operations-pack54-proof.json',g['proof'])
 demand(checksum(D/g['journal'])==g['journalSha'] and e['manifest']==digest and a['proof']==g['proof'] and validate_request(a,digest,ops)==ops,'pack approval')
 demand(set(selected).isdisjoint(o['path'] for o in ops),'pack overlap')
 for o in ops:verify_after(ROOT,o)
 return pack54.reviewed(selected)
def build(preview):
 scope=scope_guard()
 origin=confirmed(folder/'adjacent-inspection.json','f763d2eefa05cf1178f5c4bb12952a76134694e5ebebb2e3a23308c3c04b5b2c')
 facts=confirmed(D/'factory54-facts-v3.json',FACTS)
 contracts={(x['path'],*x['lines']):x for x in facts['contracts']}
 demand(len(contracts)==25,'campaign requirements')
 inactive.original_chain=reviewed
 try:entries,ops,seals=project([(SOURCE,DIGEST,FILES)])
 finally:inactive.original_chain=original_chain
 demand(len(ops)==18 and sum(len(o['ranges']) for o in ops)==47,'scope')
 check_custody(ops)
 obligations=[]
 for op in ops:
  p=op['path'];b=entries[p]['original'];a=entries[p]['modified']
  demand(op['after'] and op['prior'] and op['before']==origin[p]['source'] and op['backup']['sha256']==origin[p]['original'],'before or original')
  op['flags']=['excluded broken historical factory only, original checks in custody']
  for span in op['ranges']:
   raw=b[span['start']:span['end']];key=(p,span['line'],span['endLine'])
   demand(raw==b''.join(b.splitlines(keepends=True)[key[1]-1:key[2]]),'interval')
   if p.startswith('campaign/'):
    c=contracts.pop(key);demand(c['sha256']==sha(raw) and all(x.encode() in raw for x in c['checks']),'contract')
   demand(not re.search(r'\b(?:writeFile|createWriteStream|globalThis|window\.|require\(|eval\(|fetch\(|commit\(|openSync|addEventListener|localStorage)',span.get('replacement','')),'new activation')
   obligations.append(dict(path=p,lines=list(key[1:]),sha256=sha(raw),prior=op['before']))
 demand(not contracts,'unreviewed contract')
 def keeps(path,*tokens):
  item=entries[path]
  for t in tokens:demand(t.encode() in item['modified'] and t.encode() in item['original'],'lost historical check '+path+' '+t)
 keeps('game/area-store.js','function inspect(','function fork(','function upgrade(','async function backup(','async function restore(','function open(')
 keeps('game/dm-world.js','hash(text)===head','canonical(v)===text','list(v.history,0,4096)')
 keeps('game/encounter.js','Missing starting state','s.history.map')
 keeps('game/trials.js','Neither trial save can be read')
 keeps('campaign/production-world-post.cjs','A.canonical(v)===text')
 keeps('campaign/production-market.cjs','hash(text)===head')
 keeps('campaign/dm-session40.cjs','tag(saved)===expected','history.length<=A.maxHistory','commands.length<=A.maxHistory')
 keeps('campaign/player37-play.cjs','digest(data)===receipt','owner.uid===process.getuid()','st.nlink===1','A.canonical(doc)===data')
 keeps('campaign/runtime64/index.cjs','snapshot.pack!==pack.revision','verify(copy(input))')
 for f,token in [('game/area-ui.js',b'window.areaDocument'),('campaign/player37-play.cjs',b'writeFileSync'),('campaign/dm-session40.cjs',b'open:guarded(open)'),('campaign/runtime64/battle.cjs',b'module.exports')]:
  demand(token not in entries[f]['modified'],'remaining activation')
 scope['obligations']=obligations
 hold=D/'factory54-hold.json'
 if preview and not hold.exists():save(hold,scope)
 demand(jsonfile(hold)==scope,'scope drift')
 seals.extend(checksum(Path(__file__).with_name(f)) for f in ['pack54.py','packguard54.py','inactive.py','recover_one.py'])
 return entries,ops,seals+[checksum(hold),FACTS,DELTA]
if __name__=='__main__':launch('factory54',build)
