# Reviewed area format 1

[Loader plan](../design/campaign-loading-brain-tree.md) · [Preparation](format.md) · [Reader and validator](../game/area.js)

An area is a UTF-8 JSON object. `digest` is the lowercase SHA-256 of the other fields serialized without whitespace with sorted object keys and the six record arrays sorted by ID. Use integers and short ASCII keys. Import accepts up to 512 KiB, 20 levels and 512 entries per collection. Duplicate properties, unknown fields, scripts as operations, broken links, unreachable places, unknown rules and unapproved conversions fail before staging. A checksum identifies the version. Preparation still requires source review.

| Field | Meaning |
| --- | --- |
| format, campaign, area, revision | Format 1, stable campaign and area IDs and a positive content revision. A play has its own ID and save revision. |
| title, entry, rules | Public title, place ID and `5e-2014`. IDs are lowercase ASCII, starting with a letter, up to 64 characters including dots, dashes and underscores. |
| places | ID, name and text visible upon entry. No implied coordinate system, line of sight, sound or distance between named places. |
| routes | ID, from/to place IDs, outbound label, back label or null and optional required fact IDs. No target for an unknown route. |
| people, items | ID, name and place ID in at. People also supply public conversation text. Items are unique. |
| facts | ID, text and list of initial NPC knowers. Never a public list of clues. |
| events | Explicitly supported verbs and typed references only. No evaluation. The reader resolves all references before use. |
| guidance | Optional ordered hints scoped to a place. The reader picks the first matching row for the current traveler and suppresses hints during confirmation and after an ending. |
| encounter | Optional named place, label, measured map and optional victory fact. The map can bind fights to several distinct floors. |
| clock | Null for untimed. An explicit story deadline names the event, unit, trigger, limit and final outcome. No ambient advancement. |

## Multi-floor example

The [Floodgate map](lockhouse-map.json) uses `encounter` for the opening fight and `encounters` for the additional floor bindings. Omit the latter for a legacy map. On a linked map the first fight is at the entry. Clear it before crossing the entrance. Each occupied floor owns its opponent, wounds and outcome. The party carries its own positions, hit points, inventory and remaining spell slots between visits.

The first settled return to the entry with all fights won and the required item held by a living participant fixes `completedAt`. The story replays that exact revision to establish witnesses. A later reunion cannot retroactively add a witness. The reader also records a companion’s death when combat resolves. Inventory can pass to the survivor, while private clues and dialogue stay with their original witness.

The [story](lockhouse-story.json) includes ordered reactions. Refer to a local show event, confirmed words, first meeting, the expedition result or an ending. Place specific conditions before general ones. The [composer](regions.cjs) qualifies local references in reactions and hints across area boundaries. [Test the shared adventure](../tests/regions-linked.cjs) with two keepers using identical local IDs.

## Acceptance oracle for The Last Ferry

Derived from the three base pages before writing the reader. The optional page is excluded.

1. Both travelers start on the pier with no token or pattern. Only Tess knows the pattern. Each can see the keeper, the token and the ladder. Neither can see events upstairs.
2. Pickup transfers one token. Showing it privately teaches the holder before the third tick, including after an early arrival. The other traveler retains manual bell input without the learned suggestion.
3. The ladder is usable in either direction at zero cost. The bell works at the loft only. Two short rings at tick two succeed with or without teaching. A different guess fails.
4. Only explicit positive whole tide ticks advance time. A jump to three or beyond resolves diversion first at three. Neither ending can replace the other. Identical retries and cold reloads reproduce the same next choice.

## Ferry source crosswalk

| Reviewed records | Export disposition |
| --- | --- |
| overview.crossing, quest.ferry | Public objective and the tide clock with both outcomes |
| npc.tess | Keeper and public speech. Alias checks stay in preparation. |
| faction.guild, relation.member | Preparation only. No authorized public disclosure. |
| place.pier, place.loft, route.ladder | Named places and a two-way ladder. The map.tower keys constrain the endpoints. Diagram measurements stay unknown. |
| item.token | One portable token |
| fact.signal, event.show | Keeper knowledge and private lesson |
| event.ring, event.divert | Manual bell and deadline effects |


