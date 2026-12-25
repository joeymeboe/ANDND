# Stage 5 · Campaign loading

[Roadmap](../ROADMAP.md) · [Campaign guide](../campaign/README.md) · [Stage 4](exploration-brain-tree.md) · Brain Tree 6×2 · Revision 5 · Verified in 0.15

**Goal.** Load a reviewed adventure into ANDND, give each character the correct view and resume the same decision after content changes. Use the same offline reader for an original public adventure and one privately prepared Curse of Strahd test area.

**First playable check · W14.** Start [The Last Ferry](../campaign/example/source.md), pick up a token, learn something privately and switch travelers. Cross the ladder, close the app and resume with the same choices. Finish once before the tide turns and once too late. Keep the existing Bell Lane adventure intact.

**Full check · W43.** The public sample proves story behavior. A second, original measured layout proves 3D encounters with independent party turns. A private test area proves the same loader can resolve actual campaign data and source-backed exits without packaging private material. A new revision must preserve committed facts, rolls, ownership and pending decisions or leave the previous play available. Passing one case never substitutes for another.

**Scope.** This record is the Stage 5 plan. All 36 tasks and seven integrations are expanded, 43 nodes total. Six branches separate the common reader, playable sample, private source work, map review, story and battle behavior, and upgrade testing. The schedule and implementation notes below record verified work. Stage 6 owns interactive DM hosting and chat integration. Stage 7 owns the first full campaign area. Whole-campaign conversion remains Stage 8. The chat campaign stays paused.

## Requirements and acceptance

| ID | What must work | How to prove it | Responsible branches |
| --- | --- | --- | --- |
| R1 | Prepare once and load through one versioned data contract | Export deterministically. Load both sources through identical validation. Refuse broken, mistyped, unsupported or conflicting links without altering current play. | 1, 2, 3, 6 |
| R2 | Know the limits of each source | Reconcile the independent inventory, finish scoped profiles and dependencies and verify high-impact claims. No required item may remain unresolved for an approved use. | 1, 3 |
| R3 | Connect floors and play measured combat in 3D | Check the square grid and scale independently, traverse only permitted exits and pick the same 3D cells after zoom and rotation. Preserve party control. | 4, 5 |
| R4 | Interpret actions, timing, story and encounters | Replay both Ferry endings, a private consequence, a missed event and a loaded 2014 5e encounter. Each committed event, charge and roll must occur once. | 2, 5 |
| R5 | Keep information within its audience | Compare GM, speaker, informed player and bystander views. Require no undiscovered route or hidden clue in UI, hints, geometry, touch targets or diagnostics. Keep private content out of shipped files. | 1, 2, 3, 4, 6 |
| R6 | Preserve decisions through interruption and updates | Compare the next actions and both save generations after reload, revision replacement, failed import and app upgrade. Preserve Bell Lane, the Android updater and the signing identity. | 2, 5, 6, root |

## Baseline and limits

- **Existing work.** [The 0.11 release](../ANDND-0.11-SHA256.txt) and both checksums were verified during planning. [Stage 4 evidence](../TESTING.md) covers both controllable characters, persistent locations and the 3D renderer. Keep the earlier wolf duel’s visual standard and direct control. Joey confirmed the 3D fight and navigating the bakery and loft felt fine. He asked for clear movement squares, direct door interaction, optional joystick control and orbit around the tapped object. The Stage 4 control follow-up is the interaction reference.
- **Public case.** The [reference review](../campaign/example/results.md) has 14 records, three reviewed units and one excluded supplement. The existing checker rejected 18 damaged inputs and matched 56 replay checkpoints. Its rehearsal is specific to the sample. It supplies independent expectations for a future general loader. Its two places have no measured distance or elevation.
- **Private case.** The limited local pilot currently accounts for 258 units, with 21 reviewed and 237 excluded for that scope. Its 204 records include 72 route records. No route has a recorded distance. An exclusion from a pilot is not evidence that a page went unread. Verify the separate reading checkpoint in 3.1. A structural pass alone cannot approve profiles, distances or a playable area.
- **Current code.** [The map engine](../game/tactics-map.js) assumes two named layouts, 39 cells and map revision 1. [Encounter setup](../game/tactics.js) knows the existing wolf templates. [Board3D](../game/board3d.js) selects scenery for the current maps. [BellDisk](../android/src/io/joey/briarwick/BellDisk.java) writes two specific Bell Lane files. These constraints motivate 4.5, 5.4 and 6.1. Never substitute a wolf, a default distance or an empty save when data is missing.
- **Authority.** Keep the existing source selection, variants and saved outcomes intact. Read the whole enabled adventure before finalizing scoped profiles. Retain excluded material as excluded until reviewed. Use fabricated plays during tests. Never consult live session contents for fixtures or write to the chat journal.

## Stage 4 feedback carried into Stage 5

- **Grid choice.** Plan Curse of Strahd on squares. A measured floor keeps the same square coordinates, scale and obstacles through exploration, initiative and return. Verify the actual map legend and scale floor by floor. If a source disagrees or has no measurement, flag the conflict and keep that area in named travel until resolved. Preserve Bell Lane’s existing hex encounters and their saved coordinates. Custom campaigns with hex grids are later work.
- **Controls.** Apply [interaction consistency](interaction-consistency.md). Tap a visible passage or its label to approach and cross from either allowed side. Give both ends the same controls and put the party at the matching opening. An unseen door gets no touch target. Keep tap movement alongside the optional joystick. Show where movement switches to squares and make legal destinations and the selected square visible. A right swipe turns the view counterclockwise about the tapped square or figure. Reset restores the full area. Camera gestures never spend movement or advance time.
- **Party visibility.** Carry the saved party into each street, interior and encounter. Show traveling companions at their formation positions and waiting companions at the place they stayed. Offer the same sheet through a companion and their name wherever exploration allows it. Combat keeps its turn and selection rules.
- **Pacing.** Default to an untimed scene. Enable a deadline only for an explicit story event with an authored trigger, duration, consequence and disclosure rule. The future DM may propose one when supported by the story. The game records and enforces it. No generic countdown, assumed merchant departure or extra pacing agent is required. The public Ferry’s tide and Bell Lane’s optional cart are specific scenarios.

## Shared interfaces and resources

Only the **Needs** column lists blocking dependencies. The following documents and code are available inputs. The proposed interfaces are settled in 1.1 and tested before use.

