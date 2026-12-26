# #47 · Optional enemy HP numbers

[To-do list](../../TODO.md) · [Priority 4](../../ROADMAP.md#priority-4) · [Enemy bars](enemy-health46.md) · [Optional rules](optional-rules.md) · [Combat feedback](combat-hud.md#combat-feedback)

## Outcome and scope

A player can opt one campaign into **Show enemy HP numbers** from Optional rules. The choice belongs to both party members. Leave every old and new campaign off unless explicitly selected. Show current and maximum HP alongside the colored bar for known opponents only. Keep the full name and optionally the exact HP in the card's accessible name. Unchecked cards still communicate health by length and color. Do not put opponent totals or AC in results, details or the Game Log. Preserve party displays, gameplay outcomes, committed preferences, read-only decisions and legacy saves.

Revision 1. Chat 3 owns the private Windfall chat3 health proposal and evidence for Chat 1's review. Keep approved #58 v3 and the #46 bar baseline. Existing [preference catalog](../../game/optional-rules.js), [menu](../../game/optional-rules-ui.js), [session](../../game/session-ui.js), [per-campaign store](../../campaign/session-rule-preferences.cjs), [offline validation](../../campaign/offline/sync/engine.cjs) and [tracker](../../game/combat-tracker.js) define the interfaces. Extend the shared catalog using the existing v1 sparse representation. Consume only the committed view. No separate local preference or inferred effect, live provider, user data, host service, gameplay change or shared runtime writes. Preserve the requirement that the coordinated host and client both understand a newly enabled key. Integration and publication belong to Chat 1.

## Brain Tree XX

N=3, M=2. The campaign switch, initiative display and gameplay proof each have three outputs. Expansion covers 9 SMART leaves and 4 integrations, 13 entries. Leaves have depth 2 and the first digit identifies their parent. Branches 1, 2 and 3 sit at depth 1 under root at depth 0. Needs are blocking completion links. Chat 3 executes in dependency order on the shared desktop using a private overlay. **Uncorrected** active minutes start when prerequisites clear. Medium confidence in the existing preference path, lower for phone fit and offline proof. No deadline supplied. Review and release waits are external and unestimated. Check timing, pause and usage holds before starting a new stage.

| ID | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | — | Trace creation, edit, persistence and offline ownership | Identify the v1 key path and existing write guards for each | Read creator, menu, session and sync consumers | Retain one choice per campaign | 2 min | complete |
| 1.2 | 1.1 | Register Show enemy HP numbers in Optional rules | Check one entry, omitted default, true round-trip and malformed rejection | Append a strict boolean to the catalog | Protect existing saves | 3 min | complete |
| 1.3 | 1.2 | Test committed campaign isolation | Reopen A enabled and B default, then reset A and verify the other values and revisions | Use disposable provider-free preference stores and sync checks | Prevent leaking settings across campaigns | 4 min | complete |
| 2.1 | 1, #46.2 | Read the current committed preference at mount | Verify absent, invalid and false cannot show totals. An explicit true must show them on a visible bar | Use a normalized versioned view, never a menu draft | Avoid stale preference state | 3 min | complete |
| 2.2 | 2.1 | Add a legible current / maximum label beside each eligible bar | Check exact pair and accessible name without clipping or duplicate labels | Use the existing tracker and stylesheet | Keep numeric and color cues together | 4 min | complete |
| 2.3 | 2.2 | Isolate statistics to eligible cards | Verify anonymous, unknown, off-map and party exceptions and unchanged results and log detail | Reuse projection and feedback fixtures | Respect hidden information | 3 min | complete |
| 3.1 | 2 | Exercise actual Optional rules controls | Check default, Back discard, Apply once, reset and decision lock on disposable views | Use the assembled menu and existing save interface | Confirm deliberate opt-in | 4 min | complete |
| 3.2 | 2 | Check combat and reopen behavior | Compare committed off and on states for the same reader encounter and unchanged bars and actions | Reuse #46's real encounter, inspect a representative recorded result | Verify integration through gameplay | 4 min | complete |
| 3.3 | 3.1, 3.2 | Inspect 320 and 390 views | Review actual staged screenshots at both widths and measure crowded order and long totals | Use Chromium offline and marked stress fixtures | Protect readable, tappable cards on phones | 4 min | complete |

| ID | Needs | Integration and acceptance | Uncorrected active minutes | Status |
|---|---|---|---|---|
| 1 | 1.1, 1.2, 1.3 | Verify one stored sparse key, preserved prior schema and owner, two campaign results, no derived combat effects. Pass the exact preference to tracker work. | 2 | complete |
| 2 | 2.1, 2.2, 2.3 | Join the opt-in label to the #46 display and check default output, role, visibility and result boundaries. Record the isolated diff. | 2 | complete |
| 3 | 3.1, 3.2, 3.3 | Compare the saved choice, actual display, cold state and screenshots. Preserve any limits to offline or legacy proof separately. | 2 | complete |
| root | 1, 2, 3 | Match the authorized file list, hashes and visual evidence. Give Chat 1 the precise patch order, checks and remaining review requirements before integration. | 1 | complete |

## Schedule, evidence and handoff

Begin with 1.1 after the #46 proposal is staged. Use its accepted local branch 2 for the UI join, then reuse one assembled pass for both screen sizes. If a host format blocks persistence, hold that path and report it before requesting broader changes. Keep patches, test inputs, results, screenshots and automation by task under chat3/health. Refresh only changed boundaries. This plan records verified staged work separately from shared integration, signed release and phone delivery.

## Staged verification

Completion here covers the proposed 0.171 changes and their local checks. Chat 1 retains independent review, the existing offline reader digest update, integration and release. The private Windfall handoff is in chat3/health.

* 1.1–1.3 and 1. current-prefs.json verifies a sparse, default-off showEnemyHp preference, two distinct disposable campaigns, stale update refusals, cold restore and reset on the current reader. Existing settings and gameplay snapshots stay intact.
* 2.1–2.3 and 2. The incremental 47.patch follows #46. edges.json checks old views, annotations, omitted and invalid values, unknown health, selection and large totals. cases.json and combat.json compare the same actions and combat result with the setting off and on. Exact enemy totals stay on eligible cards.
* 3.1–3.3 and 3. menu.json, combat.json and the setting, off and on captures at 320 and 390 pixels cover deliberate opt-in, return, saved state, readable cards and accessible controls. The current result, details and Game Log match in the 320-pixel comparison.
* Root. receipt.md and automation.json record patch order, pins, compatibility and remaining review. Update the host and offline reader together before enabling the new key.

## Independent acceptance

Chat 1 accepted this scope in [Android 0.172](../../evidence/production/release172/receipt.md). The release includes the reviewed changes in both the game and offline reader. Earlier handoff notes describe the development stages.
