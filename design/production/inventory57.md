# Compact inventory and party transfers · #57

Brain Tree XX, revision 1. Plan and execute. N = 3 and M = 2 give nine SMART leaves and four integrations including the root. All 13 appear below. Three branches separate inventory presentation, giving items and carrying limits.

## Player experience and scope

See who carries each item from either character sheet, find a cloak of protection in a long pack, choose Give, select the named recipient and review the transfer. Show the recipient’s current load once and explain relevant limits where the choice is made. Back and Cancel must leave the item where it was.

Build on the shared navigation interface of [#48](portrait48.md). Its sheet route must exist before 1.2. Read h.equipment, cargo, carried and supplies plus the active bag. Use ObjectSession.inventoryAction for eligibility and the reader’s original choice index for execution. This party has one other member. Controls must derive from actual offers. Treat labels as presentation only and preserve unknown formats. The host owns weights and limits.

The starting point is [the priority list](../../TODO.md#priority-2), the 0.170 client assembled in memory by game/build.cjs and the existing reader contract. Chat 2 owns these controls, a disposable browser fixture in tests/windfall57.cjs and evidence below. Chat 1 owns independent acceptance, shared approvals and release. Use synthetic records in the actual UI, no services, player data, changes to rules, save formats or retired clients. Preserve local and connected use.

## Execution schedule

Needs lists blocking work only. Reader sources and shared UI are reference inputs. Run leaves by ID, integrating after each group, then the root. Timing is **uncorrected** active minutes per row on one executor from the point all needs pass. No fixed deadline. Calendar duration also depends on the shared pause condition and external review, both unestimated. Each measurement goes in the evidence section by task ID.

| ID | Parent | Depth | Needs | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | — | Map the current reader’s owner, item categories and transfer offers to display rows. | Record source fields for adventure, starting and equipped items, inactive views and recipient loads. | Chat 2 with reader, carry-weight10 and SessionUI, after listed needs | Keep distinct packs and item counts. | On pickup, 1–3 min | Trace ownership, review existing controls, document unsupported associations. | complete |
| 1.2 | 1 | 2 | 1.1 | Render compact inventory rows on the #48 sheet and bag entries. | Check an owner heading, equipment, quantities, remaining supplies and other actions against fixture inputs. Save row assertions. | Chat 2 with projected sheet and bag controls, after listed needs | Make the pack easy to scan. | On prerequisites, 3–5 min | Group and escape labels, preserve quantities and avoid repeated copies. | complete |
| 1.3 | 1 | 2 | 1.2 | Keep peer inventory inspectable without borrowing active actions. | Open both sheets with distinct packs. Assert no active-only Give or bag rows in the other inventory. | Chat 2 with real sheet navigation, after listed needs | Prevent transfers on the wrong actor. | On prerequisites, 2–3 min | Exercise both roles and check the unchanged actor. | complete |
| 2.1 | 2 | 2 | 1 | Attach Give to each eligible transfer with a local recipient step. | Tap Give. Assert the correct other member and item, zero requests and Back to that row. | Chat 2 with offer IDs and existing Back flow, after listed needs | Avoid accidental gifts. | On prerequisites, 3–6 min | Resolve only current indices, show the named destination, test dismissal. | complete |
| 2.2 | 2 | 2 | 2.1 | Use the ordinary pending decision after selecting the recipient. | Capture exact ID and stamp. Verify Cancel retains the item and Confirm moves it once without switching. | Chat 2 with inlineDecision and disposable replies, after listed needs | Preserve payment and transfer rules. | On prerequisites, 3–5 min | Select, cancel, choose again and submit. Compare before and after sheets. | complete |
| 2.3 | 2 | 2 | 2.2 | Restore inventory on decision return without stale offers. | Check open inventory and correct available actions after cancellation and commit. Reject obsolete clicks. | Chat 2 with session response handler, after listed needs | Keep the return path consistent. | On prerequisites, 2–4 min | Check fresh lists, selection state and Back after each reply. | complete |
| 3.1 | 3 | 2 | 2 | Project weight and one recipient load for the selected offer. | Count one recipient load in the choice and one at confirmation. Check explicit unknown weight and unlimited cases. | Chat 2 with CarryWeight.format and offer.carry, after listed needs | Avoid repetitive notices. | On prerequisites, 2–4 min | Use the host snapshot, compare formatted text, suppress redundant counts. | complete |
| 3.2 | 3 | 2 | 3.1 | Explain blocked handoffs without enabling their requests. | Check over-limit and permitted examples. Blocked item has a visible reason and no send, valid peer still selectable. | Chat 2 with blocked flag and preview, after listed needs | Respect the existing limit and optional rule. | On prerequisites, 2–4 min | Inspect blocked and unweighed items, cancel and check controls recover. | complete |
| 3.3 | 3 | 2 | 3.2 | Verify the cloak of protection within a long phone inventory. | Capture 320 and 390 px game screens. Assert no horizontal clipping, readable cloak, usable targets and reachable Back. | Chat 2 with offline Chromium and fixture, after listed needs | Keep large packs practical on phones. | On prerequisites, 2–4 min | Scroll to the cloak, inspect both widths and the selection panel. | complete |

## Integration

| ID | Parent | Depth | Needs | Inputs and method | Result and required evidence | Owner | Active min | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | root | 1 | 1.1, 1.2, 1.3 | Compare the projected members with their rendered packs. | Both owners retain all visible quantities and correct action visibility. Record field checks. | Chat 2 | 1–2 | complete |
| 2 | root | 1 | 2.1, 2.2, 2.3 | Run the transfer cycle using actual UI confirmation. | Only the selected offer submits and only confirmation changes ownership. Save event sequence. | Chat 2 | 1–2 | complete |
| 3 | root | 1 | 3.1, 3.2, 3.3 | Inspect long lists with both transfer and weight fixtures. | One load per active decision, meaningful limits and legible controls at both widths. Record screenshot findings. | Chat 2 | 1–2 | complete |
| root | — | 0 | 1, 2, 3 | Reconcile the three checks against #57 and the sheet entry paths. | Verify the combined UI and transfer round trip, document exclusions and hand off for independent review. | Chat 2 | 1–2 | complete |

## Decisions, evidence and continuation

Revision 1 expands every task before implementation. The combined check is ready for Chat 1. See the evidence below. Reopen dependent results on relevant changes. Automation uses windfall task 57.<node>.


### Implementation and evidence

- **1.1–1.3 and 1** · The current reader classifies item actions separately from room actions. Its active bag includes quantities and conditions, while a companion projection deliberately omits that bag. [SessionUI](../../game/session-ui.js) uses only the named owner’s projected inventory. The other sheet has its own equipment and supplies, with no Give button or borrowed belongings. Where Control is offered, a hint explains how to see that character’s collected items. Each eligible transfer stays bound to the exact original offer. Text matching only puts an unambiguous Give button beside the correct row. Other item actions retain their original wording and IDs. Unclassified legacy labels retain the original action instead of guessing a recipient.
- **2.1–2.3 and 2** · [windfall57.cjs](../../tests/windfall57.cjs) uses the browser fixture from [#48](portrait48.md) with a pinned disposable party. A generated journey extended the #56 test route through acquisition of a cloak of protection and a reunion. The reader offered zero gifts while separated and three on return. Opening Give and backing out issued zero game choices. Choosing the recipient passed the actual ID and stamp to the normal pending decision. Back from the pending decision cancelled and refocused the item. Choosing again used the new stamp. Confirm moved the cloak once and removed its old control. After explicit Control the recipient held exactly one cloak with a reverse Give offer. The two-step cancel and two-step commit advanced the history by four with the giver still active.
- **3.1–3.3 and 3** · Both widths showed all 16 entries and three offers in the assembled game. The recipient’s actual load appeared once per decision and the cloak’s unknown weight stayed unlisted. At 320 px two unrelated presentation-only controls tested a blocked limit and an unknown weight under unlimited capacity. Neither was submitted. The blocked control explained its limit and could not send. The recipient picker closed back to the same item. A first visual pass showed Back scrolling away. The [scoped sticky sheet header](../../game/campaign.css) then passed real hit tests at the pack, pending decision and bottom of the inventory. Inspected 57-sheet, 57-pack and 57-recipient captures at 320 and 390, plus 57-limit at 320. No clipping, compact rows, Give targets at least 44 px, Back visible.
- **Root** · Both widths passed `node tests/windfall57.cjs` with the integrated worker and current game document. The private Chat 2 directory holds the synthetic fixture, preparation script and captures. That fixture is required to reproduce the test. The supported party has one possible recipient. No new transfers, entitlements, host fields, saves or services were introduced. Independent acceptance, diagnostics inventory review and delivery belong to Chat 1.

### Reuse

Automated the verified journey and reused its checkpoint. One shared browser driver handles both widths and observes actual offers instead of doubling the hand-built setup. If the client later gains structured item IDs on every projection, associate display rows by those IDs while keeping authority in the stamped choices.

## Android 0.171

Chat 1 accepted the integrated result after reviewing the implementation, phone captures and save checks. [Publication and limits](../../evidence/production/release171/receipt.md) supersede the release status in the branch handoff.
