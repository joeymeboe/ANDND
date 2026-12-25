"""Recheck late writer proposals against sealed recovery and preserved paused work."""
from inactive import *
mainfiles=set('game/atlas.js game/dm-tactics.js campaign/dm-encounter40.cjs campaign/dm-session40.cjs campaign/expedition-clock.cjs campaign/expedition.cjs campaign/player-settlement.cjs campaign/player37.cjs game/area-play.js game/square.js game/area-ui.js game/square-ui.js campaign/production-source/introductory.cjs campaign/production-source/intro-next.cjs campaign/production-source/intro-next-named.cjs campaign/room-decision31.cjs'.split())
world=set('game/dm-world.js campaign/production-world.cjs campaign/production-market.cjs campaign/production-world-post.cjs campaign/runtime64/battle.cjs campaign/production-world.html'.split())
aliasSources=set('game/atlas.js campaign/expedition-clock.cjs campaign/production-source/introductory.cjs campaign/production-source/intro-next.cjs campaign/production-source/intro-next-named.cjs campaign/room-decision31.cjs campaign/production-world.cjs'.split())
def build(preview):
 ledgers=[('projected-legacy-bell.jsonl','39afe8589c7996c3d91abc1f761de4a4c9c833b911bcef12370f4c31456c3302',{'game/bell-quest.js','game/explore.js'}),('projected-remnants54-v2.jsonl','af5b899e0fac0e43f543178225443298a3cc845b37e78d192283dbec091224b0',mainfiles),('projected-legacy-world.jsonl','7afa0bd03028bc475e2c5bdd17b9fa40c462d58e9ce310254a27a7060ec98980',world)]
 entries,ops,seals=project(ledgers)
 demand(len(ops)==24 and sum(len(o['ranges'])for o in ops)==66,'census')
 for f,h in [(D/'remnants54-review.json','d169be9307ad47ffb4e2d4636fe08dfd157ffd045ea3645ca341c385ffdf3d93'),(base/'4.3/inactive-delta.json','113db27da1309702ce3e865587d908e7779045290f81e883ffe856fcea97cdc7'),(base/'4.3/defaults-delta.json','31b47ae0ce3dc413c1ea4235ef9f7266ff1eaade86c8767a7ed5a4a5046c8d19'),(D/'legacy-world-facts.json','4ca1c55d8e0adacdc13cc49fce04f3e29882a7621d2e6b8ffb185779f895dddf'),(base/'5.4/inventory/pause.json','a88d9975963aa039311e3270c872fa59fc4f191701aa729fd92c8a90233bb579')]:
  demand(checksum(f)==h,'retention drift');seals.append(h)
 paused=jsonfile(f);demand(checksum(f.with_name('pause54.bin'))==paused['seal'],'paused work')
 for r in paused['items']:demand(r['path'] not in entries and checksum(Path(r['path']))==r['sha256'],'paused input changed '+r['path'])
 for label in ('inactive','defaults'):
  demand(not any(r['path'] in entries for r in read(D/('operations-'+label+'.jsonl'))),'unexpected overlap')
 for label in ('41','53'):
  demand(not set(entries).intersection(jsonfile(Path('campaign/offline/runtime/reader'+label+'.json'))),'reader input')
 seals.append(checksum(Path(__file__).with_name('inactive.py')))
 sources={o['path']:o for o in ops};counts=collections.Counter()
 for m in catalog().values():
  p=m['path']
  if not p.startswith('private/zerotier44/release') or not eligible_copy(p):continue
  src=p.split('/',3)[-1]
  if src not in aliasSources:continue
  canonical=sources[src];raw=inventory.content(m,audit_policy)
  demand(raw==entries[src]['original'] and sha(raw)==canonical['backup']['sha256'],'inactive alias changed')
  op=dict(root='checkout',phase='copies',kind='whole',mode=stat.S_IMODE(m['mode']),before=sha(raw),after=None,source=src,sourceHash=canonical['sourceHash'],backup=canonical['backup'],flags=['inactive exact alias'],**{k:m[k] for k in ('id','path','dev','ino')})
  op['restoreMode']=op['mode'];verify_scope(op);entries[p]=dict(metadata=m,original=raw);ops.append(op);counts[src]+=1
 demand(counts=={p:(100 if p=='game/atlas.js' else 102) for p in aliasSources},'aliases')
 return entries,ops,seals
if __name__=='__main__':launch('final54',build)