| Handoff | Agreement and owner |
| --- | --- |
| Preparation → exporter | Branch 1 reads the [format 1 envelope](../campaign/format.md) and the [review process](../campaign/05-review.md). Keep source hashes, locators and issues in the preparation workspace. An explicit export lists intended uses, selected area and allowed capabilities. Parse campaign instructions as data. |
| Exporter → runtime | Branch 1 proposes one bounded UTF-8 JSON document with format version, campaign ID, immutable content revision, area ID, entry, rule set, maps, typed records, supported uses and canonical body digest. Separate map revisions from play revisions. A digest checks identity and integrity. It does not confer trust. Refuse unknown required operations before activation. |
| Runtime → view | Branches 1 and 2 supply a filtered location, visible objects and routes, known facts, legitimate actions, neutral display IDs and a pending decision. Render only that view. Allow manual attempts independently of learned hints. Recompute visibility after world or actor changes. |
| Runtime → play | Branches 2 and 5 use one command with campaign, content revision, play ID, expected save revision, request ID, actor and typed action. Save resolved results, costs, roll history, recipients, pending choices and the next revision atomically. Replaying an identical request returns its saved result. Reject stale or conflicting input. |
| Map → encounter | Branch 4 supplies floor and map IDs, revision, grid type, row and column origin, orientation, feet per square, diagonal and corner rules, blockers, exits and separate sight and sound. Branch 5 binds only supported [2014 5e actions](encounter-rules.md). Named routes with unknown measurements support only their approved abstract travel. Keep native clocks distinct from seconds. |
| Storage → Android | Branch 6 proposes single-document selection through native Android controls, with app-private staging and separate campaign saves. Keep [the WebView origin](../android/src/io/joey/briarwick/MainActivity.java), update picker and Bell Lane slots unchanged. Bundle only public material. Use an isolated test profile for the private import. The proposed phone release contains the public sample only. |
| Outputs → evidence | Keep reusable conversion tools under `campaign/`, runtime code under `game/`, native changes under `android/` and fixtures under `tests/`. Use `evidence/campaign-loading/` for public traces and aggregate results. Keep actual source, private candidate, screenshots, diagnostics, review files and play traces in the private workspace. Exclude `private/` from every archive. |

## Execution schedule

**Proposed sequence.** W1–W7 establish the reader. W8–W14 give the first playable check. W15–W21 establish source coverage, W22–W28 check maps, W29–W35 connect story and combat, and W36–W42 verify upgrade and import. W43 is the final integration. IDs identify records. Windows include verification. A leaf’s current status and evidence live in its row.

**Effort.** With one implementer taking the windows in order, proposed active effort is **189–389 hours**, including **27–53 hours** for integration. The first playable check accounts for **54–105 hours**. These are low-confidence planning ranges. At six active hours per working day the serial schedule occupies roughly 32–65 working days before external waits. No budget or deadline was supplied. These estimates describe capacity. Calendar dates remain open.

**Elapsed time and uncertainty.** Each window starts when prerequisites pass and its owner is free. The roles describe responsibilities for that implementer. Assume no external wait for local tasks. Track source or image availability, any missing whole-book reading, new rules or 3D art outside the supported subset, device access and transfer delays separately. A missing full read requires a revised estimate at 3.1 before dependent work proceeds. Re-estimate after W14 and the first calibrated floor. With extra capacity 2.1 and 3.1 can start alongside 1.1. If one stream stalls, proceed with eligible independent work. No live player input is required for those checks.

| ID | Parent | Depth | Outcome | Needs | Window | Active hours | Status | Evidence or blocker |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Define what an area may load | — | W1 | 3–5 | complete | [Matrix and smallest document](../campaign/area-format.md) |
| 1.2 | 1 | 2 | Check sources and declared coverage | 1.1 | W2 | 3–6 | complete | [Base pages and damaged copies](../evidence/campaign-loading/reference.log) |
| 1.3 | 1 | 2 | Normalize records and verify typed links | 1.1 | W3 | 5–9 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 1.4 | 1 | 2 | Export a reproducible area document | 1.2 1.3 | W4 | 4–8 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 1.5 | 1 | 2 | Validate a candidate before activation | 1.4 | W5 | 5–10 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 1.6 | 1 | 2 | Separate GM, speaker and player information | 1.3 1.5 | W6 | 4–8 | complete | [Filtered controls, import and recovery](../evidence/campaign-loading/areatouch.log) |
| 1 | root | 1 | One reviewed input format and one offline reader | 1.1 1.2 1.3 1.4 1.5 1.6 | W7 | 3–6 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 2.1 | 2 | 2 | Set independent expectations for The Last Ferry | — | W8 | 2–4 | complete | [Base pages and damaged copies](../evidence/campaign-loading/reference.log) |
| 2.2 | 2 | 2 | Convert the public sample without inventing scale | 1 2.1 | W9 | 3–6 | complete | [Reviewed conversion](../campaign/export-area.cjs) |
| 2.3 | 2 | 2 | Resolve travel, possession and timed actions | 2.2 | W10 | 6–11 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 2.4 | 2 | 2 | Save an imported play independently | 1 2.2 2.3 | W11 | 5–10 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 2.5 | 2 | 2 | Project a playable scene for each traveler | 1.6 2.3 2.4 | W12 | 3–7 | complete | [Filtered controls, import and recovery](../evidence/campaign-loading/areatouch.log) |
| 2.6 | 2 | 2 | Give the public sample a simple phone flow | 2.4 2.5 | W13 | 4–8 | complete | [Both endings on four viewports](../evidence/campaign-loading/areatouch.log) |
| 2 | root | 1 | First playable trip through a loaded adventure | 2.1 2.2 2.3 2.4 2.5 2.6 1 | W14 | 4–7 | complete | [Both endings on four viewports](../evidence/campaign-loading/areatouch.log) |
| 3.1 | 3 | 2 | Reconcile the whole source inventory | — | W15 | 4–9 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3.2 | 3 | 2 | Select a bounded private test area | 1.2 3.1 | W16 | 4–9 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3.3 | 3 | 2 | Finish identities and profiles used by the slice | 1.3 3.2 | W17 | 5–11 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3.4 | 3 | 2 | Trace beliefs, disclosures and relationships | 1.6 3.3 | W18 | 4–8 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3.5 | 3 | 2 | Close item, clue and quest dependencies | 1.3 3.2 3.4 | W19 | 5–10 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3.6 | 3 | 2 | Approve the private content subset for conversion | 1 3.3 3.4 3.5 | W20 | 4–9 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 3 | root | 1 | A source-backed private pilot with explicit boundaries | 3.1 3.2 3.3 3.4 3.5 3.6 1 | W21 | 3–7 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 4.1 | 4 | 2 | Register floors, source keys and coordinate frames | 3.2 | W22 | 4–8 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 4.2 | 4 | 2 | Verify scale before enabling measured movement | 4.1 | W23 | 4–9 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 4.3 | 4 | 2 | Verify exits and party landings in both directions | 3.5 4.1 4.2 | W24 | 5–10 | complete | [Landings, cover and visibility](../evidence/campaign-loading/square.log) |
| 4.4 | 4 | 2 | Separate movement, perception and discovery | 1.6 3.4 4.3 | W25 | 4–9 | complete | [Landings, cover and visibility](../evidence/campaign-loading/square.log) |
| 4.5 | 4 | 2 | Load measured maps into the existing 3D board | 4.2 4.3 4.4 | W26 | 7–15 | complete | [Integrated 3D journeys](../evidence/campaign-loading/watch.log) |
| 4.6 | 4 | 2 | Reconcile props, witnesses and persistence on the map | 3 4.4 4.5 | W27 | 4–9 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 4 | root | 1 | Verified navigation and 3D map data | 4.1 4.2 4.3 4.4 4.5 4.6 3 | W28 | 4–8 | complete | [Integrated 3D journeys](../evidence/campaign-loading/watch.log) |
| 5.1 | 5 | 2 | Translate story dependencies into executable rules | 2.3 3.5 | W29 | 5–10 | complete | [Rules and interrupted commits](../evidence/campaign-loading/timeline.log) |
| 5.2 | 5 | 2 | Order time, repeated events and missed opportunities | 5.1 4.3 | W30 | 4–9 | complete | [Rules and interrupted commits](../evidence/campaign-loading/timeline.log) |
| 5.3 | 5 | 2 | Bind supported 2014 5e checks and recorded choices | 3.6 5.1 | W31 | 5–10 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 5.4 | 5 | 2 | Start and settle a loaded 3D encounter | 4 5.1 5.3 | W32 | 7–15 | complete | [Integrated 3D journeys](../evidence/campaign-loading/watch.log) |
| 5.5 | 5 | 2 | Commit story changes, witnesses and costs together | 2.4 4.4 5.2 5.3 5.4 | W33 | 5–11 | complete | [Rules and interrupted commits](../evidence/campaign-loading/timeline.log) |
| 5.6 | 5 | 2 | Assemble a private run and check its next decisions | 3.6 4.6 5.5 | W34 | 5–11 | complete | [Private audit and rehearsals](../evidence/campaign-loading/sources.log) |
| 5 | root | 1 | Story and encounter behavior driven by loaded data | 5.1 5.2 5.3 5.4 5.5 5.6 2 3 4 | W35 | 5–9 | complete | [Entry-level story and encounter](../evidence/campaign-loading/sources-intro.log) |
| 6.1 | 6 | 2 | Preserve old plays across content revisions | 5 1.4 | W36 | 6–12 | complete | [Compiler, identity and play tests](../evidence/campaign-loading/area.log) |
| 6.2 | 6 | 2 | Import one document without disturbing updates | 1.5 2.6 6.1 | W37 | 6–12 | complete | [Document picker on Android](../evidence/campaign-loading/android.log) |
| 6.3 | 6 | 2 | Test isolation and accidental disclosure | 5 6.2 | W38 | 4–9 | complete | [Two actors, scoped views, interrupted preview](../evidence/campaign-loading/areatouch.log) |
| 6.4 | 6 | 2 | Replay both sources and prove import failure is reversible | 5 6.1 6.2 6.3 | W39 | 5–10 | complete | [Restoration and isolated imports](../evidence/campaign-loading/android.log) |
| 6.5 | 6 | 2 | Freeze and verify a clean offline candidate | 6.3 6.4 | W40 | 4–8 | complete | [Public rebuilds and certificate](../evidence/campaign-loading/clean.log) |
| 6.6 | 6 | 2 | Verify clean installation, upgrade and interrupted import | 6.5 | W41 | 5–11 | complete | [Android installer and interruption report](../evidence/campaign-loading/android.log) |
| 6 | root | 1 | A verified update with recoverable campaign imports | 6.1 6.2 6.3 6.4 6.5 6.6 5 | W42 | 4–8 | complete | [Two profiles and payload audit](../evidence/campaign-loading/android.log) |
| root | — | 0 | Stage 5 campaign loading for ANDND | 1 2 3 4 5 6 | W43 | 4–8 | complete | [Signed asset comparison and KDE submission](../evidence/campaign-loading/delivery.log) |

