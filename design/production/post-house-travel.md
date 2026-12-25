# Travel and progression beyond Death House

[Priority 5 · #11](../../TODO.md#priority-5) · [Requirements](../../ROADMAP.md#priority-5) · Historical scope review

**Implemented in 0.155.** The approved scope is the actual earned exit into the Village of Barovia. [Upgrade 11](world75.md) supersedes this proposal for execution and maps the earlier work to its verified branches. Neither historical crossing becomes a regional route. The new one-way handoff preserves the completed House and its awards. [Results](../../evidence/production/world75/receipt.md). The original proposal and prior holds below are kept for reference.

Prepare both departure decisions for Joey’s scope review. After approval only, carry the party into the agreed next playable area and verify earned progression and return behavior. This is the connection between the local campaign and regional systems. The full region compiler remains under the existing [regional plan](22.md).

**Existing inputs.** [House progression](death-house/progression.md), [region importer](../../campaign/production-world.md), [public crossing controls](../../tests/production-world-import.cjs), [route example](../../tests/regions-linked.cjs) and [transition handoff](../../tests/expedition-handoff.cjs). Prior route experiments grant no campaign travel.

**Proposed contract.** Keep the two exits distinct. A transition binds current actor, party, story state, source and destination revisions, route direction, clock cost and explicit access grant to one committed operation. Persist only witnessed knowledge. Import approved endpoints through the existing region interface. Preserve unrelated regional objectives, prior consequences and room state. No new region authoring or blanket travel permission.

**Scope gate.** Only 1.1 can proceed before Joey reviews scope. The 1.2 through root allowances are provisional for one neighboring area. Re-estimate after approval or missing destination evidence. Waiting for approval has no estimated duration.

**First acceptance case.** Prepare two independent dispositions before implementation. Once authorized, use the last eligible pre-exit state to compare an interrupted crossing and a continuous one. If the other exit is held, attempting it must leave the play unchanged and reveal no destination. If both are approved, exercise both and test a stale route separately.

## Schedule

N = 2 and M = 2. The first branch delivers a reviewed departure boundary and the second delivers persistent regional journeys. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Exit scope brief | — | W01 | 3–6 | checked |
| 1.2 | 1 | 2 | Endpoint grants | 1.1 | W02 | 5–12 | planned |
| 1 | root | 1 | A reviewed departure boundary | 1.1, 1.2 | W03 | 2–4 | planned |
| 2.1 | 2 | 2 | Transition and recovery | 1 | W04 | 8–18 | planned |
| 2.2 | 2 | 2 | Progression continuity | 2.1 | W05 | 6–14 | planned |
| 2 | root | 1 | Persistent regional journeys | 2.1, 2.2 | W06 | 3–6 | planned |
| root | — | 0 | Approved onward play | 1, 2 | W07 | 3–6 | planned |

**Uncorrected estimate** of 30–66 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Prepare a spoiler-safe review of both exits and the next progression boundary, with restricted details in a private annex. | Record two independent rows with prerequisite, destination readiness, return rule, party constraints and advancement trigger or explicit gap. Save a decision sheet. | Campaign owner uses existing House and regional records. | Gives Joey the intended scope decision before access changes. | W01 after kickoff | Compare prior route records, identify the smallest playable destination and present options without enabling links. |
| 1.2 | After scope approval bind approved endpoints, allowed direction, party arrival positions and denied states to source records. | For both rows require an explicit grant or reason to stay closed. Alter the source revision, endpoint or story prerequisite and require denial with no disclosure. Save private receipts. | Region owner uses 1.1, Joey’s scope decision and approved regional inputs. Provisional until those arrive. | Prevents a reference or reverse edge becoming an unauthorized exit. | W02 after 1.1 | Check each decision, verify arrival and return conditions, issue only reviewed transition data. |
| 2.1 | Commit accepted travel through the ordinary journal and resume in the approved location. | Compare continuous play with a dropped reply, repeated request, split party and restart. Require one authorized crossing, exact clock cost and no lost member, equipment or quest state. Save state differences. | Session owner uses branch 1 and existing region importer. | Makes crossing reversible only where permitted and durable on restart. | W04 after 1 | Validate party, capture prior state, transfer atomically and restore at the admitted endpoint. |
| 2.2 | Resolve approved awards and level choices across departure, arrival and any permitted return. | Cross before and after the agreed trigger, revisit and reopen. Require exactly the authorized award once per eligible member, ordinary level choices and no XP substitution for milestones. Save award history. | Progression owner uses 2.1 and existing progression rules. Hold unsupported levels until approved handlers exist. | Prevents farming or losing progress at region boundaries. | W05 after 2.1 | Evaluate story triggers, carry pending choices, apply one authorized award and compare resumed results. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Region lead | W03 | Join both decisions and authorized imports to the source and destination manifests. | All approved routes resolve and held routes remain unavailable. At least one permitted destination is required for a playable result. Save a signed scope reference. |
| 2 | Session lead | W06 | Join transitions and progression through a disposable departure and return or a justified refusal. | Party, time, story state and awards match the manual reference. Save before and after digests. |
| root | Independent reviewer | W07 | Exercise both exit dispositions from the assembled client with approved data. | Require a playable departure, correct controls on arrival, faithful return restrictions and persistent advancement. Record a redacted result per exit. If no exit is approved, leave acceptance held. |

## Automation opportunities

- **1.1** Collect endpoint revision differences for review.
- **1.2** Compare endpoint and reverse references against grants.
- **1** Report mismatched or absent endpoint pairs.
- **2.1** Replay interrupted crossings from disposable snapshots.
- **2.2** Check award keys across route permutations.
- **2** Compare the same journey across resume points.
- **root** Join scope decisions to crossing and award receipts.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/departures/receipt.md). 1/7 checks accepted. Both regional departures stay closed. The two historical route pairs were internal. Destination and return grants remain open.
