"""Read-only reconciliation of approved V4 operations, generating audit receipts."""
from supplemental import *
def verify():
 ops=pinned('operations.jsonl',FIRST)
 name='application-'+FIRST+'.jsonl';data=get(D/name)
 demand(len(ops)==3311 and len(set(o['id']for o in ops))==3311,'census')
 demand(data==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after'])) for o in ops).encode(),'journal mismatch')
 review=get(D/'coordinator-approval.json')
 demand(sha(review)=='fe763e7e36bb0b79dd6f8db8bd0cc3ca7f65ebaf55bd49c2e8dae36893d18316' and validate_request(json.loads(review),FIRST,ops)==ops,'review')
 for o in ops:
  allowed(o);verify_after(ROOT,o)
 demand([steps.index(o['phase'])for o in ops]==sorted(steps.index(o['phase'])for o in ops),'order')
 packet=get(D/'operations.jsonl');dest=D/'removal.jsonl'
 if not dest.exists():
  with dest.open('xb') as f:f.write(packet)
 demand(get(dest)==packet,'canonical manifest drift')
 for task,file,phases in [('4.2','retired.json',['guidance']),('4.3','removed.json',['gameplay','copies'])]:
  path=base/task;path.mkdir(exist_ok=True,mode=0o700)
  selected=[(i,o) for i,o in enumerate(ops) if o['phase'] in phases]
  result=dict(manifest=FIRST,approval=sha(review),journal=name,journalSha=sha(data),counts=collections.Counter(o['phase'] for i,o in selected),whole=sum(o['after']==None for i,o in selected),firstPassOnly=True,independentAcceptance=False,verified=[dict(index=i,id=o['id'],after=o['after'],line=2*i+2) for i,o in selected])
  save(path/file,result)
  print(task,result['counts'],result['whole'])
 print(name,sha(data))
if __name__=='__main__':verify()
