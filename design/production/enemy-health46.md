# #46 · Enemy health at a glance

[To-do list](../../TODO.md) · [Priority 4](../../ROADMAP.md#priority-4) · [Combat feedback](combat-hud.md#combat-feedback) · [Granted actions](action-economy58.md)

## Outcome and scope

During combat, a healthy enemy has a long green bar. Damage makes it shorter and moves the color through amber toward red. Healing reverses both changes. Length communicates remaining health even when the player cannot distinguish the colors. The rule applies independently of numeric labels. Keep initiative order, turn and selection marks, party health, tap targets, and the view of the room. Never create a bar by inferring a missing maximum, reading hidden units or estimating health from damage. No new game rules, combat logs, save changes or network requests.

Revision 1. Chat 3 plans, stages and verifies on the integrated 0.171 candidate with #58 v3. Chat 1 owns independent review, integration and release. This record and the private Windfall chat3 health evidence are authoritative for this proposal. Use disposable examples and local tools only. [Tracker](../../game/combat-tracker.js), [style](../../game/combat-tracker.css), [field projection](../../campaign/encounter-projection.cjs) and [board projection](../../campaign/session-desktop40.cjs) are existing interfaces. The first two are the only proposed change surfaces. Reuse the current approved units and mount lifecycle.

## Brain Tree XX

N=3, M=2. The data boundary, display and player checks each need three separate outputs. All 9 leaves and 4 integrations are expanded, 13 records in total. Decimal leaves have depth 2 and belong to the initial digit. Branches 1–3 have depth 1 and feed root at depth 0. Needs denotes blocking completions only. The executor is Chat 3 on one desktop. **Uncorrected** active minutes begin once Needs clears, medium confidence for the tracker and lower for disposable encounter setup. Execute in table order within each ready branch, combining phone checks with #47 when able. No fixed deadline. Review, test holds and release waits have unknown elapsed duration. Preserve the working baseline and pause on a coordinator or usage hold.

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | — | Pin reader and tracker inputs | Compare ten #58 v3 digests and record changed paths | Use checked-out files and prior receipt | Preserve the accepted combat strip | 2 min | complete |
| 1.2 | 1.1 | Trace both encounter formats to the cards | Document the two HP fields and omission cases for board, field and group | Follow projection to tracker mount | Avoid invented health | 2 min | complete |
| 1.3 | 1.2 | Define the public health boundary | List expected behavior for visible, anonymous, off-map, unknown and party rows | Read the host visibility filters and labels | Avoid new disclosures | 2 min | complete |
| 2.1 | 1 | Derive one bounded health fraction | Check empty, partial and full against exact proportions with invalid inputs omitted | Use the current unit in mount | Match fill to real health | 3 min | complete |
| 2.2 | 2.1 | Shade only enemy fills using the same fraction | Compare endpoint and intermediate hues and unchanged party styling | Use CSS color on the existing span | Make injury and healing legible | 3 min | complete |
| 2.3 | 2.2 | Preserve selection and label behavior | Verify no hidden or unknown health text and no off-map enemy total, with accessible party values retained | Exercise card DOM and click handling | Keep controls usable | 3 min | complete |
| 3.1 | 2 | Render a real disposable combat | Capture the mounted tracker with a visible enemy and genuine reader health | Reuse a current legal journey | Prove the player sees it | 4 min | complete |
| 3.2 | 3.1 | Check damage, healing and missing values | Compare decreasing then increasing width and color on remount and no fill for a hidden unit | Use the same mounted client and labeled boundary fixtures | Prevent stale health on turn changes | 3 min | complete |
| 3.3 | 3.1 | Inspect the live tracker at both widths | Review 320 and 390 images for readable bars, turn mark and intact actions | Use the staged assembled client, local Chromium | Fit phone screens | 4 min | complete |

| ID | Needs | Integration and acceptance | Uncorrected active minutes | Status |
|---|---|---|---|---|
| 1 | 1.1, 1.2, 1.3 | Join the pinned reader and two projection contracts to one tracker policy. Record unsupported data and reject inference. | 1 | complete |
| 2 | 2.1, 2.2, 2.3 | Verify one color and width update per known opponent while other cards, selection and disclosure remain intact. Supply a separable staged diff. | 2 | complete |
| 3 | 3.1, 3.2, 3.3 | Compare the genuine encounter to the controlled lifecycle and two screen captures. Track any unsupported transitions separately. | 2 | complete |
| root | 1, 2, 3 | Check pinned diff and evidence against the original behavior and release the isolated proposal to Chat 1 for review. Require independent acceptance before shipping. | 1 | complete |

## Schedule, evidence and handoff

Start at 1.1, then join 1 before tracker edits. Join 2 gates phone checks. Preserve the independent color patch for #47. Store hashes, fixtures, results, redacted receipt and automation observations under chat3/health. Repeat only affected checks when inputs change. Visual checks wait for the timing hold to clear. Flag any missing projections to Chat 1. Approval and publication stay outside this branch.

## Staged verification

Completion here covers the proposed 0.171 changes and their local checks. Chat 1 retains independent review, integration and release. The private Windfall handoff is in chat3/health.

* 1.1–1.3 and 1. The original #58 pickup is preserved in checkpoint.md. pins.sha256 and reader171.sha256 identify the current inputs. Both battle projections already supply witnessed HP and maximum when known. The tracker skips missing, anonymous, off-map and unplaced positioned enemies. Groups without individual values keep their existing display.
* 2.1–2.3 and 2. The isolated 46.patch and color.json verify the shared health fraction, green through amber to red, party styling, accessible labels and selection. No campaign mechanics changed.
* 3.1–3.3 and 3. cases.json and combat.json record one disposable fight rendered at 320 and 390 pixels with one injured enemy alongside four healthy enemies. off320.png and off390.png show the result. edges.json checks both directions of a health change on controlled remounts and preserves existing tap targets.
* Root. The combined proposal, per-file digests, screenshots, scope limits and automation are in receipt.md and automation.json. The isolated 46.patch precedes #47.

## Independent acceptance

Chat 1 accepted this scope in [Android 0.172](../../evidence/production/release172/receipt.md). The release includes the reviewed changes in both the game and offline reader. Earlier handoff notes describe the development stages.
