"""Reconcile exact journal order, operation chain and metadata-only post-freeze differences."""
from extension import *
from scan import walk
BATCHES=['','supplement','legacy','controllers','products','packaging','owners','precedent','residual']
def collect(names):
 state={};history=[];proofs=[];counts=collections.Counter()
 for label in names:
  suffix='-'+label if label else ''
  file='operations'+suffix+'.jsonl'
  digest=checksum(D/file)
  ops=pinned(file,digest)
  proof=D/('operations'+suffix+'-proof.json')
  approval=D/('coordinator'+(suffix or '-approval')+'.json')
  a=jsonfile(approval);e=jsonfile(proof)
  demand(validate_request(a,digest,ops)==ops and a['proof']==checksum(proof) and e['verified']==len(ops) and e['manifest']==digest,'decision drift')
  journal=D/('application-'+digest+'.jsonl')
  demand(get(journal)==''.join(row(dict(id=o['id'],state='intent',before=o['before']))+row(dict(id=o['id'],state='verified',after=o['after']))for o in ops).encode(),'journal drift')
  proofs.append(dict(manifest=file,sha256=digest,proof=checksum(proof),approval=checksum(approval),journal=journal.name,journalSha=checksum(journal),count=len(ops)))
  for i,o in enumerate(ops):
   p=o['path']
   if p in state:demand(state[p]['id']==o['id'] and state[p]['after']==o['before'],'chain broken')
   state[p]=o
   phase=o['phase']
   if phase in ('products','archive','qa'):phase='copies'
   if phase=='draft':phase='gameplay'
   if label in ('precedent','residual') and o['after']:phase='guidance'
   counts[phase]+=1
   history.append(dict(id=o['id'],path=p,phase=phase,batch=file,index=i,journalLine=i*2+2,before=o['before'],after=o['after']))
 for o in state.values():verify_after(ROOT,o)
 return state,history,proofs,counts
def delta(state):
 frozen={m['path']:m for m in read(inventory.entries)if m['root']=='checkout'}
 current={m['path']:m for m in walk()}
 changes=[];tally=collections.Counter()
 for p in sorted(frozen.keys()|current.keys()):
  a=frozen.get(p);b=current.get(p)
  if a==b:continue
  kind='added' if a is None else 'absent' if b is None else 'changed'
  target=a or b
  category='reviewed' if p in state else 'audit' if p.startswith(('private/architecture-audit/','tools/architecture_audit/','evidence/production/architecture-audit/')) else 'directory' if target['kind']=='dir' else 'other'
  if category=='reviewed':
   demand(a and a['id']==state[p]['id'] and bool(b)==bool(state[p]['after']),'membership')
  tally[category+'-'+kind]+=1
  changes.append(dict(id=target['id'],change=kind,category=category,object=target['kind']))
 demand(sum(k['category']=='reviewed' for k in changes)==len(state),'census mismatch')
 return changes,tally
def main():
 names=BATCHES[:-1] if sys.argv[1:]==['--before-residual'] else BATCHES
 if sys.argv[1:]==['--local']:names=names+['local']
 state,history,proofs,counts=collect(names)
 changes,tally=delta(state)
 result=dict(batches=proofs,operations=len(history),counts=counts,paths=len(state),removed=sum(o['after'] is None for o in state.values()),delta=tally,independentAcceptance=False)
 for name,items in [('action-history',history),('post-freeze',changes)]:
  file=base/'4.3'/(name+'.jsonl');file.write_text(''.join(map(row,items)));result[name]=checksum(file)
 save(base/'4.3/cumulative.json',result)
 print(result['operations'],counts,result['paths'],result['removed'],tally,checksum(base/'4.3/cumulative.json'))
if __name__=='__main__':main()
