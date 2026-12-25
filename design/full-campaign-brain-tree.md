# Stage 8 · Complete campaign

[Roadmap](../ROADMAP.md) · [First area](first-area-brain-tree.md) · [Release](release-brain-tree.md) · Brain Tree 4×2 · Revision 2 · Regional preparation

**Stage prerequisite** — Stage 7 root

Start after receiving a verified first area, its supported 2014 D&D 5e rules and coverage ledger, pinned content revision, isolated private play fixtures and encounter, dialogue and return-trip traces. Reconcile their fingerprints before using them. The prerequisite applies to all local work. A blank Needs cell means no additional local blocker.

**Outcome** — Play the enabled private Curse of Strahd campaign from character creation through a supported ending on Android. Complete a second play from an upgraded save. Account for every enabled location, conditional outcome and ending. Prove that skipping a clue, withdrawing, delaying or returning changes only the facts it should.

The four branches cover the source inventory, playable region packages, persistent consequences and whole-campaign verification. This record expands 16 SMART tasks and five integrations, 21 nodes in all. The schedule remains gated. Separate local conversion work is recorded below.

## Scope and interfaces

| Requirement | Owner | Handoff and pass condition |
| --- | --- | --- |
| R1 · Complete scope | 1 | A reconciled list of stable IDs, source decisions, directed links and independent expectations. Every required feature belongs to one region or shared record. |
| R2 · Playable places | 2 | Versioned data, rule bindings and original 3D assets load through the [Stage 5 contract](campaign-loading-brain-tree.md). Square geometry, units and exits agree across exploration and combat. |
| R3 · Persistent consequences | 3 | The [Stage 6 DM](interactive-dm-brain-tree.md) and game read one committed history. Movement, witnesses, costs, deadlines and terminal states survive region changes. |
| R4 · Complete runs | 4 and root | Route traces, migrations, leak checks and Android replays cover the frozen inventory. The candidate can pass to Stage 9 with no repair to either play. |

The [campaign guide](../campaign/README.md), [review criteria](../campaign/05-review.md), [character](character-rules.md) and [encounter](encounter-rules.md) references, [interaction checks](interaction-consistency.md) and [Android procedures](../android/README.md) are available inputs. The shipped classes and encounters are a starting subset. Keep the enabled source decisions and sealed setup intact. New rules are limited to the selected campaign and supported character options. Defer other rulesets and custom hex authoring. Preserve older Bell Lane hex saves.

**Private work** — Use isolated test plays and the existing local campaign workspace. Keep source material, GM records, private scene assets, saves and full traces outside APKs and public reports. Never archive `private/`. Leave the live chat journal and phone saves untouched during tests. Publish only safe counts, synthetic examples, version identifiers and check outcomes. Use one writer per test play. At each checkpoint record the input revision, output IDs, test result and remaining blockers against the task and region.

**First regional check · W10** — From the first area, reach the next connected region, use a passage in both directions where permitted and exercise a local rule. Preserve distinct party positions and return to the same decision after reopening. This checks the package. Cross-region story consequences follow in branch 3.

## Execution schedule

**Provisional sizing** — For one implementer and one regional pass, active effort is **163–488 hours** including **23–60 hours** of integration. The first regional check accounts for **80–240 hours**. These ranges are a planning example. The campaign total is unknown. No deadline or budget was supplied. Windows are ordered work periods. Waiting for missing sources, reviews or hardware adds elapsed time separately.

Run W1–W5 once. Run W6–W10 for each region in dependency order, then W11–W15 for each region against the integrated packages. Run W16–W21 across the full campaign. Each repeated row owns a checklist keyed by region ID. Within a repeated branch, check prerequisites for that region and any shared providers. Before moving to the next branch, require every regional checklist and the combined integration to pass. Mark the row complete only when its full list passes. Keep the first region’s sample check separate from branch completion.

