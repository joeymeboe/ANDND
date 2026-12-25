# First playable Curse of Strahd session

**Historical brief.** Use the [Death House plan](death-house/README.md) for current assignments. The first session now ends inside the house. Chat 3 remains paused. Retain the source-review procedure below.

Planning handoff · December 13, 2026 · Android 0.39 · [Production schedules](README.md) · [File owners](developers.md)

**0.40 result** · The three chats integrated a [private opening](../../evidence/production/18/session40.md) on [Android 15](../../evidence/production/18/android40.log). Two different local visits ended successfully. The [current admission](../../evidence/production/20/session40.log) supports 15 rooms and 30 directions. One room and both [onward connections](../../evidence/production/20/onward40.md) still need review. See [play instructions](../../campaign/session40.md), [transfer status](../../evidence/production/31/delivery40.log) and the [current schedule](../../evidence/production/31/remaining40.log).

**First session.** Start a new private game on Android with a legal character and party. Enter Death House, choose the order of exploration, talk, resolve an encounter or take another available approach, and return to an earlier room. Close the app during a decision. Resume with the same party, resources, knowledge, map and choices. Finish the visit and carry the result into the next playable location. Use the paired desktop for private campaign state without requiring a paid model.

**First integration check.** Get one actual room working through the phone controls. Choose between legal actions, cross to a second room and back, interrupt one action and resume it once. Then expand to the full visit, including its progression and both onward connections. The [16 locations](../../evidence/production/15/handoff31.md) and [two fixed routes](../../evidence/production/17/handoff31.md) establish a starting point. Inventory the remaining rooms and choices against the adventure before claiming full coverage.

## How to settle missing details