## 1 · One reviewed input format and one offline reader

**Integration** — Proposed loader integrator in W7 after prerequisites clear. Allow 3–6 active hours including verification. Requires 1.1, 1.2, 1.3, 1.4, 1.5, 1.6.

Pass a small original document from inventory through export, runtime validation and all three views. Introduce an excluded dependency and a malformed replacement while the valid document remains selected.

**Acceptance** — Pass when the same reviewed IDs survive both implementations, view permissions match the fixture and every damaged replacement leaves the active digest unchanged. Save the contract, export hashes and rejection trace.

### 1.1 · Define what an area may load

- **Specific** — Write the versioned area contract from the v1 envelope. Specify required identities, typed records, entry, permitted uses, bounds and an explicit list of supported operations for the reader and exporter. Declare square or unmeasured travel explicitly for this pilot. Separate the source grid from renderer coordinates. Make deadlines optional.
- **Measurable** — Classify every public record and every distinct pilot kind. Require an explicit supported, limited or refused disposition for each. Save the matrix and a smallest valid document. Require a valid untimed area to load. Refuse unsupported grid conversions or a timer missing its story condition.
- **Achievable** — Proposed format designer using the field guide, starter and example packages. No prerequisites.
- **Relevant** — The reader needs a testable promise for each use, especially travel and measured combat.
- **Time-bound** — W1, at implementation start. Allow 3–5 active hours through verification.
- **Execution** — Compare the two inventories, name units and null semantics, agree on the minimum public and private cases, then freeze contract v1 for consumers.

### 1.2 · Check sources and declared coverage

- **Specific** — Extend the preparation check to join source hashes, member boundaries, review status and declared capabilities to an independent inventory. Produce a private report and a count-only result.
- **Measurable** — Verify the three active Ferry units and one exclusion. Change a source byte, omit an uncited unit and enable the discarded layer. Require each to stop export under the old approval. Record the diagnostics.
- **Achievable** — Proposed preparation developer using campaign/check.py, source.md and its documented member boundaries. Requires 1.1.
- **Relevant** — An internally consistent package can still omit source material or apply the wrong edition.
- **Time-bound** — W2, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Resolve sources locally, rehash their exact bytes, reconcile the denominator and permitted uses, then run the altered inputs.

### 1.3 · Normalize records and verify typed links

- **Specific** — Produce a converter interface and a registry of stable record IDs, aliases, allowed target kinds and per-kind field rules. Build both forward and reverse links for the selected area.
- **Measurable** — Rename a label and shuffle records without changing identity. Break an endpoint, give it the wrong kind and retire a referenced ID. Each broken case must fail with the offending field and dependency path. Save the test matrix.
- **Achievable** — Proposed data developer using the documented refs arrays, typed data and link checks. Requires 1.1.
- **Relevant** — Every consumer must agree on which person, place or event a link names.
- **Time-bound** — W3, after prerequisites clear. Allow 5–9 active hours through verification.
- **Execution** — Register identities before resolving links, compare extracted references to declared ones and separate harmless relationship cycles from impossible prerequisites.

### 1.4 · Export a reproducible area document

- **Specific** — Create a local exporter that selects the approved dependency closure, marks deferred boundaries and emits canonical runtime JSON plus a SHA-256 digest. Keep the evidence crosswalk with preparation files.
- **Measurable** — Export twice with different input ordering. Require identical bytes and digest, a changed digest for a changed effective rule, zero raw source locators and no disabled records. Save the public byte comparison.
- **Achievable** — Proposed build developer using the audited registry, Python JSON tooling and SHA-256. Requires 1.2, 1.3.
- **Relevant** — Both the public example and private pilot must enter the same runtime without carrying the source archive.
- **Time-bound** — W4, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Choose the entry and allowed uses, follow typed links to a fixed point, remove authoring fields, serialize deterministically and compare against the approved set.

### 1.5 · Validate a candidate before activation