At W5 replace the example with the sum of fixed windows and the region-specific estimates for W6–W15. Count a shared mechanic once at its owner. Reestimate global verification from the measured route and ending matrix. Recalibrate after the first package and first consequence pass using actual review time, asset complexity and measured replay effort. Record any changed ranges and their reasons before scheduling later work. No region count or equal-sized map assumption is implied.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Reconcile the enabled source inventory | — | W1 | 6–16 | blocked | Stage 7 handoff pending. [Pinned inventory](../evidence/campaign-loading/sources-regions.log) covers all 258 source pages. |
| 1.2 | 1 | 2 | Partition the connected world | 1.1 | W2 | 6–14 | planned | [Regional graph](../evidence/campaign-loading/sources-regions.log) contains 73 candidate links. Full route authoring remains. |
| 1.3 | 1 | 2 | Measure extension work | 1.1 1.2 | W3 | 5–12 | planned | [Additional source sweep](../evidence/campaign-loading/sources-extension.log). 190 pages remain outside feature conversion. |
| 1.4 | 1 | 2 | Freeze expected routes and outcomes | 1.2 1.3 | W4 | 8–20 | planned | Five test fixtures have frozen local outcomes. They cover no campaign ending. |
| 1 | root | 1 | Approve the campaign work register | 1.1 1.2 1.3 1.4 | W5 | 4–10 | planned | Reconcile all references and disabled mechanics before promoting a region. |
| 2.1 | 2 | 2 | Complete regional profiles and placements | 1 | W6 | 8–24 | planned | [Selected profiles and interactions](../evidence/campaign-loading/sources-extension.log). |
| 2.2 | 2 | 2 | Calibrate floors and route endpoints | 1 2.1 | W7 | 10–32 | planned | Four additional spans and local boundaries are scoped. No inferred distances between named places. |
| 2.3 | 2 | 2 | Bind regional 5e mechanics | 1 2.1 | W8 | 12–40 | planned | [Supported 2014 mechanics](../campaign/area-format.md). Missing templates remain unavailable. |
| 2.4 | 2 | 2 | Produce the regional 3D presentation | 2.1 2.2 | W9 | 16–60 | planned | [Twelve-floor control](../evidence/interactive-dm/stress.log). Regional art and sound remain incomplete. |
| 2 | root | 1 | Assemble playable region packages | 2.1 2.2 2.3 2.4 | W10 | 5–12 | planned | One measured encounter and a single level profile per combined document. More binding work is required. |
| 3.1 | 3 | 2 | Move the whole party between regions | 2 | W11 | 6–16 | planned | [Linked composition and traversal](../evidence/full-campaign/regions.log) with one traveler or both. |
| 3.2 | 3 | 2 | Propagate only witnessed consequences | 2 3.1 | W12 | 8–24 | planned | [697 independently checked commands](../evidence/campaign-loading/sources-extension.log), including personal disclosure. |
| 3.3 | 3 | 2 | Keep tactical outcomes across revisits | 2 3.1 3.2 | W13 | 8–22 | planned | [Repeated visits and an earned result](../evidence/first-area/return.log). Multi-encounter persistence remains. |
| 3.4 | 3 | 2 | Resolve progression and terminal events | 3.2 3.3 | W14 | 6–18 | planned | [Local stopping choices](../evidence/campaign-loading/sources-extension.log) verified separately from level progression. |
| 3 | root | 1 | Connect the persistent campaign | 3.1 3.2 3.3 3.4 | W15 | 5–14 | planned | Cross-region timelines, campaign progression and multiple encounters remain unbound. |
| 4.1 | 4 | 2 | Close gaps in route and ending coverage | 1 3 | W16 | 12–36 | planned | Local directed edges exercised. Remaining regions and endings have no coverage. |
| 4.2 | 4 | 2 | Check privacy across the assembled game | 3 | W17 | 5–14 | planned | [Bounded disclosure review](../evidence/campaign-loading/sources-extension.log). Repeat across the complete corpus. |
| 4.3 | 4 | 2 | Travel from a new hero to an ending | 4.1 4.2 | W18 | 12–40 | planned | Requires playable region sequence and an authored ending. |
| 4.4 | 4 | 2 | Complete a campaign through an upgrade | 4.1 4.2 | W19 | 12–40 | planned | Requires the same sequence in a verified prior version. |
| 4 | root | 1 | Reconcile campaign evidence | 4.1 4.2 4.3 4.4 | W20 | 5–14 | planned | No assembled end-to-end campaign visit available. |
| root | — | 0 | Hand the completed campaign to release testing | 1 2 3 4 | W21 | 4–10 | blocked | Requires Stage 7 acceptance plus all regions, progression and complete new and upgraded campaign histories. |

### 1.1 · Reconcile the enabled source inventory