Keep established campaign choices, the supplied adventure and the applicable 2014 rules intact. Preserve the original campaign revision and existing saves. Check the local MandyMod materials first for relevant guidance, then [MandyMod’s public index](https://www.reddit.com/r/CurseofStrahd/comments/9pbka6/fleshing_out_curse_of_strahd_master_table_of/). Keep adaptations in a separate private revision.

For each undefined gameplay or layout decision, look up relevant forum discussions. Compare actual play reports for the same edition, adventure variant and party constraints. In the private record, include the question, references and URLs, what the sources support, disagreement, and which choice or test changes. Prefer a well-supported ruling that fits this campaign. When evidence is inconclusive, leave that specific choice open and continue independent work. Ask Joey only where a consequential choice still blocks play. Keep hidden details and player data out of web searches and public handoffs.

Two examples from the initial search illustrate why the distinction matters. DMs disagree on [resting in Death House](https://www.reddit.com/r/CurseofStrahd/comments/189494s/resting_during_death_house/) and describe [different consequences for resting](https://www.reddit.com/r/CurseofStrahd/comments/1rbbe34/what_do_you_do_if_pcs_try_to_long_rest_in_death/). A [community map redesign](https://www.reddit.com/r/CurseofStrahd/comments/1tpb4tr/reimagining_the_death_house_layout_floors_1_3/) deliberately changes dimensions. Keep original measurements distinct from adaptations. A post cannot establish a missing scan, a precise landing, a player's discovery or a device result.

## Three assignments

Start all three in parallel. Chat 3 publishes the first shared room and action IDs early. Chat 2 returns locations and movement for those IDs. Chat 1 connects both to the phone. Use the same campaign revision and actor IDs, and record missing inputs in the owning handoff. The work below is assigned for planning. The numbered records retain their existing acceptance criteria.

### Chat 1 · Android, game systems and saves

1. Build **New campaign** and **Resume** in [Adventures](../../game/area-ui.js#L150). Connect the phone to a durable private desktop session. The [current Ask DM link](../../campaign/dm-host.md) matches phrases to actions. The [room writer](../../evidence/production/18/room39.md) uses disposable trials. Support actual player choices, safe disconnect, reconnect and recovery after a lost reply. Keep private preparation outside the APK.
2. Support creating and bringing an eligible starting hero and party through the opening milestones. The [creator](../../game/characters.js#L210) starts drafts at level 5. [Level 1 currently uses presets](../../game/square.js#L13). Check progression, equipment, spells, companion control, rests, defeat and recovery against the enabled classes. Preserve older builds.
3. Join Chat 3's legal actions and outcomes to Chat 2's scenes and minimap. Verify two different Android journeys through conversation, exploration, combat or an alternative, and onward travel. Restore before and after a choice without duplicating a cost, roll, reward or crossing. Only Chat 1 changes shared runtime files, signs and delivers playable updates.

**Remaining 24 checks** · [Integration handoff](integration-handoff.md)

| Plan | Open windows | Remaining work |
| --- | --- | --- |
| [18](18.md) | W13 | Hosted Android journeys and separate Stage 6 acceptance |
| [25](25.md) | W10–13 | Five unresolved source links affecting 41 cases, cross-region returns, alternate routes and coverage |
| [28](28.md) | W13 | Longest campaign history, low storage and physical recovery |
| [32](32.md) | W11–13 | Complete Pugilist mechanics, enabled options across two campaigns and revision recovery |
| [30](30.md) | W10–13 | Uncoached play and resume, reproducible issues and acceptance report |
| [31](31.md) | W3–13 | Fix defects, freeze and verify the candidate, sign once, deliver and reconcile receipt |

### Chat 2 · 3D world, movement and minimap

1. Use the [six introductory views](../../evidence/production/20/intro35.md) and 16 existing models. Start with one usable room pair. Resolve the two partial views, physical placements, obstructions, sight, stairs and party arrival space. Retain [approved named transitions](../../evidence/production/14/exceptions31.md) where a continuous walk is unsupported.
2. Give Chat 1 a scene for the same revision as Chat 3's actions. Connect the existing [minimap](../../game/minimap.js) to each character's discoveries, facing, floor, automatic zoom and known exits. Verify that unknown rooms stay hidden through travel, switching characters and reload. Test direct taps, labels, Stop and the return trip.
3. With Chat 3, resolve both ends of each onward connection. Provide positions, occupied alternatives, terrain, collision and possible return paths. Chat 3 supplies the conditions for using them.

**Remaining 21 checks** · [World handoff](map-handoff.md#outstanding-work-by-dependency)

| Plan | Open windows | Remaining work |
| --- | --- | --- |
| [20](20.md) | W2–13 | Finish 31 unregistered views, extend partial surveys, build regional terrain, check connectivity and restore at crossings |
| [27](27.md) | W13 | Verify models, motion, light, sound, speakers and visibility in the admitted scenes |
| [29](29.md) | W5–6, W8–13 | On Android measure frame and touch delays, launch, memory, storage, recovery, battery and heat |

### Chat 3 · Campaign, rules and offline DM

1. Publish the first private start and room package. Give both chats stable identifiers for the party, places, visible objects, exits and legal actions. Give Chat 1 the exact predicates, costs, roll requirements, results and who can learn each fact. Give Chat 2 permitted placements, discovery rules and destination identities.
2. Replace the fixed order with supported choices. Resolve the opening's speakers, encounters, alternate approaches, milestones, failure and recovery. Support an unexpected visit order and a return after state changes. Apply the forum research rule above before introducing any missing ruling.
3. Check both onward routes against Chat 2's landings. Record prerequisites, time or resource cost, direction, return rules and persistent quest changes. Publish one usable connection as soon as both sides agree. Continue the second and audit the rest of the campaign region by region.

**Remaining 42 checks** · [Campaign ledger](dm-work-ledger.md) · [DM handoff](dm-handoff.md)

| Plan | Open windows | Remaining work |
| --- | --- | --- |
| [19](19.md) | W7–13 | Review 340 condition markers, disputed readings and 102 unresolved destinations. Reconcile groups and private exports |
| [21](21.md) | W13 | Resolve 798 ambiguous mentions, seven encounter groups, appearances and two ability costs |
| [22](22.md) | W1–13 | Connect 15 regional registers with working party transfers, quest continuity, recovery and return paths |
| [23](23.md) | W5–13 | Establish faction authority, reporting, delayed effects, time away and overlapping events |
| [24](24.md) | W2–13 | Resolve ending conditions, precedence, consequences, witnesses, recoverable failures and final stops |

## What can wait

The [87 open checks](../../evidence/production/31/remaining39.log) cover the whole release. They do not all block the opening. Complete further regions, full class coverage, campaign endings and device qualification alongside or after the first visit. Keep live provider verification separate. Arrange an uncoached playtest once the opening works. Preserve the [lower-priority requests](../../ROADMAP.md#low-priority) for later. No new pairing, routine installation confirmation or API probe is needed for this plan.
