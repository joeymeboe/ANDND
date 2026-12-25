# Registered offline campaign tests

Use Node 22 at the repository root. The test driver starts a fresh synthetic party through the shared campaign session. Choose a registered campaign by name and use a separate private output directory per revision.

```sh
node campaign/playtesting70/index.cjs mine private/play70/mine 8 13,37
node campaign/playtesting70/index.cjs house private/play70/house 8 13,37
node campaign/playtesting70/index.cjs mine --replay path/to/fault.json
```

The default budget is 64 actions per seed. The default seeds are 1 and 37. The first seed explores branches. Later seeds take sampled paths and alternate party order. Verification replays, reduction and closed-region checks are additional work. Start small on large maps.

Inspect coverage.json for missing actions, unresolved prefixes, unvisited outcomes, failures and remaining edges. Generating a report establishes only the observations it contains. A path with unexplored alternatives cannot prove a soft lock. Trigger and ending coverage requires explicit evidence from the registered adapter. The replay command checks the reduced trace against the same revision.

For programmatic use, require `campaign/playtesting70/index.cjs`. Pass the registered ID to `benchmark(id,{budget,seeds})`, `reproduce(id,record)` or `replay(model(id),{seed,party,ids})`. Use `persist(dir,report)` to write a report. Identical outputs are skipped and old records remain on disk.

For unregistered compiler data use `inventoryOf(pack)` in `model.cjs` for static validation and inventory only. The runtime rejects an unregistered object even when it has a registered campaign name. Prior standalone traces stay in recovery and cannot certify the current game.