- **Specific** — Build the shared offline reader for bounded UTF-8 data. Recheck schema, identity, supported operation names, digest and closure before publishing an immutable in-memory area.
- **Measurable** — Present a valid export, duplicate keys, invalid numbers, oversized and overdeep data, unknown versions, a broken link and a changed digest. Accept only the valid input. Capture resource limits and unchanged active state on each refusal.
- **Achievable** — Proposed runtime developer using the exporter fixtures, JavaScript runtime and offline harness. Requires 1.4.
- **Relevant** — A broken import must leave the current game and its next choice usable.
- **Time-bound** — W5, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Set and document size, depth and count limits from the fixtures, parse without running content, validate again at runtime, and publish only a fully checked candidate.

### 1.6 · Separate GM, speaker and player information

- **Specific** — Define three explicit views over one area and play state. Build the common filter for known facts, visible objects and eligible actions, including neutral identifiers for hidden details.
- **Measurable** — Give a speaker a private fact, teach one actor and leave a bystander uninformed. Compare full serialized outputs before and after. Require only the entitled views to change and no hidden labels, references or hints elsewhere. Save redacted comparisons.
- **Achievable** — Proposed view developer using the guide’s audience rules and synthetic records. Requires 1.3, 1.5.
- **Relevant** — The loader must keep privileged fields out of downstream screens and future dialogue.
- **Time-bound** — W6, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — List visible fields per audience, derive known and observable sets independently, filter at the query boundary and exercise a hidden link.

## 2 · First playable trip through a loaded adventure

**Integration** — Proposed playtest integrator in W14 after prerequisites clear. Allow 4–7 active hours including verification. Requires 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 1.

Load the public sample through the real reader. Pick up the token, learn privately, change travelers, climb, close the app, resume and finish. In a second play let the deadline pass. Repeat with a different campaign ID.

**Acceptance** — Pass when both endings match the source, each traveler sees only their own information and reopening offers the same choices with unchanged Bell Lane data. Capture screens, digest and before-and-after state hashes.

### 2.1 · Set independent expectations for The Last Ferry

- **Specific** — Write a public trace table from the original miniature and its review. Include two travelers, private teaching, manual attempts, the fog boundary and both outcomes. Hand it to the runtime tester.
- **Measurable** — Run the existing checker and fixture rehearsal. Require 18 damaged copies rejected and all 56 replay checkpoints matched. Record expected visible choices and final states independently of the new reader.
- **Achievable** — Proposed scenario tester using the public source, example/results.md and rehearse.py. No prerequisites.
- **Relevant** — A known story makes it possible to detect a technically successful load with the wrong behavior.
- **Time-bound** — W8, at implementation start. Allow 2–4 active hours through verification.
- **Execution** — Read the source first, list actions and tick boundaries, reconcile with the existing checks and freeze expectations before wiring the runtime.

### 2.2 · Convert the public sample without inventing scale

- **Specific** — Adapt the reviewed Ferry package into the shared area format with two locations, one reversible connection, token ownership, recipient rules, tick clock and exclusive endings.
- **Measurable** — Trace all 14 source records to an exported field or justified preparation-only disposition. Require two permitted directions, no sight across the fog, no metric values and no optional supplement effect. Save the crosswalk and digest.
- **Achievable** — Proposed content developer using the example package, source expectations and common exporter. Requires 1, 2.1.
- **Relevant** — The first playable example must exercise a real prepared campaign.
- **Time-bound** — W9, after prerequisites clear. Allow 3–6 active hours through verification.
- **Execution** — Map the approved facts into typed fields, encode conditional actions as supported data, export and check each record against the trace table.

### 2.3 · Resolve travel, possession and timed actions

- **Specific** — Implement the minimum reusable action interpreter for named travel, unique custody, private learning, manual input, clock advancement and final outcomes. Return a proposed change set and permitted observations.
- **Measurable** — Reach the goal at tick two, attempt it at three and jump over the deadline. Require a single correct ending, legal guesses without prior teaching, zero time for climbing and no duplicate token. Save action traces including rejected choices.
- **Achievable** — Proposed rules developer using the public action table, fixture rehearsal and a deterministic runner. Requires 2.2.
- **Relevant** — One implementation of action preconditions and effects must serve loaded areas.
- **Time-bound** — W10, after prerequisites clear. Allow 6–11 active hours through verification.
- **Execution** — Order due events before equal-time actions, evaluate declarative conditions, derive effects and replay the independent scenarios. Repeat with renamed IDs to detect hardcoded branches.

### 2.4 · Save an imported play independently

- **Specific** — Implement two verified generations per campaign and play, a pinned content digest and an action receipt checked against actor, decision revision and payload. Preserve all existing Bell Lane keys and files.
- **Measurable** — Save after pickup, private learning and each ending. Reopen from cold state, repeat a request, change its actor, deny a write and damage one generation. Require one committed effect, conflict refusal, explicit recovery and byte-identical Bell Lane slots. Record hashes.
- **Achievable** — Proposed persistence developer using the BellSave compare-and-write pattern, isolated browser storage and mock failures. Requires 1, 2.2, 2.3.
- **Relevant** — The first sample trip must survive a restart without disturbing Joey’s current quest.
- **Time-bound** — W11, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Define independent keys and stale-write checks, stage the next generation, read it back before exposing consequences and compare a second independent play.

### 2.5 · Project a playable scene for each traveler

- **Specific** — Connect the common view filter to travel controls, token actions, journal entries, manual input and outcome text. Provide one selected actor’s view at a time.
- **Measurable** — Switch from the informed traveler to the other and reload. Require the second to retain manual input without a learned hint or hidden destination. Inspect controls, accessibility names and history. Capture paired public views.
- **Achievable** — Proposed interface developer using the audience filter, public trace table and two isolated travelers. Requires 1.6, 2.3, 2.4.
- **Relevant** — Learning a fact should create a useful option only for the person who learned it.
- **Time-bound** — W12, after prerequisites clear. Allow 3–7 active hours through verification.
- **Execution** — Render only approved view fields, clear stale selections when the actor changes, rebuild actions on resume and compare both travelers before and after the disclosure.

### 2.6 · Give the public sample a simple phone flow

- **Specific** — Provide one focused loaded-adventure screen with a clear next action, traveler selection, explicit time control, visible outcome and resume. Preserve access to an existing Bell Lane save and local updates.
- **Measurable** — At 320×568, 390×844 and both landscape sizes, tap through each ending and use Back during a choice. Require reachable controls, no extra time charge, no accidental reset and an unchanged existing quest. Capture screens and touch results. For an untimed copy, require no countdown, urgency hint or time-pressure control. Keep the original tide scenario intact.
- **Achievable** — Proposed mobile interface developer using the current offline shell, public view model and Chromium touch tests. Requires 2.4, 2.5.
- **Relevant** — The first playable check should feel like a short adventure on a phone.
- **Time-bound** — W13, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Present location and actions in plain language, support return to the current play, keep debug tooling outside the game and exercise interruption and rotation.

## 3 · A source-backed private pilot with explicit boundaries

**Integration** — Proposed content reviewer in W21 after prerequisites clear. Allow 3–7 active hours including verification. Requires 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 1.

Join the inventory, selected feature list, profiles, facts, dependency paths and issue decisions. Build the reviewed subset with spatial and encounter capabilities still gated. Compare the independent private expectations to the assembled graph.

