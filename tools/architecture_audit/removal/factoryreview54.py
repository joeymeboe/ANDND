"""Check the exact second supplemental journal and prior recovery chain."""
import factory54 as batch
import packreview54 as review
from packguard54 import *
def verify(approval):
 pin(approval)
 prior=review.review()
 demand(checksum(base/'4.3/pack54-delta.json')==batch.DELTA,'previous receipt')
 def scope(selected):
  demand(batch.FILES==selected,'selection')
  held=batch.scope_guard()
  before=reviewed(selected)[0]
  ops=pinned('operations-factory54.jsonl','f2ca6241b3a02bf8efe2c267c5737573f6f8ebefc24aa806ea71d178beb0ce22')
  held['obligations']=[dict(path=o['path'],lines=[s['line'],s['endLine']],sha256=sha(before[o['path']][s['start']:s['end']]),prior=o['before']) for o in ops for s in o['ranges']]
  return held
 reviewed=batch.reviewed
 review.inventory_guard=scope
 try:
  return review.confirm('factory54','f2ca6241b3a02bf8efe2c267c5737573f6f8ebefc24aa806ea71d178beb0ce22',approval,'bafeea3ef07c1bcc43340492cb446e08e3549bba83d93275bc28b4a9129ceb5c',prior['prior']+[prior['current']],batch.FILES,reviewed)
 finally:review.inventory_guard=inventory_guard
if __name__=='__main__':verify(sys.argv[1])
