# Registered offline campaign tests

Use Node 22 at the repository root. The test driver starts a fresh synthetic party through the shared campaign session. Choose a registered campaign by name and use a separate private output directory per revision.

```sh
node campaign/playtesting70/index.cjs mine private/play70/mine 8 13,37
node campaign/playtesting70/index.cjs house private/play70/house 8 13,37
node campaign/playtesting70/index.cjs mine --replay path/to/fault.json
```

The default budget is 64 actions per seed. The default seeds are 1 and 37. The first seed explores branches. Later seeds take sampled paths and alternate party order. Verification replays, reduction and closed-region checks are additional work. Start small on large maps.

Inspect coverage.json for missing actions, unresolved prefixes, unvisited outcomes, failures and remaining edges. Generating a report establishes only the observations it contains. A path with unexplored alternatives cannot prove a soft lock. Trigger and ending coverage requires explicit evidence from the registered adapter. Each run includes a witness with issued IDs and checkpoints even when no ending or failure appeared. The replay command checks a reduced regression against the original campaign, revision, budget, seed, party, every checkpoint and final fault identity. Pre-witness reports stay historical. For isolated regeneration use [the exception ledger](../exceptions71/README.md).

For programmatic use, require `campaign/playtesting70/index.cjs`. Pass the registered ID to `benchmark(id,{budget,seeds,parties})`, `reproduce(id,record)` or `replay(model(id),{seed,party,ids})`. Use `persist(dir,report)` to write a report. Identical outputs are skipped and old records remain on disk.

For unregistered compiler data use `inventoryOf(pack)` in `model.cjs` for static validation and inventory only. The runtime rejects an unregistered object even when it has a registered campaign name. Prior standalone traces stay in recovery and cannot certify the current game.


The current shared reader opens the fixed authoring sources listed in [inputs.json](inputs.json) plus its intro map. Run `python3 -I -B tests/play-v2/contracts.py` for the offline registered driver, authoring holds and isolated repair checks. A missing source is unavailable. `tests/playtesting70-ui.cjs` describes an older unregistered catalog journey and exits 77 while held. It supplies no client evidence.
