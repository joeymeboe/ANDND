# 26 · Animated 3D dice and shake-to-roll

[Priority 3](../../TODO.md) · [Roadmap #26](../../ROADMAP.md#priority-3) · Brain Tree XX · Revision 1 · Accepted

**Player outcome.** At an eligible roll prompt, tap Roll or shake once. See one die or a group tumble, settle on the actual faces and show the final total. A lingering shake must never roll the next prompt.

**Shape.** N = 3, M = 2. Three branches separate trustworthy results, 3D presentation and phone input. Two levels keep each check tied to one deliverable. All 9 leaf plans and 4 integrations are expanded, including the root. 13 nodes total.

## Starting point and decisions

[House events](../../campaign/dm-house-events43.cjs) generate dice on the host. [Dice fixtures](../../tests/dm-dice.cjs) cover earlier checks. Use [session UI](../../game/session-ui.js), [orbit rendering](../../game/room-orbit.js), the [animation plan](animation-engine.md) and [Android activity](../../android/src/io/joey/briarwick/MainActivity.java) as references. None proves motion input or a player-controlled roll prompt.

**Proposed contract.** The host offers one visible prompt bound to play, actor, revision and choice. A tap and a shake use one submission path. Only the confirmed host outcome supplies authorized faces, grouping, kept dice, modifiers and total. Preserve hidden rolls, automatic effects and the original random sequence. Shake is optional and foreground-only. The artistic style remains open. A missing sensor or graphics context must still permit tapping and reading the result.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate** · 25–48 active person-hours including 4–8 for integration. Low confidence. One executor working continuously would use 25–48 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Prompt inventory | — | W01 | 1–2 | checked |
| 1.2 | 1 | 2 | One-use submission | 1.1 | W02 | 3–5 | checked |
| 1.3 | 1 | 2 | Public result record | 1.1 | W03 | 2–4 | checked |
| 1 | root | 1 | Verified roll receipt | 1.1 1.2 1.3 | W04 | 1–2 | checked |
| 2.1 | 2 | 2 | Original dice geometry | 1.3 | W05 | 3–6 | checked |
| 2.2 | 2 | 2 | Grouped animation | 2.1 1 | W06 | 4–8 | checked |
| 2.3 | 2 | 2 | Accessible result | 1 | W07 | 2–4 | checked |
| 2 | root | 1 | Result presentation | 2.1 2.2 2.3 | W08 | 1–2 | checked |
| 3.1 | 3 | 2 | Motion detector | 1 | W09 | 2–4 | checked |
| 3.2 | 3 | 2 | Tap and shake arbitration | 3.1 1 | W10 | 2–4 | checked |
| 3.3 | 3 | 2 | Recovery journey | 3.2 2 | W11 | 2–3 | checked |
| 3 | root | 1 | Authorized motion journey | 3.1 3.2 3.3 | W12 | 1–2 | checked |
| root | — | 0 | Accept animated rolls | 1 2 3 | W13 | 1–2 | checked |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/animated-dice/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Authorize a roll

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Map current checks, saves, damage and automatic rolls to prompt or display-only paths. | Trace one single, grouped and hidden example. Save a table with exactly one owner per random draw and no hidden prompt. | Rules lead using host events at kickoff. | Prevents introducing extra rolls. | W01 at kickoff, 1–2 h. | Trace offer to result, identify missing faces and choose the first eligible check. |
| 1.2 | Bind one pending prompt and its acknowledgment to the existing host action. | Race duplicate submissions, cancellation and stale replies. Save ledger deltas showing one accepted cost and draw sequence, zero on refusal. | Host owner with [journal](../../campaign/session-journal40.cjs) after 1.1. | One gesture resolves at most one roll. | W02 after 1.1, 3–5 h. | Issue an opaque choice, verify it on commit and reuse the original receipt on retry. |
| 1.3 | Project ordered die sizes, faces, groups and permitted breakdown from the original resolution. | Compare disclosed values with deterministic single, mixed and keep-high examples. Save redacted packets with equal totals and zero concealed fields. | Host owner using [check rules](../../game/dm-rules.js) after 1.1. | The displayed result must be true. | W03 after 1.1, 2–4 h. | Inventory supported dice, retain visible rerolls and omit undisclosed modifiers or use the authorized text fallback. |

### 2 · Show the dice

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Build reusable numbered meshes and final orientations for each supported die. | For every declared face project the settled mesh. Require the indicated face to match the recorded value, including the d4 reading convention. Save contact sheets. | Graphics owner using the existing renderer after 1.3. | Makes single results legible. | W05 after 1.3, 3–6 h. | Define face maps, central pivots and stable camera framing. Flag unsupported shapes for text. |
| 2.2 | Animate gravity, rotation, tray contact and settling for single and grouped results. | Use seeded poses through the supported group limit. Require each die once, no final overlap or clipping and matching group totals. Save selected frames. | Graphics owner with receipt stream after 2.1 and 1. | Groups must remain auditable. | W06 after 2.1 and 1, 4–8 h. | Lay out a bounded tray, resolve contacts, settle to the supplied orientation and paginate large pools without rerolling. |
| 2.3 | Present prompt, breakdown, Skip and text-only fallback at both phone widths. | At 320 and 390 px test reduced motion, context loss and Skip. Record one readable result announcement with no second command. | UI owner with display preferences after 1. | Motion must never block play. | W07 after 1, 2–4 h. | Reserve space, expose the total and kept values as text and restore focus after dismissal. |

### 3 · Gate motion and taps

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Deliver a lifecycle-bound sensor adapter with an arming flag, threshold and return-to-rest rule. | Replay quiet, walking, deliberate shake and sustained motion traces. Require zero idle triggers and one per armed burst. Save thresholds and event counts. | Android owner using synthetic traces after 1. | Avoids accidental repeats. | W09 after 1, 2–4 h. | Provisional sensitivity. Calibrate against labeled traces before enabling, expose events only to a visible prompt and unregister on pause. |
| 3.2 | Connect both inputs to one prompt lock and one host choice. | Race tap and shake, delayed replies and an immediate next prompt. Log one send per accepted prompt and zero carryover until rest. | Client owner with session controls after 3.1 and 1. | Prevents duplicate costs. | W10 after 3.1 and 1, 2–4 h. | Lock before dispatch, ignore old callbacks, reconcile timeouts and rearm only from a fresh offer after stillness. |
| 3.3 | Exercise foreground changes, unavailable hardware and a reconnect during settling. | Record no sensor listener outside the prompt, no stale animation on actor switch and a working tap fallback. Compare final host history. | QA using a disposable Android harness after 3.2 and 2. | Keeps a roll recoverable. | W11 after 3.2 and 2, 2–3 h. | Suspend before and after submission, restore canonical status, dismiss and inspect the next prompt. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Host lead · W04 · 1–2 h | Join choice and outcome by committed event. Produce a replayable sample stream. | Compare tap, retransmission and reload. Require one history change and identical reported faces. Save stream counts. |
| 2 | Client lead · W08 · 1–2 h | Feed the same receipts to animated and reduced-motion views. | Capture a single and mixed roll at both widths. Require matching faces and totals, stable scenery and no repeated draw. |
| 3 | Android lead · W12 · 1–2 h | Join detector, lock and presentation into one phone-sized flow. | Replay a burst during Back, pause and a second prompt. Save listener and dispatch traces showing no stray commands. |
| root | Coordinator · W13 · 1–2 h | Compare single and grouped rolls through both inputs against the unanimated host baseline. | Accept only matching results, costs and random cursors, one trigger per prompt, safe fallback and no disclosure. Retain a short public comparison. |

## Automation and continuation

Use `animated-dice` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.3, 1 | Trace random draws | Compare prompt receipts to ledger events. Review visibility manually. |
| 2.1–2.3, 2 | Inspect every face | Render seeded contact sheets and flag clipping. Review readability and style. |
| 3.1–3.3, 3, root | Repeat gesture races | Replay motion traces with lifecycle markers. Keep a human comfort check. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

[0.62 review](../../evidence/production/spells/overnight/release62.md). 13/13 accepted. [Matched comparisons](../../evidence/production/spells/overnight/roll-final/receipt.md) covered both input methods on single and grouped outcomes against ordinary confirmation. Physical shake sensitivity has not been measured.
