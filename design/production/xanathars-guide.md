# 21 · Add Xanathar’s Guide to Everything

[Priority 4](../../TODO.md) · [Roadmap #21](../../ROADMAP.md#priority-4) · Brain Tree XX · Revision 1 · Planning only

**Player outcome.** Offer eligible racial feats first. Show the correct prerequisites, choices and actual benefits for the selected character. Account for the remaining book by source, distinguish implemented rules from reference material and preserve older characters.

**Shape.** N = 4, M = 2. Four branches put racial feats first, reconcile existing player options, cover the remaining source material and prove playability. The inventory determines the size of later batches. All 16 leaf plans and 5 integrations are expanded, including the root. 21 nodes total.

## Starting point and decisions

[Character builders](character-engines.md) already supply [feat](../../campaign/character-build/feats/receipt.md), [class](../../campaign/character-build/classes/receipt.md) and [ancestry](../../campaign/character-build/races/check.cjs) work. The XGE feat row has three custom previews. [Builder limits](../../campaign/character-build/README.md) distinguish previews from grants. Reuse [spell source tracking](spells.md#11--map-the-source-books), the [register](../../evidence/production/spells/1.1/register.md) and [spell compiler](../../campaign/spell-build/README.md). No blanket book-completion credit follows from a source tag.

**Source and scope.** Use the project’s 2014 rules baseline. Review an authorized edition and errata locally before claiming coverage. No assumed access or reproduction of source pages. Record source identifier, edition, locator, normalized option, prerequisites, effect, implementation stage, test and exception for every relevant entry. Hold missing references by entry. Preserve the normal feat award cost. The [optional racial feat](optional-rules.md#rule-catalog) belongs to #15. It may call the same eligibility query later. Base feat replacements, other books, new adventure writing and unrelated advancement systems remain separate.\n\n**Provisional extent.** Branch 1 is a separately reviewable first milestone. Later work must account for every section and implement each agreed gameplay entry. Distinguish executable, reference-only with reviewed reason, duplicate linked to an accepted edition, and held. A held required entry blocks full acceptance. Estimates below cover inventory, first representative batches and integration. The remaining book-wide effort is unknown until 3.1 records counts and mechanics. Re-estimate remaining batches by kind before committing to full coverage. Repeat work within the same IDs and preserve batch receipts.

**Boundaries.** Use [project rules](../../AGENTS.md) and [interaction checks](../interaction-consistency.md). Plan with public examples, disposable campaigns and offline fixtures. Keep private content, identities and secrets out of builds and reports. No live provider or player data. This plan makes no code, save or release changes.

## Execution schedule

Read top to bottom for a serial schedule. Needs lists blocking completions only. Linked plans and evidence are inputs available now. Each window starts when those dependencies pass and the proposed owner is available, after development kickoff. Finish within the stated active hours, including verification. The coordinator accepts results independently. Serialize shared edits. Independent rows may overlap only with separate capacity.

**Uncorrected estimate for inventory, representative batches and integration** · 54–128 active person-hours including 10–21 for integration. Low confidence. One executor working continuously would use 54–128 elapsed working hours without waits. No calendar deadline or cost budget supplied. The time ranges exclude waits for decisions and access. Track active work, external waits and actual elapsed time separately. Revisit ranges after branch 1, preserving the original forecast.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Racial feat inventory | — | W01 | 2–5 | ready |
| 1.2 | 1 | 2 | Eligibility predicates | 1.1 | W02 | 2–5 | planned |
| 1.3 | 1 | 2 | Feat effects | 1.2 | W03 | 4–10 | planned |
| 1.4 | 1 | 2 | Normal feat choice | 1.3 | W04 | 3–6 | planned |
| 1 | root | 1 | Racial feat milestone | 1.1 1.2 1.3 1.4 | W05 | 2–4 | planned |
| 2.1 | 2 | 2 | Spell reconciliation | 1 | W06 | 2–5 | planned |
| 2.2 | 2 | 2 | Missing spell behavior | 2.1 | W07 | 3–8 | planned |
| 2.3 | 2 | 2 | Subclass progression | 1 | W08 | 4–10 | planned |
| 2.4 | 2 | 2 | Character creation aids | 1 | W09 | 2–5 | planned |
| 2 | root | 1 | Combined player coverage | 2.1 2.2 2.3 2.4 | W10 | 2–4 | planned |
| 3.1 | 3 | 2 | Whole-source coverage ledger | 1 | W11 | 3–6 | planned |
| 3.2 | 3 | 2 | Adjudication and exploration | 3.1 | W12 | 4–10 | planned |
| 3.3 | 3 | 2 | Downtime and items | 3.1 | W13 | 4–10 | planned |
| 3.4 | 3 | 2 | Remaining tools and references | 3.1 | W14 | 2–6 | planned |
| 3 | root | 1 | Book reconciliation | 3.1 3.2 3.3 3.4 | W15 | 2–4 | planned |
| 4.1 | 4 | 2 | Campaign permissions | 2 3 | W16 | 2–5 | planned |
| 4.2 | 4 | 2 | Save retention | 4.1 | W17 | 3–6 | planned |
| 4.3 | 4 | 2 | Visible choice journeys | 4.1 | W18 | 2–5 | planned |
| 4.4 | 4 | 2 | Final source audit | 4.2 4.3 | W19 | 2–5 | planned |
| 4 | root | 1 | Campaign acceptance candidate | 4.1 4.2 4.3 4.4 | W20 | 2–4 | planned |
| root | — | 0 | Accept reviewed book coverage | 1 2 3 4 | W21 | 2–5 | planned |

## SMART records

Each row inherits its status and proposed time window from the schedule. Record actual outputs and passing checks under the matching task ID in this plan. Proposed evidence directory is `evidence/production/xanathars-guide/`. Retain only redacted results. An unmet check holds that task and its dependent work.

### 1 · Start with racial feats

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 1.1 | Cross-reference the reviewed racial feat list with the three existing previews and current creation options. | Compare two independent counts and retain one source row per feat. Every unmatched or inaccessible entry must have a locator or documented access gap. | Source reviewer using the existing grant register at kickoff. | Starts with the requested source priority. | W01 at kickoff, 2–5 h. | Confirm edition access, reconcile names and reprints, and mark preview, playable or held status. Block unverifiable effects until reviewed. |
| 1.2 | Expose a pure query for race, subrace, prerequisite and duplicate restrictions per source revision. | Test eligible, near-match, ineligible and empty lists per rule family. Save expected and actual IDs, requiring no grant from the query. | Rules owner using the ancestry builder after 1.1. | Prevents inaccurate offers and empty mandatory menus. | W02 after 1.1, 2–5 h. | Map canonical identities, handle aliases explicitly, check prerequisites at choice and commit. |
| 1.3 | Bind eligible traits, selections, limited abilities and spell access to actual host effects. | For each supported effect compare the first benefit, a refusal, refresh and replay against independent expectations. Record missing mechanics as holds. | Feat owner using reviewed builder templates after 1.2. | A preview must produce the promised benefit. | W03 after 1.2, 4–10 h. | Prove one simple and one conditional effect, then batch the rest. Reuse existing handlers where parity holds. |
| 1.4 | Integrate earned feat selection into supported creation and advancement flows without granting an extra feat. | For both slots compare displayed and accepted options. Require exactly one earned choice, no forced empty prompt and no duplicate benefit after reload. Save receipts. | Creator owner with [release choices](../../game/house-choices43.js) after 1.3. | Makes approved feats selectable under current rules. | W04 after 1.3, 3–6 h. | Use the query at each earned entry point. Preserve Back, costs, choices and invalidation on ancestry changes. |

### 2 · Reconcile other player options

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 2.1 | Map each reviewed XGE spell identity and reprint to existing spell rows, level, class access and proof. | Reconcile source totals to unique IDs plus documented aliases and exclusions. Require no duplicate offers or grant inferred from a source tag. Save the crosswalk. | Spell owner with source register after 1. | Preserves prior implementation and exposes exact gaps. | W06 after 1, 2–5 h. | Compare existing receipts and choose the smallest changed access or effect cases. Record higher-level limitations. |
| 2.2 | Resolve uncovered XGE grants and effects through the shared spell engine within the supported level range. | For each changed family check an authorized cast, denied grant, resource cost and scaling where applicable. Save results and unresolved level holds. | Spell owner using [templates](../../campaign/spell-build/templates.cjs) after 2.1. | Prevents a catalog row masquerading as a usable spell. | W07 after 2.1, 3–8 h. | Coordinate missing mechanics with the spells plan, bind once and consume matching evidence instead of duplicating handlers. |
| 2.3 | Join reviewed subclass choices and feature levels to the shared class builder and active reader. | Compare first legal selection, prior-level refusal and a working feature per new pattern. Record all level rows with evidence or an explicit hold. | Class owner using [advancement checks](../../tests/advancement44.cjs) after 1. | Completes character options beyond racial feats. | W08 after 1, 4–10 h. | Map dependencies, check edition conflicts, implement supported effects and retain unsupported tiers visibly in the work record. |
| 2.4 | Classify additional character options, background choices and optional generation aids from the reviewed source. | Require a source disposition for every row and an opt-in example preserving the draft when cancelled. Record zero accidental mechanical bonuses. | Creator owner with source trace and draft fixtures after 1. | Separates character flavor and actual grants. | W09 after 1, 2–5 h. | Distinguish descriptive aids from mechanics, use original UI wording and implement supported choices without importing source text. |

### 3 · Account for the rest of the book

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1 | Reconcile every remaining chapter, appendix and table group with branches 1 and 2, including material outside current play. | Require zero unclassified sections and one responsible task per rule. Record counts, missing source access, intended scope and refreshed estimates. | Source owner with authorized contents and existing registers after 1. | Defines the denominator for full coverage. | W11 after 1, 3–6 h. | Review remaining scope with the coordinator. Resolve ambiguous gameplay versus reference treatment before scheduling its batches. |
| 3.2 | Map reviewed checks, tools, environmental and encounter procedures to existing host decisions where applicable. | For each supported pattern compare an allowed and a refused case, time and knowledge changes. Save evidence and hold unimplemented mechanics. | World owner using [rules expansion](../rules-expansion-brain-tree.md) after 3.1. | Adds reviewed procedures without revealing private rulings. | W12 after 3.1, 4–10 h. | Select representative rules from the ledger, confirm precedence, implement through host actions and audit effects. |
| 3.3 | Connect agreed downtime, reward and item procedures to the host clock, ownership and award system. | Exercise resource cost, cancellation or interruption, completion and restore for each new pattern. Record one result per earned event. | Systems owner with [house events](../../campaign/dm-house-events43.cjs) after 3.1. | Prevents double rewards and invalid item access. | W13 after 3.1, 4–10 h. | Map dependencies to existing readers, implement supported procedures and mark missing campaign facilities as explicit holds. |
| 3.4 | Handle remaining reviewed table groups, optional guidance and unmatched mechanics under their assigned disposition. | Reconcile every residual row. Require a tested authorized result per implemented tool and a reviewed reason per reference-only entry. Save exceptions. | DM owner with source ledger after 3.1. | Avoids silently dropping less visible book sections. | W14 after 3.1, 2–6 h. | Keep private lookups local. Exercise one deterministic case per supported format. Refer missing infrastructure to the coordinator. |

### 4 · Verify a campaign edition

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
| --- | --- | --- | --- | --- | --- | --- |
| 4.1 | Build the eligible content list by campaign edition with source and support information. | Compare enabled and disabled campaigns on both seats. Require hidden and held options absent, and each approved identity offered once. Save the diff. | Host owner with the shared catalog after 2 and 3. | Availability remains a campaign decision. | W16 after 2 and 3, 2–5 h. | Resolve duplicates and dependencies, check incoming claims and keep unsupported features unselectable. |
| 4.2 | Pin approved character choices and effects while preserving original readers for legacy campaigns. | Reopen old and new disposable saves after a source revision. Require stable choices, costs and available uses. Reject missing bindings without changing the save. Save normalized comparisons. | Storage owner with [journal](../../campaign/session-journal40.cjs) after 4.1. | Book additions must not rewrite established builds. | W17 after 4.1, 3–6 h. | Resolve stored identities before rebuilding the character. Exercise rollback and reject silent migrations. |
| 4.3 | Verify source labels, prerequisites and actual results on phone-sized screens. | At 320 and 390 px compare eligible, ineligible and no-choice flows. Require correct Back navigation, no unsupported offers and no hidden DM content. Save public fixture views. | Client owner with creator and session surfaces after 4.1. | Players need to understand their approved options. | W18 after 4.1, 2–5 h. | Follow both characters through selection, review, use and return. Confirm empty lists do not trap a draft. |
| 4.4 | Link the source ledger to playable results, exclusions and explicit remaining holds. | Require zero untracked rows, zero stale evidence credited and separate counts for previews and playable options. Save the release recommendation. | Independent reviewer using prior receipts after 4.2 and 4.3. | Gives an honest book-level completion decision. | W19 after 4.2 and 4.3, 2–5 h. | Join by source, edition and behavior digest. Reopen changed dependencies and list every blocker. |

## Integration and acceptance

Each owner joins the children listed in Needs during the assigned window. Require every child and the combined checks to pass. Record the artifact revision and verdict before continuing.

| ID | Proposed owner and window | Method and output | Acceptance and evidence |
| --- | --- | --- | --- |
| 1 | Character lead · W05 · 2–4 h | Join inventory, query, effects and choice flow. Hand off one reusable eligibility interface and coverage list. | Require documented coverage for every racial feat, real gameplay proof for supported rows and no automatic bonus award. Record gaps without claiming the whole book. |
| 2 | Rules lead · W10 · 2–4 h | Join class, spell and creator rows against the racial feat milestone. | Build an eligible mixed character. Verify one identity per option and no duplicate level, feat or spell grant. Save source-to-play differences. |
| 3 | Source lead · W15 · 2–4 h | Join the coverage ledger and remaining rule families with stable cross-references to player options. | Account for every section once and list all required holds. Save revised remaining effort by batch and any scope decisions. |
| 4 | QA lead · W20 · 2–4 h | Join permissions, character retention and UI checks against the source audit. | Run a mixed party through selection, earned use and reload. Require matching state and a complete list of uncovered rules. Record acceptance limits. |
| root | Coordinator · W21 · 2–5 h | Review the racial feat milestone first, then reconcile player options, other rules and the campaign edition. | Require all agreed gameplay entries verified, no unresolved required holds, documented reference exclusions, stable old saves and independent source approval. Report partial coverage until then. |

## Automation and continuation

Use `xanathars-guide` as the proposed automation tree name. These are proposals for implementation.

| Task IDs | Repeated work | Automation and retained review |
| --- | --- | --- |
| 1.1–1.4, 1 | Repeat prerequisite comparisons | Generate ancestry cases. Manually confirm source interpretation. |
| 2.1–2.4, 2 | Find aliases and matching receipts | Join canonical IDs and edition pins. Review conflicting printings. |
| 3.1–3.4, 3 | Recount source dispositions | Generate missing and multiply assigned rows. Retain source and scope decisions. |
| 4.1–4.4, 4, root | Recheck every build | Select changed dependencies and regenerate coverage counts. Require independent final review. |

**Plan check · root.** A shared read-only check compared this schedule to the Brain Tree shape helper, verified every SMART row and integration window, checked dependency order, summed the effort ranges and resolved the local links. Reuse this check pattern for later plan revisions. Independent review still owns scope and gameplay decisions.

**Checkpoint.** Only the plan exists. Start with 1.1 after authorization and a check of current work. One task is ready, 20 nodes are planned and no implementation is signed off. On resumption, reconcile evidence, log blockers and their resolution conditions, preserve valid results and reopen changed dependencies. Keep shared indexing with the coordinator.
