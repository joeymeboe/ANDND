"""Reconcile approved follow-up journal without rewriting the frozen ten-batch receipt."""
from cumulative import *
from inactive import FROZEN,TEN
from recover_one import originals,recover
def review(label,pinval,decision):
 demand(label=='defaults','scope')
 demand(checksum(base/'4/frozen-ten/4.3/cumulative.json')==FROZEN and checksum(base/'4/ten-batch-proof.json')==TEN,'frozen drift')
 state,history,proofs,counts=collect(BATCHES+['local','inactive',label]);latest=proofs[-1]
 demand(latest['sha256']==pinval and latest['approval']==decision,'approval')
 lookup=originals()
 changes={}
 for h in history[-latest['count']:]:
  p=h['path'];o=state[p];key=o['id']
  demand(key in lookup and lookup[key][1]['path']==p and lookup[key][1]['before']==o['backup']['sha256'],'new original needs distinct indexing')
  original=recover(lookup[key]);demand(sha(zlib.decompress(original))==o['backup']['sha256'],'original')
  changes[p]=dict(id=key,before=o['before'],after=o['after'],prior=o['prior'],original=o['backup']['sha256'],ranges=len(o['ranges']),locator='first accepted original')
 result=dict(ten=TEN,prior=checksum(base/'4.3/inactive-delta.json'),current=latest,changes=changes,actions=len(history),distinct=len(state),absent=sum(o['after']==None for o in state.values()),counts=counts)
 out=base/('4.3/'+label+'-delta.json')
 demand(not out.exists() or jsonfile(out)==result,'preserve previous review')
 if not out.exists():save(out,result)
 print(checksum(out),latest['journalSha'],len(history),len(state),result['absent'])
if __name__=='__main__':review(*sys.argv[1:])