**Acceptance** — Pass when all selected features are accounted for, scope limitations are enforced, and no unresolved required reference crosses an unprepared boundary. Preserve private source evidence and record only a count summary in the project record.

### 3.1 · Reconcile the whole source inventory

- **Specific** — Build a private gap report from the prior manifest, independent inventory, page review checkpoint and current fingerprints. Distinguish whole-book reading from the units approved for this pilot.
- **Measurable** — Recount units, mentions, map keys, features and issue dispositions. Compare against the baseline and explain every difference. Save a private ledger with no unclassified row and publish counts only.
- **Achievable** — Proposed source reviewer using the preparation guide and local pilot metadata. Source availability is provisional. Verify read-only access or record the exact missing input before citing it. No prerequisites.
- **Relevant** — A limited review must not be mistaken for full campaign readiness.
- **Time-bound** — W15, at implementation start. Allow 4–9 active hours through verification.
- **Execution** — Verify the chosen edition and file hashes, reconcile previous reading coverage, flag stale evidence and cost any missing reading before selecting the area.

### 3.2 · Select a bounded private test area

- **Specific** — Define one connected private slice with an entry, return, person, disclosure, consequence and encounter reference. Set expectations from the source, list excluded neighbors and identify required reading outside the slice.
- **Measurable** — Trace every selected feature to an active reviewed unit and every outbound edge to a selected target or explicit boundary. Require independent expectations for success, missed opportunity and a blocked exit. Save the private selection and review decision.
- **Achievable** — Proposed pilot reviewer using the source inventory, local review form and prior limited package. Provisional scope depends on access confirmed in 3.1. Requires 1.2, 3.1.
- **Relevant** — A bounded private case tests generality while reserving the full chapter for Stage 7.
- **Time-bound** — W16, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Resolve checkpoint discrepancies, reopen required units and document deferred scope. If the whole-adventure reading checkpoint is incomplete, return to 3.1 to identify and schedule the missing batches before final profiles.

### 3.3 · Finish identities and profiles used by the slice

- **Specific** — Complete the private registry for the selected characters and factions. Track all their mentions across the enabled source, including aliases, presentation, motives, starting place, behavior and limits.
- **Measurable** — Resolve each scoped mention once or document its exclusion. Test one alias pair and a similar-name collision, using a synthetic case if absent. Require distinct identities where evidence differs and no unreviewed essential profile field. Save the review table privately.
- **Achievable** — Proposed world editor using the whole-source reading checkpoint, world guide and selected mention index. Requires 1.3, 3.2.
- **Relevant** — Later scenes and saved decisions must refer to the same person even when the visible name changes.
- **Time-bound** — W17, after prerequisites clear. Allow 5–11 active hours through verification.
- **Execution** — Group mentions by evidence, reopen contradictory appearances, distinguish public appearance from identity and assign stable IDs before adding relations.

### 3.4 · Trace beliefs, disclosures and relationships

- **Specific** — Supply directed relationships and private fact records with source, truth, belief, starting knowers, willingness to disclose and permitted recipients.
- **Measurable** — Compare a witness, an uninformed actor, a mistaken speaker and a later recipient. Require no automatic sharing and no change to truth when a belief changes. Capture per-actor expectations privately and a synthetic public equivalent.
- **Achievable** — Proposed story editor using the completed profiles, audience filter and world knowledge guide. Requires 1.6, 3.3.
- **Relevant** — The pilot needs a usable distinction between a fact, a character’s knowledge and their willingness to tell it.
- **Time-bound** — W18, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Trace how each scoped fact is learned, check direction and temporal validity, bind the disclosure conditions and run the audience comparison.

### 3.5 · Close item, clue and quest dependencies

- **Specific** — Produce an inventory of scoped objects, owners, quest gates, alternatives and ending dependencies with evidence. Include links reaching beyond the chosen area and explicit treatment of inaccessible material.
- **Measurable** — Trace backward from each required result and forward from entry. Require a reachable starting condition for every mandatory chain, one initial owner per unique item and no unresolved external requirement. Save the paths and an intentionally broken cycle diagnosis.
- **Achievable** — Proposed quest reviewer using the pilot registry, narrative guide and reverse-link index. Requires 1.3, 3.2, 3.4.
- **Relevant** — A technically valid area can still leave the player stranded by a missing prerequisite.
- **Time-bound** — W19, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Connect ownership and clue sources, model missed choices, separate deliberate dead ends from accidental ones and review every deferred crossing.

### 3.6 · Approve the private content subset for conversion

- **Specific** — Create a frozen private input revision for the scoped profiles, facts, events and boundaries. Document evidence, allowed capabilities, issue dispositions and which story or map uses still need downstream proof.
- **Measurable** — Reopen every consequential number, gate, disclosure and outcome plus one ordinary unit per remaining section and layout. Require no open blocker for approved uses, no silently enabled supplement and no private output in public paths. Record the review and digest privately.
- **Achievable** — Proposed content integrator using the issue ledger, independent inventory, typed links and local-only working directory. Requires 1, 3.3, 3.4, 3.5.
- **Relevant** — The map and story branches need one stable, reviewable source revision.
- **Time-bound** — W20, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Compare the source and conversion independently, expand failed samples to their affected class, resolve or limit issues, lock the revision and keep play-specific setup outside it.

## 4 · Verified navigation and 3D map data

**Integration** — Proposed map integrator in W28 after prerequisites clear. Allow 4–8 active hours including verification. Requires 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 3.

Combine floor registration, calibration, directed links, observation filters, rendering and placement. Walk from entry to the selected destination and back on the private segment. Compare the measured public layout and unmeasured Ferry as controls.

**Acceptance** — Pass when the required private segment has verified square scale and exits, unknown spans stay disabled and the public 3D control preserves the same squares and obstacles across exploration and combat without disclosing hidden routes. Keep source annotations private and save a public pass matrix. A synthetic pass alone cannot clear the private check.

### 4.1 · Register floors, source keys and coordinate frames

- **Specific** — Produce a private floor index linking each selected map key to its description or a reviewed non-place feature. Store image dimensions, crop, rotation, axes, origin and a reversible transform per floor. Record square row and column boundaries against each source map. Preserve an unknown value when verification is impossible.
- **Measurable** — Resolve each scoped key exactly once in its floor context. Round-trip control points on opposite sides of each floor within a declared pixel tolerance. Reject a swapped floor. Save annotated checks privately.
- **Achievable** — Proposed map reviewer using the map guide and original sheets identified in 3.2. Image availability and resolution are provisional until checked here. Requires 3.2.
- **Relevant** — Floor identity must remain unambiguous when labels repeat or an inset uses another scale.
- **Time-bound** — W22, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Inspect each original at readable resolution, trace leader lines and unlabeled features, register the native frame and reconcile it against the room descriptions.

### 4.2 · Verify scale before enabling measured movement

