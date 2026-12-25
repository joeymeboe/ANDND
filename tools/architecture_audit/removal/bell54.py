"""Verified late follower from 13 earlier decisions. Explicit exact inactive copies only."""
import inactive
from inactive import *
from guard54 import inspect
PRIOR='bea7d7bb6163139913337c2dd8a87cbc93d233b6516099a922047746471fd30f'
def chain(selected):
 state,prior,refs,seal=original_chain(selected)
 for label in ('inactive','defaults','final54'):
  record=jsonfile(base/('4.3/'+label+'-delta.json'))['current']
  demand(checksum(D/record['journal'])==record['journalSha'],'journal drift')
  if label=='final54':demand(record['sha256']==PRIOR,'manifest drift')
  for i,o in enumerate(pinned(record['manifest'],record['sha256'])):
   p=o['path']
   if p in selected:
    state[p]=apply(o,state[p]);prior[p].append([record['manifest'],i])
 return state,prior,refs,seal
def build(preview):
 inspect()
 delta=base/'4.3/final54-delta.json'
 demand(checksum(delta)=='10200a310c651e76019ff5e2a6d5559b2d7a5de27db1c8b2b309d148b75c1535','prior delta')
 for p,h in jsonfile(base/'4/removal-proof.json')['verified'].items():demand(checksum(base/p)==h,'earlier decision')
 sources={'game/'+n+'.js' for n in 'bell-quest bell-ui explore explore-ui character-ui party main tactics-ui wolf-rules wolf-duel navigation combat interiors joystick'.split()}
 extra={'game/'+n+'.js' for n in 'navigation combat interiors joystick'.split()}
 name='projected-bell54.jsonl';pinval='e0cea92f1cb91e01c93f117b35078eeede75257084f8b591439526ffc0c11c13'
 inactive.original_chain=chain
 try:entries,ops,seals=project([(name,pinval,sources)])
 finally:inactive.original_chain=original_chain
 demand({o['path']for o in ops if not o['prior']}==extra and all(o['after']for o in ops),'scope')
 demand(sources.isdisjoint(r['path']for r in jsonfile(base/'5.4/inventory/pause.json')['items']),'paused')
 for f in ('41','53'):demand(sources.isdisjoint(jsonfile(Path('campaign/offline/runtime/reader'+f+'.json'))),'reader')
 for f in ('inactive.py','guard54.py'):seals.append(checksum(Path(__file__).with_name(f)))
 seals.append(checksum(delta))
 demand(sum(len(o['ranges']) for o in ops)==48,'range count')
 for f,guards in {
  'explore':['Invalid pending path.','!reason(pending,i)','same(destination(s,i),i.cell)','checkToolRecord(s,w.toolCheck)','function upgrade(','function validate(','function path('],
  'wolf-duel':['function validate(','function restore(','R.attackRoll(b,','!R.ready(b,','R.shieldSlot(b,a)===p.slot','function snapshot('],
  'party':['function upgrade(','function validate(','function attach('],
  'interiors':['function geometry(','function pick('],
  'tactics-ui':['function cyclePanelFocus('],
  'joystick':['function input('],
  'navigation':['function encounter(']}.items():
  e=entries['game/'+f+'.js']
  for token in guards:demand(token.encode() in e['modified'] and token.encode() in e['original'],'lost guard '+token)
 records={o['path']:o for o in ops};counts=collections.Counter()
 for m in catalog().values():
  p=m['path']
  if not p.startswith('private/zerotier44/release') or not eligible_copy(p):continue
  src=p.split('/',3)[-1]
  if src not in extra:continue
  b=records[src]['backup'];raw=inventory.content(m,audit_policy)
  demand(raw==entries[src]['original'] and sha(raw)==b['sha256'],'changed alias')
  op=dict(root='checkout',phase='copies',kind='whole',mode=stat.S_IMODE(m['mode']),before=sha(raw),after=None,source=src,sourceHash=pinval,backup=b,flags=['inactive exact alias'],**{k:m[k]for k in ('id','path','dev','ino')})
  op['restoreMode']=op['mode'];verify_scope(op);entries[p]=dict(metadata=m,original=raw);ops.append(op);counts[src]+=1
 demand(counts=={p:100 for p in extra},'aliases')
 return entries,ops,seals
if __name__=='__main__':launch('bell54',build)