- **Specific** — Compare the Stage 7 ledger and the independent source register. Produce a versioned list of reviewed, excluded, missing and unprocessed units, including appendices and setup variants.
- **Measurable** — Recount the enabled sources from their contents and keys. Require a unique disposition for every unit and a reason for each exclusion. Record count differences and changed fingerprints.
- **Achievable** — Proposed content reviewer using the preparation checkpoints and read-only source manifest. No prerequisites.
- **Relevant** — R1 needs a denominator that includes omitted pages.
- **Time-bound** — W1, at implementation start. Allow 6–16 active hours through verification.
- **Execution** — Pin source revisions, diff the registers, reopen disputed entries and flag missing evidence before assigning work.

### 1.2 · Partition the connected world

- **Specific** — Build the region register and directed boundary table. Give every floor, route, recurring actor and unique item an owning ID and identify shared definitions.
- **Measurable** — Follow all named links in both indexes. Require a typed endpoint for every internal edge, an explicit decision on every external edge and a reachable entry or reviewed special condition for every region. Save the graph audit.
- **Achievable** — Proposed map reviewer using source keys and the Stage 7 exit table. Requires 1.1.
- **Relevant** — R1 prevents duplicate occupants and gaps at regional boundaries.
- **Time-bound** — W2, after prerequisites clear. Allow 6–14 active hours through verification.
- **Execution** — Trace references, merge aliases, group mutually dependent places and order the groups from the opening area.

### 1.3 · Measure extension work

- **Specific** — Compare each region’s creatures, spells, items, advancement, environment and presentation needs with the supported rules and asset ledger. Assign shared work to its first consumer.
- **Measurable** — Trace each requirement to a tested implementation or a gap with an owner, input and check. Count each shared gap only once. Record separate lists for rules, art, animation and audio.
- **Achievable** — Proposed rules and production reviewer using the existing 5e profile, source tracker and renderer. Requires 1.1, 1.2.
- **Relevant** — R1 exposes work that a map count alone would miss.
- **Time-bound** — W3, after prerequisites clear. Allow 5–12 active hours through verification.
- **Execution** — Inspect encounter and travel dependencies, distinguish reusable assets from new ones and estimate the remaining units per region.

### 1.4 · Freeze expected routes and outcomes

- **Specific** — Write independent cases from source evidence for each progression gate, failure, missed opportunity, approved variable setup and ending. Include initial facts, witness sets and allowed next states.
- **Measurable** — Trace backward from every ending and forward from permitted starts. Require a positive and a denied case for each conditional gate plus a disposition for impossible combinations. Save the coverage matrix.
- **Achievable** — Proposed scenario reviewer using the boundary table and original evidence in an isolated workspace. Requires 1.2, 1.3.
- **Relevant** — R1 supplies expected results independent of the future implementation.
- **Time-bound** — W4, after prerequisites clear. Allow 8–20 active hours through verification.
- **Execution** — Select representative histories, check competing triggers and unreachable branches, then freeze expectations before authoring conversions.

## 1 · Approve the campaign work register

**Integration** — Proposed campaign lead in W5. Allow 4–10 active hours including checks. Requires 1.1, 1.2, 1.3, 1.4.

Join feature counts, region IDs, dependency owners and expected results. Split oversized regional batches at reviewed boundaries and recompute the schedule with separate shared costs.

**Acceptance** — Pass when every required unit has a reviewed scope decision, a home, a test and a feasible work order. Save the signed-off register, provisional ranges and unresolved access needs. Keep affected batches blocked until their inputs arrive.

### 2.1 · Complete regional profiles and placements

- **Specific** — Produce typed local records for people, groups, objects, aliases, starting positions and known facts. Link shared entities by ID through the existing loader.
- **Measurable** — Reopen all high-impact claims and sample an ordinary entry from every layout class. Require correct citations, intact aliases, zero broken references and no duplicated unique occupants. Save the comparison.
- **Achievable** — Proposed content editor using the region register and [record format](../campaign/format.md). Requires 1.
- **Relevant** — R2 gives the DM and renderer the same starting identities.
- **Time-bound** — W6, after prerequisites clear. Allow 8–24 active hours through verification.
- **Execution** — Resolve each source key, flag generated detail, compare reverse links and expand any failed sample to the whole affected class.

### 2.2 · Calibrate floors and route endpoints

- **Specific** — For each measured floor record the square origin, axes, feet per square, elevations, connectors, movement blockers and sight boundaries. Keep unmeasured journeys in named travel.
- **Measurable** — Check reference lengths, walls, stair endpoints and a diagonal against independent expectations. Require matching costs and destinations for every measured route. A missing required scale blocks the affected use. Save a calibration report.
- **Achievable** — Proposed map developer using source legends and the Stage 5 coordinate checks. Requires 1, 2.1.
- **Relevant** — R2 keeps one square map valid across movement and initiative.
- **Time-bound** — W7, after prerequisites clear. Allow 10–32 active hours through verification.
- **Execution** — Compare prose to each map, test disputed scales against known lengths, resolve required measurements and link both permitted directions.

