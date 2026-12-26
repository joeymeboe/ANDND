# Character sheets from party portraits · #48

Brain Tree XX, revision 1. Plan and execute. N = 3 and M = 2 give nine SMART leaves and four integrations including the root. All 13 appear below. Three branches separate sheet access, earned advancement and return paths.

## Player experience and scope

Tap a portrait to see that member’s full sheet immediately. Keep party controls in a portrait menu on the sheet. Show Level up once at the top for an eligible controlled character. Inspect a companion without transferring control. Back should retrace the actual path.

Use the projected view, including v.actor, v.sheet, v.companion.sheet, v.actions and v.advance. Preserve the order-only menu if the other sheet was omitted for size. Resolve growth through the same choice ID and stamp used by All actions. Equipment uses the existing inventory disclosure until [#57](inventory57.md). A separate expedition interface is outside the current build per the module list.

The starting point is [the priority list](../../TODO.md#priority-2), the 0.170 client assembled in memory by game/build.cjs and the existing reader contract. Chat 2 owns these controls, a disposable browser fixture in tests/windfall48.cjs and evidence below. Chat 1 owns independent acceptance, shared approvals and release. Use synthetic records in the actual UI, no services, player data, changes to rules, save formats or retired clients. Preserve local and connected use.

## Execution schedule

Needs lists blocking work only. Reader sources and shared UI are reference inputs. Run leaves by ID, integrating after each group, then the root. Timing is **uncorrected** active minutes per row on one executor from the point all needs pass. No fixed deadline. Calendar duration also depends on the shared pause condition and external review, both unestimated. Each measurement goes in the evidence section by task ID.

| ID | Parent | Depth | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | — | Trace the shipped HUD and reader to the owner of each visible sheet. | Record the active slot and companion source for both party orders and the omission case. | Chat 2 with build.cjs and session-desktop40.cjs, after listed needs | Establish who can be inspected. | On pickup, 1–2 min | Trace projected fields, compare menus and record fallback. | complete |
| 1.2 | 1 | 2 | 1.1 | Route portrait taps in ObjectSession to the requested sheet. | Tap each role in the game. See one full sheet, no intermediary button, no choice sent. Save the assertion. | Chat 2 with HUD and SessionUI, after listed needs | Remove the second sheet tap. | On prerequisites, 3–5 min | Use current member index, dismiss the HUD, open the projected member. | complete |
| 1.3 | 1 | 2 | 1.2 | Retain projected party orders in the portrait menu on the sheet. | Record visible switch and travel counts, check no duplicate group and orders remain on missing sheet. | Chat 2 with existing order indices, after listed needs | Preserve intentional control switches. | On prerequisites, 2–4 min | Filter orders once, render them with the same IDs, check missing data. | complete |
| 2.1 | 2 | 2 | 1 | Find an eligible advance from the active view. | Assert a single active grant with draft is actionable. Absent, blocked, duplicate or peer views show zero buttons. | Chat 2 with reader and growth controls, after listed needs | Prevent mistaken or stale offers. | On prerequisites, 2–4 min | Inspect conditions, guard the shared route and test counterexamples. | complete |
| 2.2 | 2 | 2 | 2.1 | Show Level up on the portrait menu and journal sheet using the same control. | Count one action per eligible page. Verify both open GrowthEditor for the named character. | Chat 2 with sheet renderer, after listed needs | Make earned levels discoverable. | On prerequisites, 2–3 min | Bind current index, compare labels and inspect the editor. | complete |
| 2.3 | 2 | 2 | 2.2 | Submit only an approved level choice through the existing request. | Capture one request in a disposable session. Verify stamp, ID, actor and accepted next level against local growth rules. | Chat 2 with Characters and GrowthEditor, after listed needs | Keep awards authoritative. | On prerequisites, 3–5 min | Preview, accept and render a refreshed view with the offer spent. | complete |
| 3.1 | 3 | 2 | 2 | Restore the correct sheet or action list on editor exit. | Back out of review and editing. Assert original page and no submission. | Chat 2 with campaign navigation stack, after listed needs | Protect uncommitted choices. | On prerequisites, 2–4 min | Retain the origin, test cancellation and the normal All actions route. | complete |
| 3.2 | 3 | 2 | 3.1 | Keep the original actor and Back path across nested sheet entry points. | Check peer inspection, Journal, inventory and HUD return without an implicit switch. Record the path. | Chat 2 with CampaignApp Back, after listed needs | Make navigation reversible. | On prerequisites, 3–5 min | Traverse direct and nested links and compare actor and destination. | complete |
| 3.3 | 3 | 2 | 3.2 | Inspect the shared portrait menu and sheet at phone scale. | Capture 320 and 390 px in the game. Verify legible labels, accessible buttons and no horizontal overflow. | Chat 2 with offline Chromium and Playwright, after listed needs | Ensure phone usability. | On prerequisites, 2–4 min | Measure bounds, inspect both screenshots, repair any clipping. | complete |

## Integration

| ID | Parent | Depth | Needs | Inputs and method | Result and required evidence | Owner | Active min | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | root | 1 | 1.1, 1.2, 1.3 | Join role mapping, portrait and orders on the room HUD. | Both sheets open directly. Missing data retains real orders. Record routing checks. | Chat 2 | 1–2 | complete |
| 2 | root | 1 | 2.1, 2.2, 2.3 | Exercise the shared eligible button through a full level change. | One validated change for the owner and no level action on the other sheet. Record request comparison. | Chat 2 | 1–2 | complete |
| 3 | root | 1 | 3.1, 3.2, 3.3 | Combine Back and visual checks with the same browser sessions. | Both widths retrace the correct path without a changed actor. Save screenshot findings. | Chat 2 | 1–2 | complete |
| root | — | 0 | 1, 2, 3 | Review all three results against #48 in the assembled game. | Direct full sheets, reversible navigation and authorized growth all pass together. Handoff with limits for independent review. | Chat 2 | 1–2 | complete |

## Decisions, evidence and continuation

Revision 1 expands every task before implementation. The combined check is ready for Chat 1. See the evidence below. Reopen dependent results on relevant changes. Automation uses windfall task 48.<node>.


### Implementation and evidence

- **1.1–1.3 and 1** · The shipped module list uses [ObjectSession](../../game/object-session.js) and [CampaignUI](../../game/session-ui.js) for both campaigns. The active index is 0 regardless of party role. Index 1 uses the projected companion. Reading session-desktop40.cjs confirmed that the host may omit this sheet or conceal the member. A visible member without a sheet keeps the order menu. The HUD omits a concealed member. No alternate shipped sheet was found. Shared order filtering keeps specific travel controls ahead of the old group action. The focused order check and both role journeys passed.
- **2.1–2.3 and 2** · [windfall48.cjs](../../tests/windfall48.cjs) uses a generated party, real preparation decisions and the worker. Level up appeared once on the portrait sheet and once on the journal path, absent before earning and for the other member. At each width the confirmed choice matched the active ID, stamp and level. The actor advanced from 1 to 2, the other member stayed at 1, and the revision and request count each grew by one. The original offer disappeared. The separate `--guards` pass refused eleven invalid projections including duplicates, mismatch and zero HP.
- **3.1–3.3 and 3** · 320 px hero and 390 px controlled companion passed. Tapping either portrait opened the full sheet. Nested companion, Back from review, Cancel, Journal and All actions returned to the expected origin without extra requests. An explicit Control changed actor. Both widths passed horizontal bounds and the 44 px header button minimum. Inspected the four private captures named 48-sheet and 48-companion by width. Name, status, Level up and travel actions fit at both widths. The inventory row will change under #57.
- **Root** · Tested in the assembled game with the approved packaged 0.170 worker via `WINDFALL_READER170=1 node tests/windfall48.cjs` during a concurrent source pin change. A fresh client worker is the default. No physical device, live connection or release. The omitted-sheet fallback was source-checked. Shared acceptance and any migration of the old intermediate-popup assertions in room-object-menu.cjs remain with Chat 1.

**Integrated rerun** · After the shared reader update, both widths passed in the current assembled UI with its freshly built worker. The small initial reply additionally omitted the companion sheet in the harness only. The portrait still exposed Control without creating an active inventory or sending an order. The next complete response restored the full peer sheet. Screenshots now include the #57 header. This supersedes the earlier worker qualification and fallback limitation.

**Shared header follow-up** · #57 keeps Back visible when scrolling the sheet, returns from comparison and appearance to the same sheet, and uses a compact owner-labeled inventory. Both updated sheet captures in the #57 set were visually inspected. The earlier #48 images show the level controls before the sticky header adjustment.

## Android 0.171

Chat 1 accepted the integrated result after reviewing the implementation, phone captures and save checks. [Publication and limits](../../evidence/production/release171/receipt.md) supersede the release status in the branch handoff.
