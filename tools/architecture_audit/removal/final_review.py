"""Verify late decisions, retaining separately attested post-erasure edits."""
import cumulative as audit
from recover_one import *
from guard54 import inspect
from inactive import original_chain
def review(bell=False):
 inspect()
 prior=base/'4/removal-proof.json'
 demand(checksum(prior)=='82e3d3c85ea707fb307a3c13cb2cb3861fc164a495c61112139117f2834fe0b7','prior record')
 for name,h in jsonfile(prior)['verified'].items():demand(checksum(base/name)==h,'prior drift')
 gate={'android/build.sh':'483d24dece14e77d6dcfec56c0218f349d5a8d3a2b5f456e44d3ad8a2927196a','android/publish.py':'099648fc13237609918a3a6fb7a1715d88f437c3d41b6927a47e4e48a52d52ea','android/release.sh':'f0d0f7176b22cebe8f966e9e53eab21ddb5405087ed75a7ba18f248c8cb36054','campaign/offline/release/unit.cjs':'d532dca862d9884b0462a1199d6ba05702dcacb56136b59e9cb84bba9ab144ba','campaign/mapmaking/v2/release/manage.cjs':'68b628be793763b0059957701a271c7dca0cec4b7631a41277d09f8b40251221'}
 paused={m['path']:m['sha256'] for m in jsonfile(base/'5.4/inventory/pause.json')['items']}
 old,_,_,_=original_chain(gate)
 changes={}
 def verify(root,o):
  p=o['path']
  if p not in gate and p not in paused:return verify_after(root,o)
  demand(o['after'] and o['phase']!='copies','unexpected restoration')
  if p in gate:demand(sha(old[p])==o['after'] and b'gate.cjs' in get(root/p),'gate change')
  new=(gate|paused)[p];verify_after(root,{**o,'after':new})
  changes[p]=dict(previous=o['after'],current=new,scope='5.2' if p in gate else 'paused')
 audit.verify_after=verify
 try:state,hist,proofs,counts=audit.collect(BATCHES+['local','inactive','defaults','final54']+(['bell54'] if bell else []))
 finally:audit.verify_after=verify_after
 demand(len(changes)==13 and set(gate)<=set(changes),'unexpected drift')
 expected=jsonfile(base/'4.3/cumulative.json')['batches']+[jsonfile(base/('4.3/'+k+'-delta.json'))['current'] for k in ('inactive','defaults')]
 demand(proofs[12]['approval']=='a78c67312d39cf116efd2e403eee96d9628551d7eb8d4a1d4a59558d2e5b6b85','prior decision')
 if bell:
  last=base/'4.3/final54-delta.json'
  demand(checksum(last)=='10200a310c651e76019ff5e2a6d5559b2d7a5de27db1c8b2b309d148b75c1535','prior review')
  expected.append(jsonfile(last)['current'])
  demand(proofs[-1]['approval']=='c4c28044b10eff55cc1490090decc6ac19bddba58a239cb2f47d613fc7170746','latest approval')
 demand(expected==proofs[:-1],'prior approvals')
 lookup=originals();add_inactive(lookup);add_final(lookup)
 if bell:add_bell(lookup)
 demand({o['id']for o in state.values()}==set(lookup),'lookup identities')
 verified=base/'4.3/recovery-final54.json'
 demand(checksum(verified)=='8843727c8eeef13921e97daf27e36bc79284de6c59de760bfb1e653b4fbec867','seal test')
 if bell:
  verified=base/'4.3/recovery-bell54.json'
  demand(checksum(verified)=='26553707dc28575ffd0d4850ef7460b8399c7c7fb1967092b23507acec11e86a','Bell recovery')
 late={}
 for h in hist[-proofs[-1]['count']:]:
  p=h['path'];o=state[p];item=lookup[o['id']]
  demand(p not in changes and item[1]['before']==o['backup']['sha256'],'unverified delta')
  recover(item)
  late[p]=dict(id=o['id'],before=o['before'],after=o['after'],original=item[1]['before'],locator=item[0])
 result=dict(previous=checksum(prior),current=proofs[-1],priorVerified=len(expected),scope=checksum(D/'final54-scope.json'),guard=checksum(D/'final54-hold.json'),recovery=checksum(verified),changes=late,approvedFollowup=changes,actions=len(hist),distinct=len(state),absent=sum(o['after'] is None for o in state.values()),counts=counts)
 out=base/'4.3/final54-delta.json'
 if bell:
  result.update(previous=checksum(last),scope=checksum(D/'projected-bell54.jsonl'))
  out=base/'4.3/bell54-delta.json'
 demand(not out.exists() or jsonfile(out)==result,'earlier proof')
 if not out.exists():save(out,result)
 print(checksum(out),result['actions'],result['distinct'],result['absent'])
if __name__=='__main__':review(True)