### 2.3 · Bind regional 5e mechanics

- **Specific** — Extend the supported 2014 5e rules for required creatures, encounter triggers, effects, spells, checks, equipment and progression. Keep reusable definitions separate from their placements.
- **Measurable** — Replay fixed rolls for normal use, boundary range, denial, interrupted reactions and depleted resources. Require expected rolls, modifiers, ownership and costs once. Record coverage by binding ID and unsupported cases.
- **Achievable** — Proposed rules engineer using the gap register, existing reducers and independently calculated outcomes. Requires 1, 2.1.
- **Relevant** — R2 ensures unfamiliar encounters have their own validated mechanics.
- **Time-bound** — W8, after prerequisites clear. Allow 12–40 active hours through verification.
- **Execution** — Implement missing definitions at the registered owner, connect each consumer, compare replay traces and block any unresolved mandatory binding.

### 2.4 · Produce the regional 3D presentation

- **Specific** — Create original scenery, actor visuals, motion and sound cues for each required scene. Bind them to stable placements and disclosure conditions. Include visual equivalents for important sounds.
- **Measurable** — Compare portrait and landscape renders to calibrated cells. Require readable party identities, visible legal targets, no cues from hidden objects and no state change from muting or skipping motion. Capture annotated test frames and the asset inventory privately.
- **Achievable** — Proposed artist and renderer developer using the existing 3D pipeline and reviewed placement data. Requires 2.1, 2.2.
- **Relevant** — R2 makes the space and immediate choices legible on a phone.
- **Time-bound** — W9, after prerequisites clear. Allow 16–60 active hours through verification.
- **Execution** — Prioritize routes and landmarks, register origin and usage for each asset, bind cues to facts and inspect controls in both orientations.

## 2 · Assemble playable region packages

**Integration** — Proposed area integrator in W10. Allow 5–12 active hours including checks. Requires 2.1, 2.2, 2.3, 2.4.

Join profiles, square floors, mechanics and visuals under the versioned loader. Execute the W10 regional check on each package with its approved neighboring entry fixture.

**Acceptance** — Pass when every region loads without a fallback, supports its declared entry and returns to a matching landing where allowed. Record the revision manifest, checksums and regional smoke tests.

### 3.1 · Move the whole party between regions

- **Specific** — Connect real regional endpoints to the travel controller. Preserve companion membership, waiting location, facing and legal party landings across interiors, exteriors and encounters.
- **Measurable** — Tap either model or label from near and far. Walk up with the joystick, stop, rotate, restart and return. Require one allowed crossing, distinct visible arrivals and no activation from ordinary steps. Record touches and state deltas.
- **Achievable** — Proposed gameplay developer using integrated packages and the interaction regression suite. Requires 2.
- **Relevant** — R3 gives comparable passages the same response in every area.
- **Time-bound** — W11, after prerequisites clear. Allow 6–16 active hours through verification.
- **Execution** — Resolve access and entry space, reserve landings, commit arrival once and test a locked, hidden, occupied and one-way boundary.

### 3.2 · Propagate only witnessed consequences

- **Specific** — Move actor histories, promises, ownership, rumors and authored clocks across unloaded areas through the existing event writer. Preserve different views for the GM, speakers and player.
- **Measurable** — Visit in both orders, miss an event and revisit after a rest. Require one scheduled effect, evidence for every disclosure and no deadline on an untimed route. Save per-view traces including an absent companion.
- **Achievable** — Proposed story developer using the Stage 6 witness filters and independent histories. Requires 2, 3.1.
- **Relevant** — R3 lets distant decisions matter without granting universal knowledge.
- **Time-bound** — W12, after prerequisites clear. Allow 8–24 active hours through verification.
- **Execution** — Bind triggers and recipients, replay before and after each deadline, test reported knowledge separately and compare restart results.

### 3.3 · Keep tactical outcomes across revisits

