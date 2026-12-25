# Production audit · 0.26 candidate

Snapshot of the [32 schedules](README.md). Each has nine tasks and four integration checks. The validator checked structure and evidence references. I reviewed selected logs and matched the local APK hash to the [candidate record](../../evidence/production/31/candidate26.log). I did not rerun gameplay or device tests.

231 of 416 checks complete, including 174 tasks, 54 branch integrations and three final acceptances. The [0.25 snapshot](../../evidence/production/31/status.log) recorded 198. The other 185 checks include 16 in progress, 26 blocked, one awaiting verification and 142 planned. Counts give equal weight to checks of different sizes.

## Phase 1 · Foundations · 93/104

| Item | Complete | Acceptance or next action |
| --- | --- | --- |
| [01 · Complete character creation and party management](01.md) | 12/13 | Recheck party creation, membership and reload against the accepted #02 rules. The listed wait for #02 is stale. |
| [02 · Expand the shared 2014 5e rules engine and checks](02.md) | 13/13 | Accepted for seven shared checks in 5e-2014.1. |
| [03 · Complete spells, abilities, conditions and combat mechanics](03.md) | 12/13 | Verify the complete combat handoff after #01. |
| [04 · Implement inventory, equipment, currency and trading](04.md) | 12/13 | Confirm ownership and transactions with #01 and #03. |
| [05 · Implement resting, leveling, death and recovery](05.md) | 12/13 | Confirm progression and recovery with #03 and #04. |
| [06 · Complete the connected-world and travel system](06.md) | 12/13 | Integrate travel with inventory and recovery after #04 and #05. |
| [07 · Standardize movement, camera and interaction controls](07.md) | 12/13 | Verify return trips and camera behavior against #06. |
| [32 · Custom player content from PDFs supplied in chat](32.md) | 8/13 | Expand rules beyond the two base profiles and verify custom options. |

## Phase 2 · DM · 71/78

| Item | Complete | Acceptance or next action |
| --- | --- | --- |
| [08 · Desktop-to-phone Ask DM transport](08.md) | 9/13 | Verify native restart and phone folder access. The browser upgrade simulation passed. |
| [09 · Dynamic narration and free-form conversation](09.md) | 12/13 | Integrate narration after #08 and #10. |
| [10 · Validate AI decisions against the 2014 rules](10.md) | 12/13 | Reconcile decision validation with #03–05. |
| [11 · NPC personalities, knowledge and persistent memory](11.md) | 13/13 | Accepted for the reusable witness memory contract. |
| [12 · Dynamic quests and lasting world consequences](12.md) | 12/13 | Integrate persistent consequences with #06, #09 and #10. |
| [13 · API cost controls and offline fallback](13.md) | 13/13 | Accepted for offline cost controls and fallback within tested modes. |

## Phase 3 · Introduction · 37/65

| Item | Complete | Acceptance or next action |
| --- | --- | --- |
| [14 · Build all 16 prototype locations in 3D](14.md) | 4/13 | Resolve exterior measurements, clearance, three small rooms and visual review. |
| [15 · Populate all 16 introductory locations](15.md) | 12/13 | Validate placements against the accepted #14 geometry. |
| [16 · Connect exploration, dialogue, combat and quest progression](16.md) | 6/13 | Verify who remembers progress across exploration, dialogue and combat. |
| [17 · Initialize campaigns and preserve concealed randomization](17.md) | 12/13 | Verify private initialization against #15. |
| [18 · Playtest the complete introductory area](18.md) | 3/13 | Approve the starting test state and exercise the whole introduction after #16 and #17. |

## Phase 4 · Full campaign · 4/91

| Item | Complete | Acceptance or next action |
| --- | --- | --- |
| [19 · Extract and interpret the remaining campaign guide](19.md) | 4/13 | Resolve outstanding source references and approve regional inputs. |
| [20 · Convert all maps into navigable 3D environments](20.md) | 0/13 | Reconcile 33 survey leads with #19. They do not establish a playable map count. |
| [21 · Implement required NPCs, creatures and unique mechanics](21.md) | 0/13 | Reconcile required actors and special rules with #19. |
| [22 · Connect regions, quests and storylines](22.md) | 0/13 | Inventory approved connections before linking regions. |
| [23 · World events, factions and delayed consequences](23.md) | 0/13 | Define the campaign clock and event order. |
| [24 · Endings and failure states](24.md) | 0/13 | Classify endings and failure boundaries. |
| [25 · Verify alternate routes and campaign continuity](25.md) | 0/13 | Inventory required routes and continuity checks. |

## Phase 5 · Release · 26/78

| Item | Complete | Acceptance or next action |
| --- | --- | --- |
| [26 · Finalize the mobile interface and accessibility](26.md) | 4/13 | Finish focus and accessibility coverage, including actual Android speech. |
| [27 · Improve models, animations, lighting, sound and music](27.md) | 1/13 | Improve character silhouettes and architecture. Full scene audio remains open. |
| [28 · Complete long-term saves, backups and recovery](28.md) | 12/13 | Verify long-term recovery with #05, #12 and #17. |
| [29 · Optimize performance, battery consumption and storage](29.md) | 2/13 | Obtain comparable device measurements before setting performance limits. |
| [30 · Run automated and human end-to-end playtests](30.md) | 6/13 | Verify native interruption and upgrade behavior, then campaign and human journeys. |
| [31 · Fix remaining bugs and release the finished app](31.md) | 1/13 | Resolve gameplay and device defects before final release. |

## Evidence that affects priorities

- [Party traces](../../evidence/production/01/roster.log) cover earlier saves. Check the [accepted rules revision](../../evidence/production/02/coverage.md) before closing #01. This opens the path to #03–07.
- [Survey results](../../evidence/production/14/seats.log) show ten group entries refused in three small rooms. [Campaign map review](../../evidence/production/20/run.md) distinguishes references from survey leads.
- [Browser journeys](../../evidence/production/30/report.md) and the [upgrade simulation](../../evidence/production/08/upgrade26.log) passed. Physical Android recovery and full campaign acceptance remain open.