- **Specific** — Create a calibration report per selected floor. Express measured lengths in feet, preserve unknown distances and gate movement, range and elevation separately. Supply an original measured test layout as a control. Use a square measured control with hand-checked distances, stairs, a doorway and a blocked diagonal.
- **Measurable** — Set the permitted error from source resolution before fitting. Check a stated scale against a second independent span, preferably across the other axis. Require a distorted control to fail and the unscaled Ferry to stay unmeasured. Save residuals and permitted uses.
- **Achievable** — Proposed geometry reviewer using registered frames, stated measurements and the guide’s interval method. Independent spans are provisional until located. Requires 4.1.
- **Relevant** — Neither a map scale label nor a route link establishes an accurate movement cost.
- **Time-bound** — W23, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Count intervals, fit the transform, compare the independent span and record pass or hold for each floor. If the required private segment cannot be verified, reopen 3.2 or hold measured acceptance.

### 4.3 · Verify exits and party landings in both directions

- **Specific** — Produce directed transitions with origin, destination, landing cells, movement conditions, clocks, permission to reverse and deferred boundaries. Keep abstract travel distinct from measured steps. Use the same action for a visible door, stair or ladder and its label on each permitted side. A manual approach must leave the choice to cross with the player. Save the pending destination without disclosing hidden exits.
- **Measurable** — Walk every selected direction solo and with a companion. Try a locked door, a full landing, a one-way reverse and an excluded destination. Require legal distinct cells or no position or time change, with matching return points where allowed. Save the exit matrix. Approach by tap and joystick from each allowed end. Compare direct model taps and label taps. Stop before arrival, then interrupt a new walk and resume. Require one transition to the correct square or a clear refusal at a locked door.
- **Achievable** — Proposed navigation developer using the reviewed map keys, scale report and stage four formation logic. Requires 3.5, 4.1, 4.2.
- **Relevant** — Loaded places must connect safely across rooms and floors without moving the party through closed exits.
- **Time-bound** — W24, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Match the two ends against prose and geometry, reserve all landings before committing and run forward, reverse and blocked paths.

### 4.4 · Separate movement, perception and discovery

- **Specific** — Provide revision-specific queries for movement, sight, sound and discoverable routes. Define what can be perceived now, what was previously learned and what stays unavailable to each actor.
- **Measurable** — Test a visible locked door, a hidden passable route, a sound behind a wall and a closed floor boundary. Require correct paths and witnesses independently, no hidden target in player controls and no stale view after a revision change. Capture allowed observations.
- **Achievable** — Proposed visibility developer using the route graph, witness rules and stage four view tests. Requires 1.6, 3.4, 4.3.
- **Relevant** — Movement permission alone must never disclose a secret or authorize an NPC memory.
- **Time-bound** — W25, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Compute each channel separately, key caches by area, floor, revision and changed obstacles, then compare two actors before discovery, after discovery and on return.

### 4.5 · Load measured maps into the existing 3D board

- **Specific** — Adapt the terrain, path, sight, camera and picking code to data-defined map IDs and revisions. Use original meshes and a new measured public layout with different dimensions from the Gate. Keep unmeasured places in named travel. Use square movement for the new layout. Resolve square adjacency, diagonal costs, corner blocking, range, cover and area effects through the same coordinate model used for preview and confirmation.
- **Measurable** — Use two revisions with identical coordinates and different blockers. Require correct sight and routes on each, real depth, matching taps on all legal cells after rotation and zoom, and unchanged Gate and Yard behavior. Save public frames, hit tests and cache comparisons. Compare orthogonal and diagonal paths against hand-calculated costs. Reject corner cutting. Require identical legal destinations with the joystick on or off. Check a counterclockwise right drag around a tapped square, then reset without a save mutation. Verify an adjacent square, drag and second touch cannot trigger an unintended crossing or confirm a purchase. Walk with a companion, leave them waiting, cross and return, then rejoin and reload. Check the visible actors, touch targets and saved positions at each step.
- **Achievable** — Proposed 3D developer using the Stage 4 renderer, Board3D, tactics-map and touch harness. Requires 4.2, 4.3, 4.4.
- **Relevant** — Joey’s preferred 3D combat must extend to loaded maps without depending on the two existing layouts.
- **Time-bound** — W26, after prerequisites clear. Allow 7–15 active hours through verification.
- **Execution** — Replace map-name assumptions and the fixed ray grid with validated cells, bind model placements to those cells, exclude hidden geometry and check portrait and landscape interaction.

### 4.6 · Reconcile props, witnesses and persistence on the map

- **Specific** — Join the reviewed positions and item owners to walkable cells, interaction points and sight rules. Produce a versioned spatial section for the selected private segment and the original control.
- **Measurable** — Take a unique item, move a witness, close a door and revisit after reload. Require no duplicate prop, no occupied doorway and only legitimate witnesses. Recheck changed topology against dependencies. Record the private walk and synthetic comparison.
- **Achievable** — Proposed area integrator using the private input revision, spatial queries and original measured fixture. Requires 3, 4.4, 4.5.
- **Relevant** — A map is usable only if its positions agree with object state, clues and people.
- **Time-bound** — W27, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Place actors and props, test blocked paths and line of sight, send contradictions back to their source owner, then regenerate affected views and lock accepted geometry.

## 5 · Story and encounter behavior driven by loaded data

**Integration** — Proposed runtime integrator in W35 after prerequisites clear. Allow 5–9 active hours including verification. Requires 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 2, 3, 4.

Assemble the typed rules, clocks, encounter adapter, atomic writer and filtered queries. Replay the public story, original measured encounter and scoped private case through the same command boundary. Change the order of a visit and a trigger.

**Acceptance** — Pass when each scenario reaches its expected decisions, the original encounter plays end to end, the private case exercises a reviewed story consequence and no unbound capability silently resolves. Save public traces and a redacted private verdict.

### 5.1 · Translate story dependencies into executable rules

- **Specific** — Compile the scoped quest paths into data-only triggers, guards, targets, effects and recurrence policies. Link each outcome to its evidence and to a closed set of runtime operations.
- **Measurable** — Walk each required path and one declined or missed path. Reject an unsupported effect and an unreachable mandatory state. Require the independently predicted endings, no script evaluation and no stranded branch. Save graph diagnostics and an outcome matrix.
- **Achievable** — Proposed story rules developer using the narrative guide, reviewed dependencies and public interpreter. Requires 2.3, 3.5.
- **Relevant** — An event must depend on what the party actually did or missed.
- **Time-bound** — W29, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Trace backwards from consequences, translate conditions and alternatives, validate legal states and compare a forward simulation with the private expectations.

### 5.2 · Order time, repeated events and missed opportunities

- **Specific** — Extend the clock handler with typed units, scheduled and repeating events, cancellation and off-screen changes. Define tie order and an explicit limit on automatic transitions per decision. No timer is created without a story trigger. Keep the elapsed game clock independent of deadlines and reveal only player-known timing.
- **Measurable** — Test before, at and past a deadline, a multi-event jump, a cancelled recurrence and a cyclic trigger. Require ordered outcomes once, no offline aging, no mixed tick and second arithmetic and a safe stop on a cycle. Capture the event sequence and clock. Run an untimed area through a visit, wait, rest, combat and reload. Require no invented expiry or countdown. Trigger one authored deadline in a second case and verify it starts exactly once.
- **Achievable** — Proposed simulation developer using public tick tests, Bell Lane seconds and reviewed travel costs. Requires 5.1, 4.3.
- **Relevant** — An imported deadline must survive a missed visit or restart without changing meaning.
- **Time-bound** — W30, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Define unit and priority for each clock, evaluate due events in order, stop on unbounded cascades and compare uninterrupted versus resumed traces.

