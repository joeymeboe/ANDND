# 66 · Universal campaign loader

Priority 1 · Brain Tree XX · revision 1 · complete · 13/13

A clean build must discover a new data-only adventure, open it from the existing campaign screen, accept legal movement and actions, and restore the correct run. Preserve the Death House connection and G&G 0.148 saves. Ship only the two approved campaigns. Validate a third in a disposable catalog.

## What other games do

[Battle for Wesnoth’s campaign format](https://wiki.wesnoth.org/CampaignWML) separates the campaign ID and presentation from the first scenario. [Foundry’s module manifests](https://foundryvtt.com/article/module-development/) pair a folder ID with compatibility and content declarations. Foundry also supports code modules. ANDND only needs data in new campaign folders. A fixed list of trusted readers handles behavior. Validate at assembly and use stable IDs for saves even if titles or list order change.

## Inputs and decisions

[Compiler v1](../../campaign/compiler64/README.md), [G&G evidence](../../evidence/production/expedition65/receipt.md), game/build.cjs, session-ui.js and the existing House reader. The release is bundled at build time. Code-free addition means copying data then rebuilding. Arbitrary device downloads and new rule types are outside this item.

**Superseded routing contract.** A data-only manifest does not establish shared gameplay. No adventure may choose a separate rules owner. Retain folder and manifest validation, stable IDs and previous save formats as data.

## Schedule

N = 3, M = 2. Each of the three outcomes has three separately checkable tasks. All nine leaves and four integrations are expanded. The root has depth zero. Its three children are numbered 1–3. Dotted IDs belong to the integer parent at depth two. Acceptance proceeds in table order. Preparation of the pack adapter overlapped the catalog work using the agreed reader interface. Each task uses its predecessor’s output and the inputs above. Other plans are references unless listed as prerequisites here.

Executed #66. Other features have separate plans. All roles describe responsibilities. One developer can fill them sequentially with independent checks at integration. **Uncorrected** planning allowances are active minutes, including verification. A sequential run budgets 115 active minutes, with the same elapsed allowance if uninterrupted. Record any access or device wait separately. No deadline was supplied.

## Tasks

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
| 1.1 | Define the manifest, storage identity and compatible reader IDs in an author guide. | Compare examples with the two existing launch and save contracts. Record both identities and a valid data-only addition. | Build owner using the listed inputs after authorization | Preserve saves across title and order changes. | After authorization, 8 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-1) |
| 1.2 | Discover manifest folders deterministically and verify their packs with existing compilers. | Load the same directory twice. Require equal entries and reject duplicate identity, unknown schema and invalid content in isolated fixtures. | Build owner using the listed inputs after 1.1 | Prevent unreviewed or mismatched content from entering play. | After 1.1, 12 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-1) |
| 1.3 | Emit an escaped, data-only catalog in the assembled game and keep preview editions separate. | Inspect a hostile title and a clean release. Require literal text, no injected script and no demo entries. | Build owner using the listed inputs after 1.2 | Deliver the catalog without source or script injection. | After 1.2, 9 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-1) |
| 2.1 | Generate campaign choices and Back routing from the catalog while retaining the House and desktop entry points. | Exercise home, House creator, mine and an added adventure at phone width. Check return to the same menu and no duplicate cards. | Runtime owner using the listed inputs after 1 | Remove per-adventure menu edits. | After 1, 9 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-2) |
| 2.2 | Adapt standard v1 locations, actions, conditions and encounters to the shared game interface and rules. | Exercise a gated link, item, interaction, fight, objective and replay on a compiled fixture. Require the expected effects, legal target and ending. | Runtime owner using the listed inputs after 2.1 | Allow a genuinely different map to play from data. | After 2.1, 24 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-2) |
| 2.3 | Scope runs, credits, creator drafts and restore to the selected campaign. Retain 0.148 keys for the mine. | Open a previous-version disposable save, reload a second campaign, reject a mismatched revision and verify unrelated bytes are unchanged. | Runtime owner using the listed inputs after 2.2 | Protect earlier play and keep campaigns separate. | After 2.2, 12 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-2) |
| 3.1 | Demonstrate a new campaign by supplying a folder in a temporary authoring directory. | Use the ordinary discovery pipeline and capture a playable third entry. Require no application edits between catalogs and removal on returning to the production directory. | Integrator using the listed inputs after 2 | Prove the intended author workflow. | After 2, 7 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-3) |
| 3.2 | Verify the assembled touch route, Back and resume with disposable storage. | Use a phone-sized browser to cross a link, reload and compare progress. Check G&G resume and House menu alongside the fixture. Save the trace. | Integrator using the listed inputs after 3.1 | Catch routing and persistence regressions before signing. | After 3.1, 9 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-3) |
| 3.3 | Bundle the approved catalog and publish one signed Android update. | Pass the standard release checks, match APK digest with the receipt and state the actual delivery stage. No live player data. | Integrator using the listed inputs after 3.2 | Put the loader on the enrolled device. | After 3.2, 5 min | complete · [result](../../evidence/production/campaign-loader66/receipt.md#branch-3) |

## Integrations

| ID | Deliverable | Required children | Owner | Method and acceptance | After children | Status |
|---|---|---|---|---|---|---|
| 1 | Data discovery | 1.1–1.3 | Build owner | Assemble the production catalog and a temporary third folder. Check stable order, valid data only and actionable failures before any release. | 5 min | [complete](../../evidence/production/campaign-loader66/receipt.md#branch-1) |
| 2 | Playable readers | 2.1–2.3 | Runtime owner | Open all three reader types through the catalog, use the original House flow, and confirm saved identity and legal commands on the shared expedition screen. | 5 min | [complete](../../evidence/production/campaign-loader66/receipt.md#branch-2) |
| 3 | Proof and release | 3.1–3.3 | Integrator | Compare the isolated assembled game against the release roster. Verify the signed package and inspect the enrolled channel once after delivery. | 5 min | [complete](../../evidence/production/campaign-loader66/receipt.md#branch-3) |
| root | Universal campaign loader | 1, 2, 3 | Coordinator | Confirm the production roster, data-only demonstration and upgrade compatibility. Link author instructions, release receipt and combined automation report. | 5 min | [complete](../../evidence/production/campaign-loader66/receipt.md) |

## Evidence and continuation

[Acceptance, limitations and next work](../../evidence/production/campaign-loader66/receipt.md). The next planned feature is [#67](declarative-gameplay67.md). Record check inputs, results and failures against task IDs in `evidence/production/campaign-loader66/receipt.md`. Keep source material and disposable saves private. Log repeated work using `tools/automation.py campaign-loader66` and merge branch observations at integration. Keep counts for first attempts, corrections and repeat runs separate. Use local checks and no live provider calls. If evidence fails, reopen its affected dependencies and resume from the earliest failed check.
