# Buffs cast outside combat

[Priority 4 · #34](../../TODO.md#priority-4) · [Requirements](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · In progress

An eligible timed buff cast during exploration works immediately without counting down. Completing a short or long rest ends the extended effect. First combat starts the full ordinary duration once. Its timer continues after combat, including subsequent encounters. Only a fresh eligible cast outside combat renews the extension.

**Existing inputs.** [Existing menu](optional-rules.md#rule-catalog), [timed state and combat conversion](../../campaign/dm-house-lifecycle43.cjs), [battle setup](../../campaign/dm-house-battle43.cjs), [rest resolution](../../campaign/session-rest43.cjs) and [casting](../../campaign/session-powers43.cjs).

**Proposed contract.** For each qualifying instance retain its normal duration and phase, either waiting for combat or already counting. Track actual source, owner, recipients and concentration separately. Never represent an unlimited wait by a giant countdown. Preserve slot, material, casting-time, stacking, dispel and concentration rules. Proposed policy for 1.1 review applies only to new casts, leaves ordinary running timers alone and treats an interrupted rest according to actual completion. [#33](quick-rituals.md) owns ritual casting time. When both rules are on, enter the waiting phase only after the ritual succeeds. A failed ritual starts no timer.

**Activation boundary.** [Optional rules](optional-rules.md) currently stores a preference only. Bind gameplay to an explicitly enabled, versioned campaign rule. Preserve previous histories and the disabled path. Resolve older saved preferences before enabling effects. Existing preferences alone do not authorize a retroactive change.

**First acceptance case.** Use [Longstrider](../../campaign/session-powers43.cjs) on a disposable party member. Explore for 61 game minutes without resting and keep the speed bonus. Enter combat with the full hour. After 10 minutes of combined combat and travel, a second encounter must start with 50 minutes left. In an alternate branch finish a short rest before combat and observe no bonus. Repeat with the rule off and require the ordinary one-hour expiry.

## Schedule

N = 2 and M = 2. The first branch delivers correct exploration lifetimes and the second delivers continuous combat timing. Each separates two independently checkable outputs. All four leaves and three integrations are expanded. Needs lists blocking completions. Linked references are available inputs.

| ID | Parent | Depth | Output | Needs | Window | Hours | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Eligibility inventory | — | W01 | 3–6 | checked |
| 1.2 | 1 | 2 | Exploration clock | 1.1 | W02 | 5–9 | checked |
| 1 | root | 1 | Correct exploration lifetimes | 1.1, 1.2 | W03 | 2–4 | checked |
| 2.1 | 2 | 2 | First combat clock | 1 | W04 | 5–10 | checked |
| 2.2 | 2 | 2 | Save and display | 2.1 | W05 | 4–7 | checked |
| 2 | root | 1 | Continuous combat timing | 2.1, 2.2 | W06 | 2–4 | checked |
| root | — | 0 | Extended buffs accepted | 1, 2 | W07 | 2–4 | checked |

**Uncorrected estimate** of 23–44 active person-hours including integration and verification. Low confidence. Proposed roles share one serial schedule. Each window starts when its dependencies and owner are available and closes within its listed active hours. No deadline or budget supplied. Track access, review and environment waits separately. Elapsed duration depends on those waits and staffing.

## SMART tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Classify timed beneficial effects by real handler and casting context for extendedBuffs. | Cover ritual, slot, spell in combat, instantaneous, hostile, permanent and ambiguous effects. Require evidence for each included handler and explicit holds for ambiguities. Save matrix. | Spell owner uses existing cast and buff definitions. Resolve interrupted rests, toggles and preexisting instances with the rules owner. | Prevents every timed status being extended indiscriminately. | W01 after kickoff | Trace receipts to effect creation, define ordinary duration and settle precedence. |
| 1.2 | Implement the waiting phase and earlier termination on valid removal or rest. | Advance past ordinary duration, cancel a rest, finish each rest type, lose concentration and recast. Require immediate effect, no passive depletion while waiting and one removal at the approved boundary. Save event diffs. | Session owner uses 1.1 and the authoritative lifecycle. | Preserves the rest and concentration limits. | W02 after 1.1 | Mark new instances, bypass ordinary decrement only while waiting and process removal events. |
| 2.1 | Convert each waiting instance once before the first valid combat tick and export exact remainder afterward. | For a known duration compare zero, one and several rounds, retreat, elapsed exploration and another battle. Require no reset, lost round or doubled time. Save a time ledger through expiry. | Encounter owner uses branch 1 plus battle entry and exit adapters. | Gives the full duration once across multiple fights. | W04 after 1 | Use existing unit conversions, pin transition to accepted entry and transfer remaining time back to the host. |
| 2.2 | Expose the waiting or remaining duration and restore it without duplicating costs or grants. | Cold restore immediately before combat, midfight and after exit. Require matching effects, resources and displayed duration with no replayed cast. Compare a prior save. Save redacted snapshots. | Client and session owners uses 2.1 and the existing character sheet. | Makes timing predictable through interruption. | W05 after 2.1 | Version the saved phase, rebuild displays from state and reject impossible transitions. |

## Integration checks

Each owner combines the scheduled children after their evidence passes. Record the revision, comparison and exceptions before acceptance. Root review is independent.

| ID | Proposed owner | Window | Method and output | Pass condition and evidence |
|---|---|---|---|---|
| 1 | Spell lead | W03 | Apply the eligibility matrix to both ritual and slotted exploration fixtures. | Only qualifying new casts wait and both rest types remove them correctly. Save the joined trace. |
| 2 | Session lead | W06 | Join the first-entry conversion to displayed and restored remainders. | The second encounter resumes the remaining time. Only a new exploration cast waits again. Record round-trip clock values. |
| root | Reviewer | W07 | Run enabled and disabled disposable journeys including rest, concentration replacement, combat and restore. | All phase changes match the decision matrix with ordinary costs intact. Record eligible modes and held exceptions. |

## Automation opportunities

- **1.1** Inventory handlers with timed fields and flag unclassified rows.
- **1.2** Generate clock and rest boundary traces.
- **1** Pair ritual and slot cases by effect type.
- **2.1** Compare each timer against one elapsed-time reference.
- **2.2** Replay the same sequence from three checkpoints.
- **2** Detect countdown resets across boundaries.
- **root** Compare action, resource and duration differences.

**Planning check.** The coordinator uses the Brain Tree shape helper and a shared check of SMART fields, dependencies, integration windows and local links.

## Handoff

[Overnight review](../../evidence/production/spells/overnight/buffs/receipt.md). [Final review](../../evidence/production/spells/overnight/buffs-final/receipt.md). 7/7 checks accepted. Both timers survived two combat exits and cold restores. Overlapping aid expired once per grant. The board shows time remaining.