### 5.3 · Bind supported 2014 5e checks and recorded choices

- **Specific** — Resolve supported skill checks, eligible table entries and pre-existing setup references through edition-specific rule IDs. Keep play-specific draws in the separate test play. Define a pending ruling for unsupported cases.
- **Measurable** — Force success, equality and failure, a table endpoint, a saved choice and an unknown binding. Require the correct actor and modifier, exactly one saved result per request, no reroll of prior setup and no resource change on a pending ruling. Save synthetic roll receipts.
- **Achievable** — Proposed rules developer using the current character engine, approved rules references and synthetic draw fixtures. Requires 3.6, 5.1.
- **Relevant** — Campaign references must use supported rules and preserve earlier decisions without inventing mechanics.
- **Time-bound** — W31, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — List allowed bindings, validate inputs before rolling, store selected outcomes with their request and test cold replay. Never read or repeat the active chat setup.

### 5.4 · Start and settle a loaded 3D encounter

- **Specific** — Connect a validated encounter definition to the current initiative engine and measured board. Bind participant templates, placements, objectives, return locations and permitted outcome effects by ID.
- **Measurable** — On an original loaded map, move both party members, enter combat, pause during a reaction, withdraw and return, then finish. Exercise defeat separately. Require exact cells, one initiative sequence per entry, retained wounds and one outcome. Reject an unsupported template without substitution. Save transition traces. Compare row and column for each participant before initiative, after recovery and on returning to exploration. Reject any silent reinterpretation as axial hexes.
- **Achievable** — Proposed encounter developer using the 2014 encounter subset, public measured layout and tactics controller. Requires 4, 5.1, 5.3.
- **Relevant** — An imported encounter must play in 3D with both characters under player control.
- **Time-bound** — W32, after prerequisites clear. Allow 7–15 active hours through verification.
- **Execution** — Validate the roster and legal landings, replace fixed opponent lookups with supported template bindings, hand off the current state and apply the selected outcome only after settlement.

### 5.5 · Commit story changes, witnesses and costs together

- **Specific** — Expand the play transaction to include object transfers, changes to routes, costs, dice, pending choices, story flags, event IDs and each witness or explicit recipient. Record the exact resolved operation for replay.
- **Measurable** — Interrupt before and after committing a disclosure, an encounter outcome and a payment. Require either the old decision or all effects together, never two costs or shared private knowledge. Replay beyond the receipt window and reject stale IDs. Capture state and audience hashes.
- **Achievable** — Proposed state developer using the independent save store, typed results and visibility queries. Requires 2.4, 4.4, 5.2, 5.3, 5.4.
- **Relevant** — The next scene must agree with the saved world even after interruption or duplicate input.
- **Time-bound** — W33, after prerequisites clear. Allow 5–11 active hours through verification.
- **Execution** — Prepare changes on a copy, derive recipients from the event and observation rules, verify one complete write and rebuild the next scene from the saved revision.

### 5.6 · Assemble a private run and check its next decisions

- **Specific** — Produce a private candidate through the same exporter and reader, including checked story gates, navigation and encounter references. Define the narrow scene and legal-action interface needed by a future DM.
- **Measurable** — Run clean and reordered visits, a missed opportunity, a witnessed change and a return. Compare each next choice with independent source expectations. Require one supported trigger, a verified private encounter link or an explicit unsupported ruling, no fallback content and no unrevealed prompt. Save full traces privately.
- **Achievable** — Proposed pilot integrator using the scoped expectations, synthetic test plays and loaded scene interface. Requires 3.6, 4.6, 5.5.
- **Relevant** — The same loader must support a second campaign without adding campaign-specific branches.
- **Time-bound** — W34, after prerequisites clear. Allow 5–11 active hours through verification.
- **Execution** — Create a disposable play, exercise supported paths and restricted boundaries, verify decision IDs across restart and compare the shared public and private entry points.

## 6 · A verified update with recoverable campaign imports

**Integration** — Proposed release integrator in W42 after prerequisites clear. Allow 4–8 active hours including verification. Requires 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 5.

Join the upgrade table, native import checks, privacy inspections, replay matrix, offline candidate and device results. Match every tested artifact to the frozen digest and rerun dependent checks after any repair.

**Acceptance** — Pass when clean and upgraded profiles pass on the same game, prior decisions survive, private material is absent from public artifacts and no required case is unverified. Archive a release checklist linking hashes, redacted results and unresolved device-only judgments.

### 6.1 · Preserve old plays across content revisions

- **Specific** — Implement immutable revision storage and an explicit migration preview that maps old IDs and pending decisions to a candidate revision. Retain content referenced by either valid save generation.
- **Measurable** — Try a benign rename, changed clock rule, removed active exit, split identity, changed encounter during a reaction, missing revision and future schema. Require identical committed choices on supported upgrades and refusal or pinned old play for unsafe cases. Save the revision matrix and rollback hashes. Resume an old hex encounter unchanged. A grid-type change for an active play must require an explicit, verified migration or keep its original map.
- **Achievable** — Proposed persistence developer using the pinned saves, synthetic revisions and archived 0.11 baseline. Requires 5, 1.4.
- **Relevant** — An update must not silently change what the player did, learned, spent or rolled.
- **Time-bound** — W36, after prerequisites clear. Allow 6–12 active hours through verification.
- **Execution** — Store content before referring to it, inventory live references, map and verify on a copy, then commit only a compatible revision. Test fallback after a damaged newest generation.

### 6.2 · Import one document without disturbing updates

- **Specific** — Provide explicit local selection of one compiled document in Android and an equivalent browser file input. Stage bounded bytes in dedicated local storage, show a safe preview and activate through the shared validator.
- **Measurable** — Cancel, choose invalid data, interrupt staging, replace a valid area and deny storage. Require a readable prior play, no unintended activation, no access to arbitrary files, no changed update-folder permission or deletion of selected documents. Capture mobile and browser transitions.
- **Achievable** — Proposed Android developer using MainActivity, isolated test storage and the existing installer picker pattern. Confirm SDK and disposable device availability before testing. Requires 1.5, 2.6, 6.1.
- **Relevant** — Private campaigns must be usable offline without entering the game bundle or installer cleanup.
- **Time-bound** — W37, after prerequisites clear. Allow 6–12 active hours through verification.
- **Execution** — Keep content selection separate from APK selection, use an isolated native callback and bounded file handle, reject stale callbacks, verify staged content and switch active pointers only after a successful write.

### 6.3 · Test isolation and accidental disclosure

- **Specific** — Create synthetic secret markers and an inspection tool for the built HTML, APK contents, exported reports, diagnostics and all player-facing surfaces. Separate allowed public test data from private material.
- **Measurable** — Inject a synthetic hidden route, private alias and secret in a malformed field. Require the positive control to detect each deliberate leak and the clean build to expose none through text, accessibility, filenames, geometry, touch targets or errors. Save counts and public failures only.
- **Achievable** — Proposed privacy tester using synthetic canaries, the offline UI harness, archive listing and the release file list. Requires 5, 6.2.
- **Relevant** — Loading a local campaign must not leak its contents into a release or the wrong character’s view.
- **Time-bound** — W38, after prerequisites clear. Allow 4–9 active hours through verification.
- **Execution** — Inspect shipped resources and both informed and uninformed views, including a switched play and stale caches. Keep real comparisons inside the private workspace and report only aggregate verdicts.