## Runtime support after the first build

The [minimal untimed area](example/minimal.andnd) has one place. The [example compiler](export-area.cjs) checks the base edition and ordered units independently of record order. Run `node campaign/export-area.cjs` and compare the output with [the bundled example](../game/ferry.json). [The region compiler](regions.cjs) accepts reviewed crossing pairs, qualifies IDs by region and refuses invented distances. A compound area currently supports one measured encounter and no automatic clock merge.

| Preparation kind | Supported use and limits |
| --- | --- |
| overview | Limited to reviewed public framing. Keep hidden setup in preparation. |
| place | Named places with reviewed short descriptions. |
| map | Named travel without metrics or a separately validated five-foot square layout with an independent map revision. Refuse automatic hex conversion. |
| route | Explicit outbound label, optional permitted return and optional discovery conditions. A grouped traveler remembers a witnessed crossing. |
| feature | Limited to visible descriptions, skills, inspectable events, items and supported map props. |
| rule | Limited to the existing 2014 checks, named travel and supported tactical rules. No executable payload. |
| npc | Bounded public speech, restricted facts and privately witnessed words. |
| faction, relation | Preparation evidence only. No global rumor or faction propagation. |
| item | Single initial location, transferable custody and explicit expenditure. |
| fact | Individual observation, initial speaker knowledge and voluntary reports. |
| quest | Limited to declared action conditions, endings and optional clock. |
| event | Talk, show, inspect, reveal, check, draw, pay, finish, ring and deadline. Unknown operations fail import. |
| encounter | One map per area with the approved actor and foe templates. An optional `victoryFact` references a reserved fact ID. Unsupported stat blocks have no fallback. |

The optional startLevel is 1 or 5. A map and its parent must agree. The two starting profiles are a wizard and fighter. Level-one skills use proficiency +2. Only spells supported by the tactical engine appear in its action list. The level-one spellbook also contains three utility spells for which there are no tactical actions.

The clock starts once with the play. Only an explicit advance changes its tick. An optional schedule specifies a first tick, positive interval, last tick, text and optional cancellation fact. Events run by tick then ID before the deadline. Up to 255 scheduled occurrences and one deadline can run. A reveal cancels future instances and neither ending can fire again. The reader has no general script interpreter.

A `victoryFact` must be exclusive to the measured encounter. It cannot be initial NPC knowledge or an outcome of another event. The engine checks the command history at the exact victory revision. Only participating characters with positive HP learn it at that moment. A waiting character can learn it later by report. The shelf and map status are shared player controls. They can indicate that a location was cleared even when the selected character lacks the personal journal entry. A route, delayed reveal or finish can require this fact and another separately learned condition. A failed attempt or withdrawal cannot satisfy that requirement. See [the return and tamper cases](../tests/square.cjs).

The original deterministic story dice still replay in slots without an RNG tag. Fresh slots created by the app use `rng: 2`, a seeded permutation with an incomplete bucket rejected before reduction. Tactical dice continue to use their own verified encounter history. A check or table choice can resume after its reservation or its result has reached storage. Only the completed turn advances the play journal.

Run `node campaign/export-area.cjs reviewed.json` to package a normalized area on standard output. This checks the reader contract. It cannot authorize source usage on its own. Keep private output under the private campaign workspace. A compound manifest selects its campaign, area, title, revision and entry alias. Each bridge connects a pair of [alias, place ID] endpoints using from and to, a label, a back label or null and optional needs pairs. Run `node campaign/regions.cjs manifest.json a=first.andnd b=second.andnd` locally. The [regional test](../tests/regions.cjs) shows the full input.
