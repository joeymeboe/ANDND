# #49 · Share party exploration knowledge

Revision 2 · Brain Tree XX · Shared observations · Chat 2 and Chat 1

**Player experience.** When one adventurer scouts a room and I switch to the one who stayed behind, the map still shows the rooms the party explored. I can recognize places and use a route that is open to my current adventurer. The camera and position belong to the adventurer I control. I can see the locations, furnishings, discoveries and enemies that either adventurer can see. A location that neither can currently see returns to memory. Light sources, movement, reach and payment stay with their owners. Earlier saves gain the shared map on reopening, without moving anyone or changing a decision.

**Scope.** [Roadmap 49](../../ROADMAP.md#priority-4), [backlog](../../TODO.md), [connected floors](connected-floors.md) and [interaction consistency](../interaction-consistency.md). N = 3, M = 2. Separate the knowledge rules, their effect on the playable map and the checks across changes of control. All nine SMART leaves and four integration nodes are expanded. Thirteen records. Joey extended the original map-only plan to all current party observations. The display combines what either adventurer has legitimately seen. Each adventurer still acts from their own position and legal choices.

**Inputs and contract.** The integrated 0.171 candidate provides the authenticated reader, surveyed geometry, current access checks, separate character histories and existing phone renderer. Derive a read-only projection from the current validated state. Keep the active actor's first floor coordinates stable. Share only lit, visited places and witnessed openings allowed by the disclosure rules. Check actual offers before drawing interactive map targets. Preserve personal coordinates, fresh visibility and historical outcomes. No new commands, saved fields or client-supplied knowledge. Exclude inferred positions, unseen previews and stale or unrelated observations. Recorded surfaces may be shared across the two actors only within a validated play, revision and floor registration. The precise reader adapter is resolved in 1.1. Inspect hidden, locked, unsupported and unlit cases before broadening a rule.

**Ownership and schedule.** Chat 2 stages the patch, disposable tests, shape, screenshots, checksums and receipt under the assigned private windfall knowledge folder. This document is the public schedule and evidence summary. Chat 1 handles shared integration, pins, independent review and delivery. No player records, providers or live services. Reference inputs above are available now. Rows run in table order, with blocking dependencies under Needs. Uncorrected estimates are active minutes for a single worker. W1–W3 run sequentially, W4 assembles the handoff. Finish each row in its listed window once inputs clear. Elapsed time also depends on any timing hold or independent review. No deadline or cost budget supplied. Preserve the checkpoint on a pause or usage reset.

| ID | Parent | Depth | Outcome | Needs | Window | State | Artifact |
|---|---|---:|---|---|---|---|---|
| 1.1 | 1 | 2 | Trace actual consumers | — | W1 | complete | Contract |
| 1.2 | 1 | 2 | Share witnessed geography | 1.1 | W1 | complete | Projection |
| 1.3 | 1 | 2 | Exclude hidden and unlit knowledge | 1.2 | W1 | complete | Exclusions |
| 1 | root | 1 | Authoritative party memory | 1.1 1.2 1.3 | W1 | complete | Reader comparison |
| 2.1 | 2 | 2 | Shared chart and history | 1 | W2 | complete | Chart |
| 2.2 | 2 | 2 | Remembered 3D surfaces | 1 | W2 | complete | Floors |
| 2.3 | 2 | 2 | Current unlocked access | 2.1 2.2 | W2 | complete | Offers and path |
| 2 | root | 1 | Playable map | 2.1 2.2 2.3 | W2 | complete | Split party journey |
| 3.1 | 3 | 2 | Reopen prior saves | 2 | W3 | complete | Cold restart |
| 3.2 | 3 | 2 | Reverse observer and guard boundaries | 2 | W3 | complete | Negative evidence |
| 3.3 | 3 | 2 | Inspect both phone sizes | 3.1 3.2 | W3 | complete | Portrait evidence |
| 3 | root | 1 | Continuity and isolation | 3.1 3.2 3.3 | W3 | complete | Combined proof |
| root | — | 0 | Party exploration available for integration | 1 2 3 | W4 | complete | Reviewed candidate |

## SMART execution

Chat 2 uses only the local sources and offline tools below. Each row's executor starts after its listed dependencies and records observations against the same ID. Uncorrected estimates have moderate uncertainty. Windows exclude external waits.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Trace a scout's observation from the reader to chart, walk, floor and phone. | Record the write authority, visibility check, consumer and actor boundary for each. | Chat 2 reads current code and the previous observer pilot. | Prevent accidental changes to saves or sight. | W1 at pickup, 2–5 min | Trace a switch, identify what is personal and list affected files. |
| 1.2 | Derive a stable party projection from both validated visit records. | On a split visit require one shared room, no duplicate cells and unchanged active origin and member records. Save a comparison. | Chat 2 uses 1.1 and measured room samples. | Share map progress while the party is split. | W1 after 1.1, 4–10 min | Combine supported observations once, preserve order, compare both views. |
| 1.3 | Constrain sharing by sight, occupied evidence and discovery. | If neither adventurer can see an area or neither has discovered a hidden connection, require zero new labels, exits or geometry from that area or connection. Record exclusions. | Chat 2 uses 1.2, existing crossing rules and synthetic cases. | Keep undiscovered information hidden from both players. | W1 after 1.2, 3–7 min | Exercise a permitted path, an unlit visit and a concealed path. |
| 2.1 | Supply the chart and location history with authorized party names and cells. | The waiting character sees the explored area once. The active marker retains its own facing and square. Save chart assertions. | Chat 2 uses 1 and room-house43 with the existing chart schema. | Give the player the same landmarks after switching. | W2 after 1, 2–6 min | Project both actors, compare labels and marker, check fallback. |
| 2.2 | Attach remembered surfaces and the companion's current observations to the connected world. | Compare registered shell cells before and after the scout. Require full witnessed outline where supported, current objects and enemies only while witnessed and a stable personal floor key. | Chat 2 uses 1, connected-floors and the prior pilot. | Show both views without granting new actions. | W2 after 1, 4–9 min | Join surveyed cells, clip to the active surface and inspect floor and level results. |
| 2.3 | Surface known destinations and connect them to current permitted passages. | From an authorized origin verify the offered ID matches the walking route. Refuse unavailable or obstructed crossings. Preserve all original costs and choice IDs. | Chat 2 uses 2.1, 2.2 and current gates and path checks. | Shared knowledge helps the player return without bypassing locks. | W2 after 2.1 and 2.2, 4–10 min | Compare an open route, a refusal and actual movement. |
| 3.1 | Restore a pre-change split-party history through the staged reader. | Require the same head, member records, position and legal IDs before and after cold restore, with the shared outline. Record a replay verdict. | Chat 2 uses 2 and a disposable history generated by the original reader. | Protect existing saves and offline operation. | W3 after 2, 3–8 min | Serialize a synthetic branch, reopen it and compare the observer and offers. |
| 3.2 | Verify the opposite scout and earlier or unrelated sessions. | Swapping roles yields equivalent learning. Restoring an earlier head or changing play reveals zero future geography. Record negative checks. | Chat 2 uses 2 and independent disposable fixtures. | Prevent stale or cross-play discoveries. | W3 after 2, 3–7 min | Reverse the scout and compare a separate branch and fresh play. |
| 3.3 | Inspect actual staged game screens at 320 and 390 px. | At each width require recognizable remembered space and correct active actor, with no duplicate visible character, overlap or unintended movement. Save captures. | Chat 2 uses 3.1 and 3.2 with the offline phone fixture when timing is clear. | Verify the player-facing result. | W3 after 3.1 and 3.2, 4–12 min | Render the split control flow, inspect each image and compare a prior view. |

## Integration checks

| ID | Executor and uncorrected active effort | Join and acceptance |
|---|---|---|
| 1 | Chat 2, W1 after 1.1–1.3, 1–3 min | Compare projected access and exclusions on the same state. Accept only an additive display model with no journal change. Record the authority comparison. |
| 2 | Chat 2, W2 after 2.1–2.3, 2–5 min | Assemble the real chart, floor and passage for one split party. Require coherent map, current choices and legal return, with no teleportation. Save the journey result. |
| 3 | Chat 2, W3 after 3.1–3.3, 1–4 min | Compare cold restore, opposite observer and phone evidence. Verify the same proof covers both active roles and carries no private data into public files. |
| root | Chat 2, W4 after 1–3, 2–5 min | Reconcile results against the integrated preimages. Dry apply the patch, verify only approved targets and report results and holds. Chat 1 reviews and controls final acceptance. |

## Evidence and continuation

In the isolated integration, two scout orders preserved decisions, costs, ownership and position. Older saves and an earlier decision did not reveal future discoveries. Cold recall recovered 16 authorized cells from the companion and none from unrelated, stale or unregistered histories. Both encounter paths showed contacts witnessed by the other adventurer without granting additional attacks. The chart, floor and report layouts were checked at 320 and 390 pixels. An unavailable 3D registration uses the text report and any authorized outline.

The combined development client and worker built with the original session bridge and module inventory. Beacon passed its visibility, expiry, recovery and advancement cases in the combined reader. The release client preserved both witnessed surfaces and the personal route choices at 320 and 390 pixels.

The skill helper yielded 9 leaves, 4 integrations and 13 nodes. A structural check validates order and SMART coverage only. W1 starts with the frozen reader and the prior connected-floor pilot. Check the pause and timing gates at milestones. Record automation findings by ID in windfall. On changed inputs reopen only affected checks. The release record below documents independent acceptance.

## Independent acceptance

Chat 1 accepted this scope in [Android 0.172](../../evidence/production/release172/receipt.md). The release includes the reviewed changes in both the game and offline reader. Earlier handoff notes describe the development stages.