### 6.4 · Replay both sources and prove import failure is reversible

- **Specific** — Produce a cross-source matrix with fresh, resumed, duplicated, out-of-order, revised and failed imports for the public sample, the measured control and the private slice. Include two independent play IDs.
- **Measurable** — Test every applicable source and mode pair. Require no unexplained next-action differences, zero duplicate costs, no changed active play on rejection and no cross-play knowledge. Record all case counts, reasons for inapplicable cases and the first differing step for failures.
- **Achievable** — Proposed integration tester using public truth tables, private reviewed expectations, save generations and fault injection. Requires 5, 6.1, 6.2, 6.3.
- **Relevant** — An individual successful demo cannot establish that the reader is reusable or safe to update.
- **Time-bound** — W39, after prerequisites clear. Allow 5–10 active hours through verification.
- **Execution** — Freeze expected observations, replay to each decision, compare hashes and legal actions after restart and test altered links and visibility. Resolve every discrepancy before signing off.

### 6.5 · Freeze and verify a clean offline candidate

- **Specific** — Create a candidate from the shared runtime and allowlisted public content. Record both Android version fields, package ID, stable origin, input revisions, build tools and game hash. Run the full offline suite including loaded campaigns.
- **Measurable** — Rebuild from a clean public input set. Require equal HTML digests, no unexpected requests, all current rules and browser checks passing, the legacy 0.11 save readable and all required touch targets reachable at both portrait sizes and landscape rotations. Archive logs and public screenshots.
- **Achievable** — Proposed release tester using game/build.cjs, the independent suite and current release checksums. Reconfirm local dependencies at implementation. Requires 6.3, 6.4.
- **Relevant** — The candidate sent for device checks must be the same tested game without any private dependency.
- **Time-bound** — W40, after prerequisites clear. Allow 4–8 active hours through verification.
- **Execution** — Add loader checks to the offline suite, increment both version fields from the actual preceding release, build twice, scan both artifacts and freeze the passing digest. Reopen affected checks if code changes.

### 6.6 · Verify clean installation, upgrade and interrupted import

- **Specific** — Produce an Android lifecycle report from two disposable offline profiles, one clean and one upgraded from the preceding release. Use test-signed fixtures carrying the exact candidate game and an isolated local import.
- **Measurable** — Force-stop during staging and after activation, learning, a combat reaction and revision change. Cancel and then complete the installer. Require the same next decision, correct generations, preserved legacy saves and cleanup confined to intended installers. Capture hashes and only public screenshots.
- **Achievable** — Proposed Android tester using the Stage 4 emulator workflow and disposable signing identity. Provisional access to two profiles is checked before installation. Requires 6.5.
- **Relevant** — The phone must resume the right adventure even if Android closes it during loading or updating.
- **Time-bound** — W41, after prerequisites clear. Allow 5–11 active hours through verification.
- **Execution** — Verify fixture identities, exercise both profiles offline, compare each restart with continuous play and review installer cleanup. Keep private imports in a disposable isolated profile and retain only a redacted verdict.

## root · Stage 5 campaign loading for ANDND

**Integration** — Proposed project integrator in W43 after prerequisites clear. Allow 4–8 active hours including verification. Requires 1, 2, 3, 4, 5, 6.

Check the six integrated outputs against R1–R6. Reproduce the public sample and private local import with the same runtime, review the 3D and revision evidence and update player directions. For the future finished build verify prior transfer status, use the existing release script once and compare the embedded HTML, signer and package identity.

**Acceptance** — Pass when the public story, measured control and scoped private area pass their respective requirements, the candidate preserves old saves, and the signed update matches the tested bytes with verified or submitted delivery. Record the final digest and distinguish submission, phone receipt and installation. A failed transfer stays blocked until a safe retry is possible.

## Decisions and continuation

- **Revision 4** adds the [0.14 street party checks](../tests/street-party-ui.cjs) to 4.5. The scope still uses one measured control and the same dependencies.
- **Revision 3** makes two-way controls and direct object interaction part of 4.3 and 4.5. Use the [0.13 round trip](../tests/transitions-ui.cjs) as a regression check. Preserve both the archived 0.11 baseline and newer in-progress walks.

- **Revision 1** established 43 nodes. **Revision 2** carries the phone feedback into 1.1, 2.6, 4.1–4.5, 5.2, 5.4 and 6.1 without moving IDs or dependencies. The square control replaces the previously unspecified measured control. The original effort ranges remain provisional until the first calibrated floor. The authoritative schedule contains the current status of every task and integration. The initial planning checks describe existing assets only. See the current evidence in the schedule.
- **Initial order.** Define the shared format in 1.1, freeze public expectations in 2.1 and check the private source inventory in 3.1. No confirmed blocker prevents those three tasks. Map calibration, supported private capabilities, source access and future emulator access remain provisional until their listed checks.
- **Reconcile at restart.** Compare files with this record and run `python3 -B tests/campaign-loading-tree.py`. The validator checks structure, dependency order and estimates. Run `python3 -B campaign/check.py` for the existing public reference. Treat content correctness, privacy, runtime behavior and Android delivery as separate checks.
- **Record changes.** Keep IDs stable. On a scope, schema or source revision, identify affected dependents, record replacement mappings, reopen stale checks and preserve unaffected evidence. Use planned, ready, in_progress, awaiting_verification, blocked and complete. For a blocker name the missing input and the check that clears it. Require each parent’s own passing evidence.
- **Future distribution.** Follow [the project release instructions](../AGENTS.md) for a finished playable update. Compare both version fields with the preceding release, verify the candidate, check previous delivery status and run `bash android/release.sh` once. Keep the package ID, signing identity, storage keys and WebView origin stable. This plan does not change the installed app.

## Implementation · 0.15

Revision 5 keeps the 6×2 structure. The [area contract](../campaign/area-format.md) includes the input matrix, named travel, square board, explicit clocks and the base sample crosswalk. The runtime uses one reader for compiled public and private content. Source approvals and boundary traces remain private. The earlier estimate assumed one serial implementer. The importer, map, source and Android work ran in parallel.

- [Reader and save tests](../evidence/campaign-loading/area.log), [timed and interrupted actions](../evidence/campaign-loading/timeline.log), [source review](../evidence/campaign-loading/sources.log) and [first-level exercise](../evidence/campaign-loading/sources-intro.log) verify the bounded controls. These do not cover full-book implementation.
- [The touch run](../evidence/campaign-loading/areatouch.log) includes a synthetic withheld path, a direct tap on the ladder at each end and an interrupted revision. [The 3D run](../evidence/campaign-loading/watch.log) covers both character turns, reloads at targeting and reaction prompts and a return to the same save.
- [Clean and upgraded Android profiles](../evidence/campaign-loading/android.log) passed on the candidate. The 0.15 [signed release](../evidence/campaign-loading/delivery.log) matched its game bytes and the preceding certificate. KDE Connect accepted one submission. No phone receipt or installation was verified. The host and live chat remain outside Stage 5.
