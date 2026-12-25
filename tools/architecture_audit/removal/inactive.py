"""Eleventh controlled pass, reconstructing every input from the sealed baseline and accepted ten-batch history."""
from extension import *
FROZEN='8298f47b60ea999255f4ab2438dfb83cb7ce1dbfaa723f7e0685986137517a5e'
TEN='2787cfbabffc949ae5ad428d8f810bd73198d7233259102fb910c590f5ee807e'
UI='39c93541118de17d3037aced2b9124d5dfa0338216fffa0b12c00265420badd8'
UIFILES={'game/object-session.js','game/creator-ui.js','game/session-ui.js'}
def normalize(r):
 spans=[]
 for s in r['ranges']:
  if s.get('operation')=='replace' and s.get('replacement')=='':s={**s,'operation':'delete'}
  spans.append(s)
 return {**r,'ranges':spans}
def original_chain(selected):
 snap=base/'4/frozen-ten/4.3/cumulative.json'
 demand(checksum(snap)==FROZEN and checksum(base/'4/ten-batch-proof.json')==TEN,'prior evidence')
 archive=jsonfile(base/'1.5/recovery.json')
 refs={o['path']:o for o in archive['items']}
 blob=get(base/'recovery/baseline.bin');demand(archive['verified'] and sha(blob)==archive['seal'],'recovery')
 state={};parents=collections.defaultdict(list)
 for p in selected:
  b=refs[p];raw=zlib.decompress(blob[b['offset']:b['offset']+b['length']])
  demand(sha(raw)==b['sha256'],'original drift')
  state[p]=raw
 for group in jsonfile(snap)['batches']:
  ops=pinned(group['manifest'],group['sha256'])
  demand(checksum(D/group['journal'])==group['journalSha'],'receipt drift')
  for i,o in enumerate(ops):
   p=o['path']
   if p not in selected:continue
   if group['manifest']=='operations.jsonl':
    source=pinned(o['source']+'.jsonl',o['sourceHash'])[o['index']]
    demand(source['path']==p and source['after']==o['after'],'source')
   else:source=o
   state[p]=apply(source,state[p])
   parents[p].append([group['manifest'],i])
 return state,parents,refs,archive['seal']
def project(ledgers):
 selected={}
 for name,pinval,paths in ledgers:
  rows=pinned(name,pinval)
  demand(set(r['path']for r in rows)==paths,'scope')
  for i,r in enumerate(rows):
   p=r['path'];safe(p)
   demand(p not in selected and r.get('approval',r.get('approved')) is False,'collision')
   selected[p]=(name,pinval,i,normalize(r))
 state,prior,refs,seal=original_chain(selected)
 entries={};ops=[]
 for p,(name,digest,i,r) in selected.items():
  raw=state[p];b=refs[p];st=Path(p).lstat()
  demand(get(ROOT/p)==raw and b['mode']==stat.S_IMODE(st.st_mode) and r.get('id',b['id'])==b['id'],'changed identity')
  after=apply(r,raw)
  if p in UIFILES:
   demand(all(s.get('operation')=='delete' for s in r['ranges']),'UI additions')
   if p.endswith('creator-ui.js'):
    demand(b"expedition?ui.expeditionKey+'.draft.1'" in after and b'const linked=!!DMConnect.playable?.();' in after,'draft or prior gate')
   if p.endswith('session-ui.js'):demand(b'CampaignShelf66' not in after and b'const playable=id=>!!link.playable?.(id);' in after,'shelf or prior gate')
   if p.endswith('object-session.js'):demand(b'capabilities.' not in after and b'v.unavailable?.length' in after,'HUD')
  entries[p]=dict(record=r,original=raw,modified=after)
  o=dict(root='checkout',path=p,id=b['id'],dev=st.st_dev,ino=st.st_ino,mode=b['mode'],before=sha(raw),after=sha(after),kind=r['kind'],phase='gameplay',source=name,sourceHash=digest,index=i,backup=b,prior=prior[p],ranges=r['ranges'],flags=['retired override'],preserve=r.get('preserve'),risk=r.get('risk'))
  verify_scope(o);ops.append(o)
 return entries,ops,[seal,FROZEN,TEN]
VIS='8e4248029676c86b9d3e5a3802439e185f52999449d64ccc6a74f94e84c81590'
def build(preview):
 entries,ops,seals=project([('projected-inactive.jsonl',UI,UIFILES),('projected-visibility.jsonl',VIS,{'game/pack-adventure66.js','game/gameplay67-engine.js'})])
 demand(len(ops)==5 and sum(len(o['ranges'])for o in ops)==20,'scope')
 data=entries['game/pack-adventure66.js']['modified']
 for token in (b'function capacity(',b'layouts.set(',b'const rules=p.version===2?',b'expected(s)!==x.expected',b'LAYOUT_MISMATCH',b'Duplicate operation in pack save',b'House party replay diverged'):
  demand(token in data,'validation change')
 held=entries['game/gameplay67-engine.js']['modified']
 demand(b"throw Error('Unsupported gameplay version')" in held and b"throw Error('Retired gameplay binding')" in held and b'function visible' not in held,'eligibility drift')
 return entries,ops,seals
if __name__=='__main__':launch('inactive',build)
