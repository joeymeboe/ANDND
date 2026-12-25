# The Last Ferry · Review results

**Decision** — Ready as a worked example for movement between named places and story rehearsal. Measured travel, hex conversion and 3D rendering are outside the approved scope. The source gives neither a scale nor a rise. No commercial campaign was used.

[Source](source.md) · [Package](package.json) · [Fixture runner](rehearse.py) · [Review procedure](../05-review.md)

## From source to records

The input is an original miniature. The conversion was done by hand following the guide. All three active pages were inspected, including the text diagram. The separate “Long tide” supplement stays disabled. Its five-tick deadline is incompatible with the base deadline. This is a deliberate exclusion.

| Independent observation | Expected | Disposition in revision r1 |
| --- | --- | --- |
| Opening, diagram, appendix and optional supplement | 4 units | 3 reviewed, 1 excluded, 0 blocked. |
| Tess in the opening and Reed in the appendix | 2 names for one person | Both resolve to `npc.tess`. `relation.member` links the keeper to the one guild. |
| One visible portable object | 1 unique token | `item.token` starts on the pier. Possession changes in the session. |
| Map labels A and B | 2 keyed places | `map.tower` joins the pier to the loft through `route.ladder`. Two travel directions, zero lines of sight. |
| One private fact and a conditional disclosure | 1 pattern, 1 recipient per showing | `fact.signal` and `event.show` reference the appendix. Only the presenter learns it. |
| The objective and distinct endings | 1 goal, 2 endings | `overview.crossing` points to `quest.ferry`. Its closing events are `event.ring` and `event.divert`. |

All 14 records carry reviewed evidence. No inferred or generated lore is needed. The two issues document a measurement limit and the excluded edition change. There are no random tables or game-specific checks in the source.

The two source locators in the example name logical byte ranges. Split `source.md` on the literal bytes `\n---\n`. Discard the introduction, then hash the book and supplement segments independently with SHA-256, including remaining whitespace. The full digests are in the package. In ordinary runs hash the actual files.

## Walkthrough

At tick two, traveler A holds the brass token and shows it on the pier. The GM resolves the location, keeper, holder, deadline and recipient. The disclosure writes a single discovery to A's play state. Traveler B remains beside A without learning the pattern. Each can climb to the loft. The game can offer A “Use learned signal” there. B can attempt a rhythm manually.

| Probe | Independent expectation | Observed |
| --- | --- | --- |
| Take twice, then let another traveler take or show | One holder. Nobody learns through pickup. | Passed |
| Show in the loft or at the deadline | No disclosure | Passed |
| Show privately, swap the presenter and inspect the other view | Only the presenter gets the journal entry and eligible hint | Passed |
| Climb up and return | No elapsed time, sight through fog or duplicate token | Passed |
| Ring at the wrong site or with a wrong rhythm | Ferry keeps waiting | Passed |
| Guess correctly at the loft | Arrival allowed without Tess teaching the traveler | Passed |
| Show after an early arrival but before tick three | The teaching window is still open | Passed |
| Ring at tick two, repeat, then cross the deadline | One arrival, no diversion | Passed |
| Ring at tick three or jump past it while waiting | One diversion, no arrival | Passed |
| Serialize after each action and reissue its request | Same state as uninterrupted play at all 56 checkpoints | Passed |
| Reuse the request ID for a different actor | Reject the conflict and preserve custody | Passed |
| Start a separate session | The initial state and original package remain unchanged | Passed |

The player projection used here exercises location labels, hints and the journal only. It is deliberately small. A full game also needs checks on visible props, narration, sound, map imagery, dialogue and other delivery channels.

## Verification and repairs

From the project root run `python3 campaign/check.py`. The script checks the base example against expectations written from the source, rejects 18 individually damaged copies, then runs the fixture-specific story checks. It creates no save files. Running `python3 campaign/check.py campaign/example/package.json` checks the common envelope alone.

| Fault family | What the negative tests change | Rejected |
| --- | --- | --- |
| Intake and coverage | Missing sources, duplicate ID, changed fingerprint, undecided variant, blocked unit, missing map removed from all citations | 6 / 6 |
| References and authority | Broken route link, stale reference list, missing or excluded evidence, unjustified generation, public raw record | 6 / 6 |
| Meaning and scope | Lost alias, reversed membership, missing ending, one-way ladder, invented dimension, unresolved blocker | 6 / 6 |

During integration the check detected references on the overview and quest without matching links in their data. Adding the objective and terminal event fields made the links traceable. Review also made the token's visibility, eligible actors, fixed ladder and clock increments explicit.

The rehearsal uses deterministic actions and JSON snapshots in memory. It tests retry behavior but does not exercise an Android save, a live language model, actual map recognition or automated extraction. A real source requires fresh independent counts, source-specific expectations and review of its high-risk pages.