- **Specific** — Persist encounter participants, resources, conditions, initiative, retreats, defeated foes and advancement when regions unload. Preserve individual player control of joined party members.
- **Measurable** — Compare uninterrupted and resumed fights with a pending reaction, withdrawal, bypass, rescue and return. Require identical acting character, costs, positions and rolls, with no repeat reward or unintended respawn. Capture the encounter ledger.
- **Achievable** — Proposed combat developer using the encounter adapter, isolated saves and fixed roll sequences. Requires 2, 3.1, 3.2.
- **Relevant** — R3 ties 5e outcomes to later regional decisions.
- **Time-bound** — W13, after prerequisites clear. Allow 8–22 active hours through verification.
- **Execution** — Exercise alternate approaches, cross a boundary, unload, restore, return and compare each continuation against the reference history.

### 3.4 · Resolve progression and terminal events

- **Specific** — Connect regional milestones and failures to the global progression rules. Write terminal events with explicit conditions, precedence, allowed continuations and player-visible consequences.
- **Measurable** — Run positive, premature and conflicting conditions from the frozen matrix. Require exactly the expected next state, no premature disclosure and one terminal receipt across retries. Record all tested outcomes by opaque ID.
- **Achievable** — Proposed quest designer using the source-derived ending cases and persistent world history. Requires 3.2, 3.3.
- **Relevant** — R3 distinguishes a recoverable setback from an actual ending.
- **Time-bound** — W14, after prerequisites clear. Allow 6–18 active hours through verification.
- **Execution** — Evaluate eligible events in documented order, resolve any ambiguity with evidence, apply effects and replay after reopening.

## 3 · Connect the persistent campaign

**Integration** — Proposed world integrator in W15. Allow 5–14 active hours including checks. Requires 3.1, 3.2, 3.3, 3.4.

Join region transitions to witness history, battle results and progression. Replay boundary visits with an absent companion, a changed location and an interrupted crossing.

**Acceptance** — Pass when each integrated region agrees with its neighbors on party, clock, unique objects and next choices. Record cross-boundary comparisons and confirm invalid transitions leave state intact.

### 4.1 · Close gaps in route and ending coverage

- **Specific** — Produce a campaign-wide matrix matching executed test paths to all reviewed features, legal region boundaries, alternate routes, missed clues, failures and endings.
- **Measurable** — Compare the independent denominator with the trace IDs. Require every required case to pass, no unreachable mandatory transition and a source decision for every exception. Record reviewed, blocked and excluded counts separately.
- **Achievable** — Proposed QA lead using the frozen cases, controlled snapshots and the integrated region graph. Requires 1, 3.
- **Relevant** — R4 guards against mistaking a single successful path for complete coverage.
- **Time-bound** — W16, after prerequisites clear. Allow 12–36 active hours through verification.
- **Execution** — Probe each gate from both sides, combine histories at shared triggers, reproduce failures and repeat affected neighboring paths after fixes.

### 4.2 · Check privacy across the assembled game

- **Specific** — Build a redacted test report covering player UI, suggested replies, NPC memories, audio, geometry, logs and the distributable shell. Keep real campaign data in its local provisioning flow.
- **Measurable** — Plant synthetic secret markers, inspect every unauthorized view, unpack the test APK and scan its assets. Require zero leaks or real campaign payloads and a positive match in the permitted view. Save sanitized counts.
- **Achievable** — Proposed privacy reviewer using synthetic disclosures, package inspection and existing view tests. Requires 3.
- **Relevant** — R4 protects unrevealed outcomes even after many region visits.
- **Time-bound** — W17, after prerequisites clear. Allow 5–14 active hours through verification.
- **Execution** — Test before and after discovery, compare two actors with different knowledge, inspect failed loads and verify the APK allowlist.

### 4.3 · Travel from a new hero to an ending

- **Specific** — Produce a continuous full-game Android rehearsal starting with character creation in a fresh isolated slot. Include dialogue, travel, noncombat alternatives, tactical choices and late consequences.
- **Measurable** — Run the complete route using normal controls and reopen between sessions. Require an approved ending without state edits, skipped prerequisites or lost choices. Save the input trace, checkpoint IDs and redacted ending result.
- **Achievable** — Proposed playtest engineer using the approved package set, a clean Android profile and the reference route. Requires 4.1, 4.2.
- **Relevant** — R4 proves a new player can complete the linked game.
- **Time-bound** — W18, after prerequisites clear. Allow 12–40 active hours through verification.
- **Execution** — Provision the shell and matching private revision separately, create a party, follow the route, compare checkpoints and replay its final decision after reopening.

### 4.4 · Complete a campaign through an upgrade

