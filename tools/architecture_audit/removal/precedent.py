"""Four history-only corrections. Preserve granting and authoring facts."""
from extension import *
def build(preview):
 entries,ops,seal=baseline('projected-precedent.jsonl','0c0bb350795357d1bb2e4ba5aef8a864df1ac512ca04233b4cc527e3a6e43628')
 demand(set(entries)=={'campaign/production-world.md','campaign/production-market.md','design/production/12.md','design/production/dm-handoff.md'} and sum(len(o['ranges']) for o in ops)==20,'scope')
 for p,e in entries.items():
  demand(e['original'].lower().count(b'grant')==e['modified'].lower().count(b'grant'),'grant drift')
 for o in ops:o['flags']=['retired precedent']
 return entries,ops,[seal]
if __name__=='__main__':launch('precedent',build)
