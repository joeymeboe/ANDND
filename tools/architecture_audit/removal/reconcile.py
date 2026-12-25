"""Reconcile every ordered journal and the last approved state per path. No source writes."""
from supplemental import *
def reconcile(batches):
 state={};seen={};changes=[];proofs=[]
 for name,digest in batches:
  manifest='operations'+name+'.jsonl'
  ops=pinned(manifest,digest);journal='application-'+digest+'.jsonl'
  data=get(D/journal);review=get(D/('coordinator'+(name or '-approval')+'.json'))
  approval=json.loads(review)
  demand(validate_request(approval,digest,ops)==ops and approval['proof']==checksum(D/('operations'+name+'-proof.json')),'review')
  if proofs:demand(approval['priorJournal']==proofs[-1]['journalSha'],'wrong prior')
  demand(data==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after'])) for o in ops).encode(),'journal mismatch')
  proofs.append(dict(manifest=manifest,sha256=digest,journal=journal,journalSha=sha(data),approval=sha(review),operations=len(ops)))
  for i,o in enumerate(ops):
   allowed(o);p=o['path']
   if p in state:demand(state[p]['after']==o['before'] and state[p]['id']==o['id'],'wrong chain')
   demand(seen.setdefault(o['id'],p)==p,'collision')
   state[p]=o
   if o['phase']!='guidance':changes.append(dict(manifest=manifest,index=i,line=2*i+2,id=o['id'],after=o['after'],phase=o['phase']))
 for o in state.values():verify_after(ROOT,o)
 counts=collections.Counter(o['phase'] for o in state.values())
 result=dict(batches=proofs,distinct=counts,whole=sum(o['after']==None for o in state.values()),verified=changes,independentAcceptance=False)
 save(base/('4.3/removed-through'+batches[-1][0]+'.json'),result)
 print(proofs[-1],counts,result['whole'])
if __name__=='__main__':
 batches=[('',FIRST),('-supplement','d7300337d6a474503ae0604e9437ebeced54425d570b7de1ee94df9527b8ad49')]
 if sys.argv[1:]==['--legacy']:batches.append(('-legacy','a5d674b1571e6cabcbdd33a23346a69e65a8dc70a920b9a346daee4632ca4d92'))
 reconcile(batches)