- **Specific** — Prepare a second full run that begins on the accepted earlier release. Carry its isolated play through an app and content upgrade, then continue by a different legal route.
- **Measurable** — Compare the pre-upgrade checkpoint, candidate and uninterrupted control. Require the same committed facts, ownership and next decision, a supported ending without repairs and intact original data on rejected migration. Record replay and migration hashes.
- **Achievable** — Proposed migration tester using Stage 7 fixtures, disposable matching signers and a copy of the earlier revision. Requires 4.1, 4.2.
- **Relevant** — R4 protects long-running campaigns from content and schema changes.
- **Time-bound** — W19, after prerequisites clear. Allow 12–40 active hours through verification.
- **Execution** — Begin a separate run on the old build, pause during a decision, try an incompatible copy, upgrade a fresh copy successfully and play through to closure.

## 4 · Reconcile campaign evidence

**Integration** — Proposed verification lead in W20. Allow 5–14 active hours including checks. Requires 4.1, 4.2, 4.3, 4.4.

Join the coverage matrix, privacy audit and two complete histories by content and executable digest. Reopen any case tested against obsolete inputs.

**Acceptance** — Pass when every required case passes on the proposed revision, both histories finish and no player-facing leak remains. Save the evidence index with all outstanding nonblocking limitations.

## root · Hand the completed campaign to release testing

**Integration** — Proposed campaign maintainer in W21. Allow 4–10 active hours including checks. Requires 1, 2, 3, 4.

Compare the accepted region register and compiled behavior against both complete histories. Freeze the clean app shell, separate content revision, supported saves, recovery inputs and performance test routes for Stage 9.

**Acceptance** — Pass when the inventory reconciles, all regions connect, required outcomes pass and fresh and upgraded Android runs finish. Record the package identity, safe QA summary, private references and release handoff. Follow the project release process for any finished playable Android test update.

## Decisions and continuation

- **Status** — Revision 2 keeps all full-region acceptances gated and records isolated work below. All cost ranges are low-confidence planning estimates. The independent evidence below covers limited routes only.
- **Next action** — After Stage 7 acceptance, reconcile the private handoff and begin 1.1. Save the last verified unit and next batch in the campaign checkpoint. Use `python3 -B tests/remaining-trees.py` from the project root to check the plan and its stage dependencies.
- **Change control** — If a source, rule or shared asset changes, follow reverse links to reopen every consumer, including older regions. Retain earlier playable revisions until migration succeeds. Log blocked inputs with the condition for resuming. Testing an ending does not authorize revealing it.

## Independent work · 0.16

The source register connects 26 sections, 502 observations, 50 visual references and 536 keyed leads to the verified inventory. Counts describe preparation. A keyed lead may be an index entry. [Independent review](../evidence/campaign-loading/sources-extension.log) covers five bounded private visits with 62 place records, 113 directed story paths and 11 local stopping choices. One separate alternate fixture adds one outcome. Counts across distinct fixtures can include different versions of a place.

[The private review queue](../evidence/campaign-loading/sources-queue.log) accounts for every remaining unconverted page. It separates unmatched references, external mentions, partially supported mechanics and visual checks. Candidate rules and OCR corrections require source review. No automatic match activates an encounter or releases hidden information.

[The region compiler](../campaign/regions.cjs) namespaces identities, rejects incompatible rules and conflicting links, and checks prerequisites before enabling a document. A connected test trip spans five components. A combined document currently allows a single encounter and no implicit crossing duration. The private register keeps unbound rules, source gaps and long-distance travel separate. The two full campaign runs remain untested.

## Independent work · 0.18

The [region composer](../campaign/regions.cjs) now qualifies story references inside ordered NPC reactions and reader guidance. It keeps the original dialogue, condition order and board coordinates. Two regions may reuse a keeper name, local IDs and item names without sharing trust or unlocking one another’s choices.

The [public crossing test](../tests/regions-linked.cjs) combined The Floodgate with a neighboring river landing. The party crossed the boundary three times. Each keeper remembered only their own conversations. Showing the wrong bank’s key granted no trust at the floodgate. The composite replayed 45 legal board commands, cleared two encounters, recovered the crank and credited the return once. Only the traveler with the local clue could initially choose the alternative ending. The same decision survived reopening a pending choice and copying the completed play.

Run `node tests/regions.cjs` and `node tests/regions-linked.cjs` from the project root. Both passed. The compiler still accepts only one measured map per composition, up to 32 guidance rows in total and no regional clocks. This was a public in-memory test of the shared rules and save system. No private region was converted or validated, no Android package changed and the Stage 7 prerequisite and Stage 8 schedule remain unchanged.
