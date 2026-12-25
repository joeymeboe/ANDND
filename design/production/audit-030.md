# ANDND progress audit · 0.30

Compared with the [0.26 audit](audit-026.md). The [production schedules](README.md) remain authoritative. Each item has nine tasks and four integration checks. Counts weight them equally. Acceptance applies to the tested scope of each item.

**245/416 checks complete, up 14.** Ten items accepted, up seven. Of 171 open checks, 16 are in progress, 19 blocked, one awaiting verification and 135 planned. The [validator output](../../evidence/production/31/backlog.log) records dependencies and ownership.

## Foundations · 99/104

| Item | Checks | Change | Accepted or next work |
| --- | ---: | ---: | --- |
| [01 · Complete character creation and party management](01.md) | 13/13 | +1 | Accepted |
| [02 · Expand the shared 2014 5e rules engine and checks](02.md) | 13/13 | +0 | Accepted |
| [03 · Complete spells, abilities, conditions and combat mechanics](03.md) | 13/13 | +1 | Accepted |
| [04 · Implement inventory, equipment, currency and trading](04.md) | 13/13 | +1 | Accepted |
| [05 · Implement resting, leveling, death and recovery](05.md) | 13/13 | +1 | Accepted |
| [06 · Complete the connected-world and travel system](06.md) | 13/13 | +1 | Accepted |
| [07 · Standardize movement, camera and interaction controls](07.md) | 13/13 | +1 | Accepted |
| [32 · Custom player content from PDFs supplied in chat](32.md) | 8/13 | +0 | Extend rules beyond the two base profiles |

## Desktop DM · 72/78

| Item | Checks | Change | Accepted or next work |
| --- | ---: | ---: | --- |
| [08 · Desktop-to-phone Ask DM transport](08.md) | 9/13 | +0 | Recover across an Android restart |
| [09 · Dynamic narration and free-form conversation](09.md) | 12/13 | +0 | Hand off a playable narrative DM |
| [10 · Validate AI decisions against the 2014 rules](10.md) | 13/13 | +1 | Accepted |
| [11 · NPC personalities, knowledge and persistent memory](11.md) | 13/13 | +0 | Accepted |
| [12 · Dynamic quests and lasting world consequences](12.md) | 12/13 | +0 | Hand off the quest engine |
| [13 · API cost controls and offline fallback](13.md) | 13/13 | +0 | Accepted |

## First area · 37/65

| Item | Checks | Change | Accepted or next work |
| --- | ---: | ---: | --- |
| [14 · Build all 16 prototype locations in 3D](14.md) | 4/13 | +0 | Model rooms and connections |
| [15 · Populate all 16 introductory locations](15.md) | 12/13 | +0 | Hand off all 16 populated locations |
| [16 · Connect exploration, dialogue, combat and quest progression](16.md) | 6/13 | +0 | Propagate progress to witnesses |
| [17 · Initialize campaigns and preserve concealed randomization](17.md) | 12/13 | +0 | Hand off the protected start procedure |
| [18 · Playtest the complete introductory area](18.md) | 3/13 | +0 | Approve the test baseline |

## Full campaign · 6/91

| Item | Checks | Change | Accepted or next work |
| --- | ---: | ---: | --- |
| [19 · Extract and interpret the remaining campaign guide](19.md) | 6/13 | +2 | Interpret conditions and consequences |
| [20 · Convert all maps into navigable 3D environments](20.md) | 0/13 | +0 | Reconcile the complete map inventory |
| [21 · Implement required NPCs, creatures and unique mechanics](21.md) | 0/13 | +0 | Enumerate the required roster |
| [22 · Connect regions, quests and storylines](22.md) | 0/13 | +0 | Inventory approved connections |
| [23 · World events, factions and delayed consequences](23.md) | 0/13 | +0 | Define the campaign clock |
| [24 · Endings and failure states](24.md) | 0/13 | +0 | Classify outcome boundaries |
| [25 · Verify alternate routes and campaign continuity](25.md) | 0/13 | +0 | Inventory route obligations |

## Polish and release · 31/78

| Item | Checks | Change | Accepted or next work |
| --- | ---: | ---: | --- |
| [26 · Finalize the mobile interface and accessibility](26.md) | 4/13 | +0 | Name actions and focus changes |
| [27 · Improve models, animations, lighting, sound and music](27.md) | 6/13 | +5 | Animate movement and turns · Light visible spaces |
| [28 · Complete long-term saves, backups and recovery](28.md) | 12/13 | +0 | Accept long-term continuity |
| [29 · Optimize performance, battery consumption and storage](29.md) | 2/13 | +0 | Set supported performance bounds |
| [30 · Run automated and human end-to-end playtests](30.md) | 6/13 | +0 | Exercise upgrades and interrupted play |
| [31 · Fix remaining bugs and release the finished app](31.md) | 1/13 | +0 | Repair state and campaign errors · Repair presentation and device errors |

## Findings and priorities

1. **Prove a complete introductory route.** [Room checks](../../evidence/production/14/access31.log) leave clearance issues open. The [return tests](../../evidence/production/20/map28.md) found four failed group arrangements out of 70. Resolve those before accepting #14 and #15. Include the [high-priority minimap](../../ROADMAP.md#high-priority) in the return journey. It has no separate acceptance check in these counts.
2. **Verify the DM link.** The phone share was reachable and the desktop host running. Neither DM exchange file was present at inspection. The [offline tests](../../evidence/production/08/report.md) leave physical pairing and native restart open. #09 waits on #08 and #12 waits on #09.
3. **Continue campaign source review.** [Reference checks](../../evidence/production/20/references30.log) resolved 36 of 106 held references. The other 70 remain open. These counts measure source links, not playable maps.
4. **Keep release evidence separate from campaign acceptance.** The [public game handoff](../../evidence/production/31/handoff26.md) covers enabled choices. [Stop animation tests](../../evidence/production/27/stride30.md) showed no immediate jump in the sampled cases. The local 0.30 APK hash matched the [signed audit](../../evidence/production/31/signed30.log) and [verified phone copy](../../evidence/production/31/delivery30.log). Installation was not observed.

Audit scope included a fresh schedule validation, selected test records, local APK hashing and a phone folder status check. No new gameplay suite, installation, provider call or save change.
