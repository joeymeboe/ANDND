# ANDND · Project-wide conformance audit, removal and rebuild

**[Scope for #74](universal-effects.md#supported-campaigns).** The pre-baseline save inventory is a protection boundary. Require isolation, executable provenance and full capability parity. Retain prior exclusions. No requirement to recover discarded development formats and no authority to read them. Earlier results retain their original scope. This instruction governs conflicting historical steps for #74 only.

**Brain Tree XX · revision 2 · architecture-audit · execution authorized**

Joey wants every project file and implementation method checked against [AGENTS.md](../../AGENTS.md). Remove confirmed violations and the precedents that would recreate them, even if removal breaks the game. Record what broke **before** rebuilding. The tree below controls execution. Removal precedes repairs. Preserve live player progress throughout.

**Player outcome.** A player resumes their existing party, walks out of Death House into the Village where the story permits, goes inside buildings, uses earned abilities and inventory, fights, leaves and returns in the same 3D world with the same controls and rules. Walking outside and completing the House story are separate facts. A genuine obstacle needs an identifiable rule, an understandable explanation and a valid way forward. The party retains its history, conditions, remaining resources and pending progress through play, offline restarts and updates. The same standards apply to every other adventure.

**Order.** Inventory everything → prove what controls behavior and what teaches agents → challenge it in the actual game → remove the failures and document breakage → rebuild and prevent recurrence. Passing a behavior comparison cannot excuse a second gameplay implementation. Sharing a renderer cannot establish that gameplay is shared.

## Starting evidence and limits

A planning-only metadata walk before these notes counted **180,225 regular file paths** including **168,040 under private/**, **23,722 directories below the root**, **74 symbolic links** and **seven AGENTS.md paths**. Of the regular names, 1,281 had archive-like suffixes. These are path counts from a single no-follow walk. They do not establish unique contents, archive membership, applicability of instructions or compliance. This checkout did not provide usable Git history. Refresh all counts at execution. The baseline for execution is refreshed in branch 1.

Start with these reproducible examples. Treat them as leads and regression checks. A filename, a campaign name or an old reference alone never establishes guilt.

| Investigate | Why this matters |
|---|---|
| [Upgrade 7](world73.md#L71) and [party evidence](../../evidence/production/world73/party/receipt.md), [Upgrade 11](world75.md#L35) and [its party evidence](../../evidence/production/world75/party/receipt.md#L14) | Find how verified examples or carrying inactive data could support a completion claim. Reopen the architectural claims for review. Historical test results retain their narrow factual meaning. |
| [Catalog dispatch](../../game/campaign-catalog.js#L5), [catalog builder](../../campaign/catalog66/index.cjs), [party projection](../../game/pack-adventure66.js#L85), [action restrictions](../../game/expedition65/combat.js#L554) | Trace House, mine-2014 and standard-2014 from selection to the actual state writers. Check earned powers, resources and controls including Mystic and Pugilist. Follow every other reader and fallback the inventory discovers. |
| [Departure eligibility](../../campaign/offline/departure75.cjs#L20), [choice presentation](../../game/session-ui.js#L797), [House state](../../campaign/dm-house43.cjs), [incident handling](../../campaign/dm-house-incidents43.cjs) | Reproduce the unresolved threshold, with no ending recorded, separately from a completed escape. Establish where the exit disappears and which conditions come from the adventure. |
| [Movement ownership check](../../tests/movement-ownership.cjs), [Android build](../../android/build.sh), [release](../../android/release.sh), [publisher](../../android/publish.py) | Reuse useful checks. Trace what their inputs exclude and which other routes can package, load, promote or restore old behavior. |

Audit Death House itself. Use its player experience as the minimum standard and apply the same audit to its implementation. Include all other gameplay, authoring, administrative and release systems. The known defects are controls for search sensitivity. Finding just these defects is insufficient.

## Search contract

- **Boundary.** Start at the physical ANDND root. Add only ANDND-owned roots discovered through explicit project references, such as registered stages, generators, installed services and deliverables. Check referenced worktrees, nested repos, ignored directories, hidden files, scratch work, packaged copies, caches, examples, experiments, archived plans and automation inputs. Record external dependencies and their actual integration surfaces. Never wander into unrelated personal directories. Do not follow links across ownership boundaries. Do not execute unknown artifacts. A confirmed unavailable project surface stays visible as a coverage gap.
- **Protection from the first walk.** Inspect filesystem metadata first. The preliminary walk does not authorize reading contents. Exclude live saves, pending queues, player communications, credentials, signing material and unrelated personal content from inspection and changes. Keep any sensitive identifiers local. Use synthetic states and approved redacted fixtures. Private project implementation still counts. Review ambiguous mixed inputs through provenance before reading. No access by directory name alone. Preserve licensing and original source material.
- **Two directions.** From each file, embedded member, executable statement and decision source, find callers, readers, recipients and outputs. From each button, campaign load, saved state, generated asset, handoff and release entry point, trace backward to what actually determines the result. Compare declarations, dynamic traces and the exact packaged artifact. Reconcile both lists. Include unreachable code, comments, executable data, copied and renamed logic, alternate languages, startup paths, debug flags and error handling.
- **Decision test.** Map a behavior to the rule it serves and the system authorized to decide it. Campaign facts may specify an encounter, lawful local constraint, geography, narrative and visual variation. A data decoder may translate an old save. A second combat ruleset, separate inventory authority, lossy projection, campaign-specific action shortlist, invented exit gate, runtime preview or false completion check needs a finding. Test whether changing only adventure data changes which engine decides the same action. Confirm the reason, impact and location before assigning removal.
- **Coverage.** Count physical paths, unique contents, container members, owned executable spans, decisions, capabilities and entry routes separately. For each set reconcile expected IDs to reviewed IDs, with zero missing, duplicate dispositions or unexplained extras. Deduplicate analysis by digest, rule revision, producer, execution context and callers. Retain every path. Never infer semantic conformity from naming, keyword absence, a sample, an unreachable branch, a parser failure or a successful build. Treat uncertain or unsupported analysis as open. Automation can prove these coverage checks. Human or independent agent review must still decide ambiguous meaning and player experience.
- **Disposition.** Each atomic finding gets exactly one outcome. Keep with evidence, remove whole, excise part, retire active guidance, regenerate from corrected source, protect data, or unresolved. A mixed file retains its necessary portions and lists each affected span. A protected entry is counted separately from reviewed code. Never use a waiver to convert a failed rule into a pass. A dormant competing implementation is still in scope. Keep legitimate third-party material intact and remove a conflicting integration from the active game. Record obsolete history as superseded without leaving reusable bad instructions in active examples, search defaults or agent packets.
- **Destruction boundary.** Execution is authorized for confirmed violations. Work in an isolated project copy with a verified recovery path and exact operation list. Pause promotion of affected artifacts until the new checks pass. Never erase production data, rewrite a live service in place, delete a user's installed game or distribute a broken build. Preserve the ability to read old saves through data migrations without shipping the old playable engine. An isolated recovery copy must be excluded from agent context, build inputs, caches and routine restores. Record any live previous version pending controlled replacement separately.

## Common record and work terms

This record owns the plan and status. Proposed private working results go to `private/architecture-audit/<ID>/` using the filenames below. Each node hands the next owner an indexed result plus a redacted `evidence/production/architecture-audit/<ID>/receipt.md` with input versions, commands or review method, proofs, counts, unresolved issues, intervention, usage and next action. Keep raw paths, proprietary content and internal details private. Generated audit evidence is itself inventoried in the next snapshot and checked at handoff. Freeze each input snapshot to avoid counting a report while it writes itself.

Use stable IDs to join root, source path, member, symbol or clause, span, pre-change digest where allowed, producer, callers, shipped destination, rule, ownership, observed and expected behavior, reproducer, evidence, disposition, reviewer and dependencies. Track changes by before and after ID. Missing identity or a changed input invalidates dependent proof. Do not classify a renamed copy as new clean work.

**Roles and budget.** The coordinator owns requirements, independent decisions and integration. Propose lower-cost workers for mechanically separable work, with a different reviewer from the author. Use local programs first. Apply the stalled-worker rule in AGENTS.md §21. Recover a stalled Astra Low worker or cancel the whole job, preserve checkpoints and report the gap. No coordinator takeover. Observe existing work claims, access limits and release ownership. No live provider tests. Consult relevant original sources for genuinely unresolved questions, retain the basis for a decision and immediately flag material deviations.

**Scheduling.** Every estimate below is **uncorrected**, low confidence, in active minutes per proposed initial work window including verification. No comparable calibration, deadline or fixed token budget was supplied for this plan. A window ends with a result or an explicit remaining queue, never a pass by timeout. Start after execution is authorized and the listed dependencies have verified outputs. Elapsed time adds machine runs, queueing, access and review waits, presently unknown. Calibrate remaining volume after 1 and 3, especially opaque formats and reconstruction. No full-project ETA is implied.

**Status.** The index and continuation section record actual progress. For each node the first execution step is its next action when ready. Record actual status, output, proof, deviations, blockers and resumption condition here at handoff. Unsupported formats, unreachable roots, missing sources, unavailable test surfaces and changed inputs require resolution or a recorded blocker. Continue independent work. A failed audit example counts as a finding, never a release pass.

## Tree index

N = 5 branches per split. M = 2 levels below root. Five distinct outcomes give the removal stage its own checkpoint, separate from reconstruction. All 25 leaves and six integrations are expanded below. IDs give parentage. Single numbers are children of root. Dotted numbers are children of their first number. Dependencies below identify required completed work. Existing reference material is available independently.

| ID | Parent | Depth | Outcome | Requires | Status | Primary output |
|---|---|---|---|---|---|---|
| root | — | 0 | Whole-project acceptance | 1, 2, 3, 4, 5 | blocked | `audit.json` |
| 1 | root | 1 | Account for the project and its copies | 1.1, 1.2, 1.3, 1.4, 1.5 | complete | `scope.json` |
| 2 | root | 1 | Find every way the wrong design can be selected or taught | 2.1, 2.2, 2.3, 2.4, 2.5 | complete | `rules-and-owners.json` |
| 3 | root | 1 | Challenge the implementation in the game and in the workflow | 3.1, 3.2, 3.3, 3.4, 3.5 | complete | `findings.json` |
| 4 | root | 1 | Remove the violations and expose all breakage | 4.1, 4.2, 4.3, 4.4, 4.5 | complete | `removal-proof.json` |
| 5 | root | 1 | Rebuild one game and make regressions block release | 5.1, 5.2, 5.3, 5.4, 5.5 | blocked | `acceptance.json` |
| 1.1 | 1 | 2 | Define the real project boundary | — | complete | `roots.json` |
| 1.2 | 1 | 2 | Enumerate every entry | 1.1 | complete | `entries.jsonl` |
| 1.3 | 1 | 2 | Inspect embedded and generated material | 1.4 | complete | `members.jsonl` |
| 1.4 | 1 | 2 | Classify data and protect player state | 1.2 | complete | `protection.json` |
| 1.5 | 1 | 2 | Prove recovery and baseline identity | 1.3, 1.4 | complete | `recovery.json` |
| 2.1 | 2 | 2 | Turn the full instructions into decisions | 1.1 | complete | `rules.json` |
| 2.2 | 2 | 2 | Trace everything an agent might follow | 1, 2.1 | complete | `guidance.json` |
| 2.3 | 2 | 2 | Index methods and state changes | 1, 2.1 | complete | `edges.jsonl` |
| 2.4 | 2 | 2 | Prove who controls each capability | 2.3 | complete | `authority.json` |
| 2.5 | 2 | 2 | Trace reproduction and false success | 2.2, 2.3 | complete | `producers.json` |
| 3.1 | 3 | 2 | Build an independent capability census | 2 | complete | `expected.json` |
| 3.2 | 3 | 2 | Follow actions and saves end to end | 3.1 | complete | `actions.json` |
| 3.3 | 3 | 2 | Walk the actual 3D journey | 2 | complete | `journey.json` |
| 3.4 | 3 | 2 | Challenge authoring and release assumptions | 2 | complete | `workflow.json` |
| 3.5 | 3 | 2 | Decide every finding and challenge the misses | 3.2, 3.3, 3.4 | complete | `decisions.jsonl` |
| 4.1 | 4 | 2 | Prepare an exact removal manifest | 3 | complete | `removal.jsonl` |
| 4.2 | 4 | 2 | Retire invalid guidance and regeneration paths | 4.1 | complete | `retired.json` |
| 4.3 | 4 | 2 | Delete the actual implementations | 4.2 | complete | `removed.json` |
| 4.4 | 4 | 2 | List what is broken without repairing it | 4.3 | complete | `breakage.json` |
| 4.5 | 4 | 2 | Prove the removed design is gone | 4.4 | complete | `absence.json` |
| 5.1 | 5 | 2 | Specify one owner per behavior | 4 | complete | `contracts.json` |
| 5.2 | 5 | 2 | Make the rules executable | 5.1 | complete | `controls.json` |
| 5.3 | 5 | 2 | Restore one complete playable journey | 5.1 | complete | `example.json` |
| 5.4 | 5 | 2 | Repair every remaining consumer | 5.2, 5.3 | blocked | `repairs.json` |
| 5.5 | 5 | 2 | Verify the exact release candidate | 5.4 | blocked | `candidate.json` |

## 1 · Account for the project and its copies

### 1.1 · Define the real project boundary

- **Specific** — Using the checkout, build scripts, release records and handoffs, produce roots.json with each authoring, generator, staging, install and retrieval root, owner and access limits.
- **Measurable** — Trace all named roots from the checkout both ways. Account for symlink and external targets, other checkouts, desktop service and APK provenance. List any inaccessible project surfaces as open gaps.
- **Achievable** — Inventory worker using local metadata and path references. No prior node required.
- **Relevant** — Find active copies that can outlive a source edit.
- **Time-bound** — 15–30 active minutes after readiness, uncorrected.
- **Execution** — Resolve references without following links blindly. Classify ownership. Seal root IDs and record any access gap.

### 1.2 · Enumerate every entry

- **Specific** — From roots.json build entries.jsonl. Include dotfiles, ignored and untracked files, nested repositories, editor backups, empty directories, hard links, staging folders and nonregular entries.
- **Measurable** — Compare a no-follow walk to an independent null-delimited listing. Preserve raw names privately. Reconcile counts, aliases, cycles, errors, ambiguous casing and changes during enumeration. Zero unaccounted entries.
- **Achievable** — Inventory worker using lstat and two local enumerators. Requires 1.1.
- **Relevant** — Prevent the checked-in file list from defining coverage.
- **Time-bound** — 25–50 active minutes after readiness, uncorrected.
- **Execution** — Walk and reconcile metadata only. Repeat changed entries until the baseline is stable. Hand all paths to 1.4 before fingerprinting.

### 1.3 · Inspect embedded and generated material

- **Specific** — Expand approved inputs from entries.jsonl to members.jsonl, including archives inside archives, bundled HTML and scripts, source maps, embedded assets, bytecode, native code, serialized rules and templates.
- **Measurable** — Identify formats by contents and references. Reconcile member counts against container indexes. Record origin chains and digest matches. Unknown, truncated, encrypted or unsafe project payloads stay unresolved until characterized.
- **Achievable** — Packaging worker using read-only decoders and build manifests. Requires 1.4.
- **Relevant** — Find deleted source that can still run from a bundle or be generated again.
- **Time-bound** — 35–75 active minutes after readiness, uncorrected.
- **Execution** — List in isolation without executing payloads or writing through archive paths. Decode permitted members. Link every output to its producer or record an orphan.

### 1.4 · Classify data and protect player state

- **Specific** — Join entries with known storage and signing interfaces in protection.json. Distinguish project implementation, immutable third-party inputs, licensed content, player records, keys, external links, caches and mixed locations.
- **Measurable** — Check the classification against save, queue and key locations declared by code. Verify on synthetic lookalikes that sensitive entries receive no content read, digest, upload, move or deletion and nearby code remains in scope.
- **Achievable** — Independent reviewer using storage definitions and synthetic trees. Requires 1.2.
- **Relevant** — Preserve campaigns and identity under rule 8 while searching private project tooling.
- **Time-bound** — 20–45 active minutes after readiness, uncorrected.
- **Execution** — Classify from metadata first. Resolve ambiguous inputs through owners. Fingerprint only cleared files, apply the same policy recursively in 1.3 and recheck all member IDs at integration.

### 1.5 · Prove recovery and baseline identity

- **Specific** — From the protected inventory prepare recovery.json and a separately held, non-executable recovery copy of authorized original work. Record canonical inputs, storage contracts, versions and available prior migration evidence.
- **Measurable** — Restore approved files to an isolated disposable path and compare digests and file modes. Verify representative synthetic saves and unsent actions survive a restore. No recovery artifact is on a load, search, guidance or publish path.
- **Achievable** — Recovery worker using local copies and disposable storage. Requires 1.3, 1.4.
- **Relevant** — Permit destructive removal without losing unique work or relying on Git history.
- **Time-bound** — 30–60 active minutes after readiness, uncorrected.
- **Execution** — Check space and ownership. Preserve only authorized inputs outside active roots. Test restore and record proof. Keep live data in place.

### Integration 1 · scope.json

Coordinator with an independent reviewer, after 1.1, 1.2, 1.3, 1.4, 1.5. Allow 20–40 active minutes, uncorrected. Join paths, container members, production references and recoverable inputs by origin ID. Compare two independent directory walks and resolve differences. Accept only a frozen boundary with every entry classified for inspection or explicitly protected, no unresolved executable sources and a tested recovery method. Record the combined decision in `scope.json` and the node receipt.

## 2 · Find every way the wrong design can be selected or taught

### 2.1 · Turn the full instructions into decisions

- **Specific** — Derive rules.json from the actual root AGENTS.md, applicable nested guidance and Joey’s decisions. Give the overriding purpose, each numbered rule and each additional operational instruction an applicability condition, positive example, violation and required proof.
- **Measurable** — Diff indexed headings and clauses against the pinned originals. Require 34 numbered rules on this baseline, the overriding rule and every unnumbered section. Record scope, precedence, contradictions and any later changes.
- **Achievable** — Coordinator using the live instructions, project decisions and source references. Requires 1.1.
- **Relevant** — Stop an abbreviated handoff or old approval from silently weakening the standard.
- **Time-bound** — 25–50 active minutes after readiness, uncorrected.
- **Execution** — Pin versions. Separate binding instructions, facts and preferences. Resolve conflicts by authority and scope. Flag any material ambiguity before judging it.

### 2.2 · Trace everything an agent might follow

- **Specific** — Build guidance.json from nested instructions, plans, TODOs, claims, logs, task queues, generator prompts, example solutions, comments, fixture expectations, receipts and their retrieval paths.
- **Measurable** — For each decision-bearing record capture whether it instructs, exemplifies, asserts success or only records history. Trace onboarding, search, resume and delegation to the source. Flag any path that treats a preview, projection or subset test as sufficient.
- **Achievable** — Guidance worker using document parsers and handoff readers. Requires 1, 2.1.
- **Relevant** — Remove the precedents that taught future agents to repeat the failure.
- **Time-bound** — 35–70 active minutes after readiness, uncorrected.
- **Execution** — Index by rule, reference and meaning. Inspect duplicate and contradictory records. Simulate a fresh handoff and record which instructions win.

### 2.3 · Index methods and state changes

- **Specific** — Produce symbols.jsonl and edges.jsonl for every owned definition, top-level action, callback, reducer, embedded script, rule table, persistent write and generated equivalent. Index external interfaces and identify unused definitions too.
- **Measurable** — Reconcile parser ranges with all executable regions and entry points. Trace imports, event wiring, reflection, workers, injected scripts, feature flags and native bridges. Every uncovered span or computed target gets explicit review and a resolution path.
- **Achievable** — Code worker using available syntax parsers, local indexes and manual review of unknown syntax. Requires 1, 2.1.
- **Relevant** — Detect behavior hidden in small methods, mixed files and unnamed callbacks.
- **Time-bound** — 60–120 active minutes after readiness, uncorrected.
- **Execution** — Extract definitions and effects. Join callers and writers to files and artifacts. Record unreachable, dynamic and unparsed cases separately.

### 2.4 · Prove who controls each capability

- **Specific** — From symbols and edges create authority.json mapping every campaign and entry mode to its actual renderer, inputs, movement, actions, character state, combat, inventory, world, save, sync and interface owners.
- **Measurable** — Trace a command through validation, execution, mutation, rendering and reload. Compare normalized syntax, literal lists and state writes across unrelated names. Flag parallel rule owners, copied dispatchers, unsupported subsets, bypasses and campaign-specific exceptions even if the UI matches.
- **Achievable** — Architecture worker using call graphs and structural comparisons. Requires 2.3.
- **Relevant** — Enforce rules 2–8 and 13–17 independently of appearance or matching results.
- **Time-bound** — 45–100 active minutes after readiness, uncorrected.
- **Execution** — Start at all launch, resume, import and fallback paths. Follow effects in both directions. Distinguish content parameters, format readers and genuine competing implementations.

### 2.5 · Trace reproduction and false success

- **Specific** — Build producers.json linking source inputs, generator defaults, manual edits, caches, old build roots, tests, release scripts, status writers and acceptance claims to every product and future content path.
- **Measurable** — Reverse-trace all artifacts and completion claims. Find code or examples that recreate forks, cut features, rely on silent defaults, skip coverage, or grant success on a narrow check. Match each to the exact source that would need changing.
- **Achievable** — Build worker using script inspection, task registries and existing build evidence. Requires 2.2, 2.3.
- **Relevant** — Stop an old template, test or updater from restoring the defect after deletion.
- **Time-bound** — 40–90 active minutes after readiness, uncorrected.
- **Execution** — Compare clean and cached selection rules without running untrusted code. Map invalidation and publication paths. Record any unverifiable producer as unresolved.

### Integration 2 · rules-and-owners.json

Coordinator with an independent reviewer, after 2.1, 2.2, 2.3, 2.4, 2.5. Allow 30–60 active minutes, uncorrected. Join each applicable instruction to its implementations, callers, guidance, counterexamples and verification. Reverse-walk from every shipped entry and forward-walk from every source. Accept only when all symbols, executable data and decision sources have a disposition or a named challenge in branch 3. No unreachable code disappears from the ledger. Record the combined decision in `rules-and-owners.json` and the node receipt.

## 3 · Challenge the implementation in the game and in the workflow

### 3.1 · Build an independent capability census

- **Specific** — Using rules.json, actual campaign definitions, builder choices, level data, gameplay handlers and source requirements, derive expected.json. Include relevant contexts, lawful restrictions, status effects, grants, costs and saved transitions for both party slots.
- **Measurable** — Compare the union of declared, earned, displayed and executable capabilities with each campaign’s exposed set. Include actions that disappear before reaching a menu. Account for every difference and record the independent basis for legitimate restrictions.
- **Achievable** — Rules worker using local catalogs and prior verified decisions. Requires 2.
- **Relevant** — Prevent a limited implementation from setting its own passing denominator.
- **Time-bound** — 40–90 active minutes after readiness, uncorrected.
- **Execution** — Enumerate expected cases outside the candidate engine. Factor equivalent contexts with evidence. Retain boundary combinations and negative controls. Resolve gaps from sources under rule 24.

### 3.2 · Follow actions and saves end to end

- **Specific** — Create actions.json from the capability census and disposable matched parties. Trace legal and illegal actions from controls through targeting, resource costs, resolution, effects, log, persistence and restored controls in every applicable runtime.
- **Measurable** — Compare every expected row to an observed owner and outcome or an explicit failure. Check both party members, optional rules, spent resources, inherited effects, pending choices, offline progress, retries, conflict recovery and prior save formats. Stored-only abilities must fail.
- **Achievable** — Gameplay worker using deterministic local fixtures and instrumented production entry points. Requires 3.1.
- **Relevant** — Demonstrate the same usable abilities and durable state across campaigns under rules 3, 7 and 8.
- **Time-bound** — 60–120 active minutes after readiness, uncorrected.
- **Execution** — Run paired inputs with controlled rolls. Save and reopen. Delay or interrupt the mock connection. Compare state changes and player choices including disabled or missing controls.

### 3.3 · Walk the actual 3D journey

- **Specific** — Create journey.json and redacted phone-size gameplay captures from normal start and resume. Compare Death House, Village streets, interiors, other campaigns and a newly generated example using the actual game.
- **Measurable** — Record map, camera, input, position and frame timing across doors, stairs, combat and return. Compare equal-distance steps at equal speed and actual frame gaps. Exercise the unresolved outside threshold, completed visit, return, survivor, locks and interruptions. Record any missing route, UI reset, invented gate, timing difference or unexplained loss.
- **Achievable** — Visual reviewer using existing in-game harnesses and disposable saves. Requires 2.
- **Relevant** — Enforce the experience in rules 1–7 and 26–34, including direct interaction and free travel where lawful.
- **Time-bound** — 50–110 active minutes after readiness, uncorrected.
- **Execution** — Trace both directions with taps and labels. Inspect visuals at phone sizes and compare to the reference. Check stale, offline and interrupted paths. Pin captures to the tested build.

### 3.4 · Challenge authoring and release assumptions

- **Specific** — Use guidance.json and producers.json to produce workflow.json. Probe authoring, automation, assignment, clean build, warm cache, onboarding, status and release decisions in isolation.
- **Measurable** — Bring a content-only change through the compiler. Account for hand edits, dropped input, arbitrary limits, duplicated assets and agent work. Try a stale receipt, missing screenshot, reused label, fork with matching visuals, a renamed clone and one unimplemented power. Record which checks wrongly accept them. Include a valid data-only variant.
- **Achievable** — Independent reviewer using disposable mutations and simulated release sinks. Requires 2.
- **Relevant** — Test the process that makes defects repeat under rules 9–34.
- **Time-bound** — 45–90 active minutes after readiness, uncorrected.
- **Execution** — Exercise the paths with synthetic inputs. Follow downstream claims without deploying. Capture accept and reject reasons, model work and evidence reused.

### 3.5 · Decide every finding and challenge the misses

- **Specific** — Join all static and behavioral evidence into decisions.jsonl with scope, exact spans, rule, observed mismatch, impact, source of recurrence, disposition, proposed action, reviewer and dependent breakage.
- **Measurable** — Run reverse queries for unclassified files, methods, rules, aliases, dormant branches and unstated exceptions. Review ambiguous groups and every proposed deletion independently. An unresolved item has a concrete next check and blocks removal of that unit. No unknown may count as cleared.
- **Achievable** — Coordinator and a reviewer independent of the implementation using grouped evidence. Requires 3.2, 3.3, 3.4.
- **Relevant** — Separate confirmed defects from useful data and legitimate restrictions before destruction.
- **Time-bound** — 45–100 active minutes after readiness, uncorrected.
- **Execution** — Group only equivalent cases. Challenge the strongest counterexample per group and split differing cases. Record decision evidence and compute remaining gaps.

### Integration 3 · findings.json

Coordinator with an independent reviewer, after 3.1, 3.2, 3.3, 3.4, 3.5. Allow 40–80 active minutes, uncorrected. Join each rule, entry, symbol and route to evidence and a decision. Independently challenge keeps, removals and claimed exceptions. Require a closed accounting of in-scope paths, action rows, operating modes and unresolved cases. Confirmed failures are valid audit results. Missing proof remains open and cannot count as conformity. Record the combined decision in `findings.json` and the node receipt.

## 4 · Remove the violations and expose all breakage

### 4.1 · Prepare an exact removal manifest

- **Specific** — Turn decisions and recovery evidence into removal.jsonl with root, path, file identity, before digest, exact symbols or ranges, related aliases, producers, action, preserved portions, dependents and expected failures.
- **Measurable** — Dry-run in an isolated copy. Reject drift, escaping paths, linked writes, blocked ownership, broad wildcard operations and protected data. Require a second reviewer to reconcile every condemned item to an operation and every operation to a finding.
- **Achievable** — Change owner and independent reviewer using scoped file operations. Requires 3.
- **Relevant** — Delete by demonstrated violation while preserving unique work.
- **Time-bound** — 35–70 active minutes after readiness, uncorrected.
- **Execution** — Seal the affected revision and approved edits. Compute reverse dependency order. Preview the damage and verify recovery before any destructive step.

### 4.2 · Retire invalid guidance and regeneration paths

- **Specific** — From removal.jsonl eliminate instructions, snippets, fixture expectations, success predicates, worker defaults, templates, generator output rules and cached decisions that reproduce or approve the rejected design. Produce retired.json.
- **Measurable** — Replay fresh and resumed task discovery in isolation. No actionable record should prescribe the removed approach. Preserve factual history with an explicit superseded reason and pointer, outside active recommendation paths. Verify generators cannot silently reintroduce it.
- **Achievable** — Guidance and build workers with disjoint manifest entries. Requires 4.1.
- **Relevant** — Remove the incentive and the mechanism for recurrence before changing gameplay.
- **Time-bound** — 45–100 active minutes after readiness, uncorrected.
- **Execution** — Freeze promotion. Retire active directives and misleading tests at the source. Invalidate affected derived guidance and record which consumers must be refreshed.

### 4.3 · Delete the actual implementations

- **Specific** — Apply reviewed operations to remove whole invalid files and offending portions of mixed files. Include duplicate gameplay logic, stale compiled outputs, dead branches, alternate entry points, fallback handlers and loaders. Emit removed.json.
- **Measurable** — Reconcile exact diff and per-operation receipts to the manifest. Check surviving shared logic, lawful content, old save data and protected paths. Disallow aliases, switches, hidden fallback, disabled copies, repackaging or replacement code during this pass.
- **Achievable** — Implementation workers using isolated writable project stages and the approved manifest. Requires 4.2.
- **Relevant** — Honor removal first even when consumers stop working.
- **Time-bound** — 60–150 active minutes after readiness, uncorrected.
- **Execution** — Recheck identities immediately before each operation. Remove upstream sources and all derived copies in scope. Invalidate caches and record actual changes. Isolate any inaccessible deployment for later replacement.

### 4.4 · List what is broken without repairing it

- **Specific** — Build breakage.json by comparing the removed tree to the baseline, all reverse dependencies, required player journeys, application entry points and previous save interfaces.
- **Measurable** — Collect all independent missing imports, lost behaviors, invalid schemas, failing checks and blocked build steps. Distinguish pre-existing failures, expected failures, collateral damage and checks prevented from running. Each has a rule, consumer and repair condition.
- **Achievable** — Verification worker using static imports, dry builds and targeted smoke checks in isolation. Requires 4.3.
- **Relevant** — Make the cost of removal visible before reconstruction.
- **Time-bound** — 25–60 active minutes after readiness, uncorrected.
- **Execution** — Collect errors without stopping at the first failed build. Traverse all blocked downstream consumers statically. Record gaps and preserve the unmodified failure report.

### 4.5 · Prove the removed design is gone

- **Specific** — Produce absence.json from a new inventory, code search, behavior ownership comparison and guidance lookup over the entire affected project, independent of the deletion script.
- **Measurable** — Check content digests, structural matches, writer paths, alternate starts, stale artifacts, templates, test assertions and search results. Verify old names alone cannot pass or fail the check. Require zero unexplained survivors or reactivation paths. Record unreachable external copies as outstanding until contained.
- **Achievable** — Independent reviewer using a separate scanner and the frozen finding list. Requires 4.4.
- **Relevant** — Prevent a repair from merely concealing remnants.
- **Time-bound** — 35–80 active minutes after readiness, uncorrected.
- **Execution** — Re-enumerate, compare and challenge deleted patterns. Return any survivor to its exact manifest entry, repeat affected checks, then freeze the clean baseline and full breakage list.

### Integration 4 · removal-proof.json

Coordinator with an independent reviewer, after 4.1, 4.2, 4.3, 4.4, 4.5. Allow 30–75 active minutes, uncorrected. Compare the approved manifest to the post-removal snapshot. Independently rescan remaining code, documentation, outputs and regeneration paths. Verify the recorded breakage and preservation of protected inputs. Require zero surviving or recoverable active copies of condemned behavior before authorizing replacement. A broken build is allowed here. Record the combined decision in `removal-proof.json` and the node receipt.

## 5 · Rebuild one game and make regressions block release

### 5.1 · Specify one owner per behavior

- **Specific** — Use breakage.json, source requirements and the retained shared systems to define contracts.json. Specify each canonical interface, allowed content inputs, caller, state owner, migration and acceptance scenario.
- **Measurable** — Map every breakage and lost feature to an implementation responsibility and direct check. Compare all campaign paths. Require one authority for each operation, no capability subset, no invented progression gate and no campaign rule hidden in an adapter.
- **Achievable** — Coordinator with technical reviewers using the surviving call graph. Requires 4.
- **Relevant** — Rebuild from player requirements and compatible prior work under rules 2–17.
- **Time-bound** — 40–90 active minutes after readiness, uncorrected.
- **Execution** — Find the surviving owner, extend it where possible and specify a shared replacement only where unsuitable. Pin data-only boundaries, version compatibility and measurable behavior.

### 5.2 · Make the rules executable

- **Specific** — From contracts and findings create reusable checks for ownership, coverage, generating content, tests, task closure and release. Extend existing enforcement where suitable. Emit controls.json with the checks that require independent judgment.
- **Measurable** — Prove the checks fail on a missing action, renamed fork, divergent state writer, false completion receipt, stale artifact, skipped review and sample-only evidence, and pass on valid content, a storage reader and a legitimate locked door. Recheck bypass attempts through every build and publication path.
- **Achievable** — Verification worker using synthetic mutations, local scripts and disconnected publishing fixtures. Requires 5.1.
- **Relevant** — Prevent recurrence even when future agents ignore prose.
- **Time-bound** — 60–120 active minutes after readiness, uncorrected.
- **Execution** — Bind rules to inputs and provenance. Protect the checks from self-approval or silent weakening. Wire them before significant work, at handoff, on changes and before release. Record negative controls.

### 5.3 · Restore one complete playable journey

- **Specific** — Restore the shared path and necessary data-only migrations for an existing party walking from the House through the Village, entering an interior, using abilities, fighting, returning, saving offline and resuming. Record example.json.
- **Measurable** — Require the real controls, one rules owner, restored camera and state continuity, unchanged earned capabilities and a lawful route back. Exercise unresolved and resolved exits, interrupted migration, pending sync and duplicate retries. Compare actual phone-sized views, results and timings before expanding.
- **Achievable** — Shared-system workers using approved interfaces, prior save fixtures and the actual app. Requires 5.1.
- **Relevant** — Prove the central failure is repaired before scaling under rules 26–30.
- **Time-bound** — 90–180 active minutes after readiness, uncorrected.
- **Execution** — Restore only canonical owners and content connections. Test a nontrivial existing party with spent powers. Inspect the full round trip and any lawful exceptions. Record before and after evidence.

### 5.4 · Repair every remaining consumer

- **Specific** — Use the proven example, controls and breakage list to reconnect every remaining campaign, generator, entry mode, offline and desktop reader, save format, action, interaction and build flow. Produce repairs.json.
- **Measurable** — Reconcile all rows to actual functional checks. Repeat affected capability, workflow, movement and save comparisons. Include old campaigns and a new content-only pack. Require zero unresolved regressions, hidden omissions, alternate owners or accepted failures.
- **Achievable** — Implementation workers using shared interfaces and a dependency-ordered queue. Requires 5.2, 5.3.
- **Relevant** — Restore the whole game after removal without retaining a parallel gameplay engine.
- **Time-bound** — 90–210 active minutes after readiness, uncorrected.
- **Execution** — Group repairs by shared owner. Migrate formats without changing existing saves in place. Regenerate outputs in isolation and recheck all affected consumers and evidence.

### 5.5 · Verify the exact release candidate

- **Specific** — Create candidate.json for the real staged application, offline payload, desktop counterpart, compiled content and active handoff rules, with input digests, evidence IDs and release decision.
- **Measurable** — Compare clean and warm builds at the payload level. Inspect the final packaged scripts and assets. Run the three challenge sets from 3.2–3.4 against the candidate, including a previous-version upgrade. Verify all missing, failing or stale proof blocks promotion. No user data or live publication in this check.
- **Achievable** — Independent release reviewer using existing packaging checks, synthetic upgrades and phone-size gameplay. Requires 5.4.
- **Relevant** — Prevent source-only success from becoming a broken phone build.
- **Time-bound** — 50–110 active minutes after readiness, uncorrected.
- **Execution** — Pin the candidate. Inspect in-game evidence and reverse-map loaded owners to original sources. Verify status and publish path behavior with a mock destination. Return discrepancies to their owner.

### Integration 5 · acceptance.json

Coordinator with an independent reviewer, after 5.1, 5.2, 5.3, 5.4, 5.5. Allow 45–90 active minutes, uncorrected. Match the clean baseline, repairs, negative checks and in-game evidence to the same candidate. Require every gap resolved, every applicable route demonstrated and every release path subject to the same decision. Reject stale results and missing evidence. Hand over an independently reviewed candidate and the permanent checks. Record the combined decision in `acceptance.json` and the node receipt.

## Root integration · audit.json

**Owner** — Coordinator and independent release reviewer after 1, 2, 3, 4 and 5. Allow 60–120 active minutes, uncorrected. Start from the five frozen results and each reviewer’s evidence. Reconcile all rule IDs against the current AGENTS.md and every path, symbol, actionable precedent, producer, shipped owner, removal, breakage and repair. Reconcile changes since the initial inventory, including audit tools and new outputs. Invalidate stale or context-mismatched checks and rerun only the affected comparisons. Require a complete real-game example, independent visual review, owner and behavior parity across campaigns, save compatibility, no surviving condemned behavior and zero unaccounted in-scope gaps. Report protected entries and the limits of the method separately.

Require the same decision to gate task completion, generation, packaging, desktop activation and Android publication. A failing or absent result must stop promotion. When executing a playable release under the existing project procedure, bind this decision to the exact signed payload, verify the staged and published identities, record any prior deployed version still serving, and report delivery separately from functional evidence. Hold any release until the complete candidate passes.

Publish only redacted results in the root receipt, with coverage denominators, findings, rejected assumptions, residual risk, corrective diff, migration proof and the combined automation report. No broad claim of perfection follows from file counts. Keep the exact boundary, rule version and evidence available to the next agent. If a source changes, reopen the affected decision and downstream consumers. Recheck the entire boundary when provenance cannot narrow the impact.

## Execution order and continuation

**Repair checkpoint and release hold.** [5.4 review](../../evidence/production/architecture-audit/5.4/receipt.md) reconciles 596 criteria. The latest matching unsigned client and worker completed the 70-action trip at 390 pixels, including both psi spends, return and a cold reload. The 714 evidence inputs are intact. Some detached historical branches lack original creation or command history. Preserve both generations and require a trustworthy link before adoption. The remaining consumer reviews, grant coverage and prior-version upgrade have no full acceptance. Continue with current, risk-bearing controls first. Preserve individual review for the other criteria. Do not rerun retired launchers, infer missing progress, or promote the diagnostic. The coordinator recorded the decision in 5.4/checkpoint.json. The two final integrations and 5.5 are held pending 5.4.

**Retirement follow-up accepted.** The last two [supplemental batches](../../evidence/production/architecture-audit/4.3/reader-shells/receipt.md) removed misleading interfaces on 22 previously reviewed sources. Both independent replays matched. No reachable old campaign implementation was identified in the reviewed game and authoring paths. Reconciliation covers 16 decisions, 6,682 operations and 6,585 distinct paths. Recovery records, prior versions and all player data remain separate. Resume 5.4 evidence review only. The exact release candidate is still held.

**Scope recheck during 5.4.** The active compiler and registered automatic playtest now avoid a legacy factory. Its exported entry point still advertises calls to deleted replay and movement methods. No current route to the old gameplay was observed. Hold reconstruction while the workers finish the narrow source and caller review, preserve the existing data readers and record any supplemental retirement. Preserve the 5.3 result and 5.4 checkpoints separately. Release remains held.

**5.4 scope update.** The joined review tracks 596 affected check references including 31 additional consumers. Counts describe review scope only. Independent review accepted 24 specific historical reader replacements and one ordered-class comparison. The common engine exercised both campaigns, a further adventure registered from data alone and a second offline party. Some older detached saves lack the original character and decision history. Preserve both copies, keep recovery evidence separate from playable migration and retain the release hold.

**Reconstruction resumed under the removal amendment.** The 14 approved decisions and recovery records now cover 6,585 distinct paths, including the old desktop and Bell controllers. [Review](../../evidence/production/architecture-audit/4.5/legacy54.md) checked both latest batches independently. The 5.3 inputs remained intact. Preserve that result separately. A further five dynamic test dependencies bring the total for 5.4 to 565. Historical recovery gaps remain open.

**Reconstruction paused.** Reviewing the remaining experiment consumers revealed dormant rest and transition commands in a module formerly classified as a data dependency. Preserve the twelve-batch and 5.3 snapshots at their original hashes. Reopen this removal scope and independently verify the remaining legacy dependencies before resuming 5.4. The approved player journey has no dependency on this experiment.

**One journey accepted for expansion.** [Independent review](../../evidence/production/architecture-audit/5.3/receipt.md) joined both phone widths, synthetic and archived QA progress, timing and interrupted sync. The shared campaign implementation can now expand to remaining authored data, earlier formats, entry points and consumers. Release remains held pending 5.4, 5.5 and integration.

**Controls accepted for development.** [Managed-path checks](../../evidence/production/architecture-audit/5.2/receipt.md) recorded 67 expected outcomes including 21 isolated approval and refusal cases. Subsequent candidate inputs need their own evidence. An active production approval does not exist. The 5.3 journey still needs real timing validation.

**Shared reconstruction started.** The reviewed [owner contracts](../../evidence/production/architecture-audit/5.1/receipt.md) cover 15 responsibilities, 27 findings, 115 sources, 541 potentially affected checks and 2,049 lookup identities. All 34 starting inputs matched. Code76 owns the single runtime and content connection. Inventory76 owns loading, packaging, migration and offline recovery. Guidance76 owns permanent controls and phone UI. Chat 1 reviews the evidence. Preserve both old storage histories. No shipping or expansion until the relevant checks pass.

**Removal supplements accepted.** Two more reviewed batches removed 32 dormant code ranges. Chat 1 matched the original ten-batch proof, both supplementary journals, the 4.4 amendments, the independent scan and all final path states. Across 5,510 operations there are 5,334 retired and 128 edited paths. All 5,462 original paths have a recovery record. [Removal decision](../../evidence/production/architecture-audit/4/receipt.md) applies only to this checkout. Refresh the owner contracts before reconstruction.

**Clearance reopened before implementation.** Comparing planned interfaces with surviving callers found dormant expedition and control overrides in two shared UI files. The original ten-batch proof stays frozen at its recorded digest. Author no runtime changes until a separate removal-only amendment, fresh absence finding and updated breakage decision close this gap. Continue owner analysis in parallel.

**Removal independently accepted.** Chat 1 joined all ten manifests, journals and two independent comparisons, checked all final paths and nine sealed recovery hashes, and accepted only the cleaned working checkout. Evidence in `4/removal-proof.json` binds 5,498 operations and the 27 open breakage findings. The installed client, service, rollback, update feed and three inactive historical handoffs stay isolated. Only shared-owner design is starting. No release approval.

**First three removal batches applied** — The [decision review](../../evidence/production/architecture-audit/3.5/receipt.md) and [joined findings](../../evidence/production/architecture-audit/3/receipt.md) support exact operations. The first 3,311 actions, 17 supplemental source edits and 200 retired aliases changed 3,513 distinct paths, including 3,431 whole-file removals. Every action was journaled. The working project has missing dependencies by design. Additional controller, packaged artifact and release selections are under review. No replacement is permitted until the independent check passes. The running release, installed game, feed, rollback and protected data are held outside the working changes.

**Ownership and challenge results reviewed** — [Integration 2](../../evidence/production/architecture-audit/2/receipt.md) verified 33 input pins, 65 clauses and the challenge index. [Capabilities](../../evidence/production/architecture-audit/3.1/receipt.md), [actions](../../evidence/production/architecture-audit/3.2/receipt.md), [travel](../../evidence/production/architecture-audit/3.3/receipt.md) and [workflow](../../evidence/production/architecture-audit/3.4/receipt.md) identify failures for removal. Grouped authority differences form findings, not individual proofs of ability failure. The current gameplay proposal is v4. Only historical facts in the eight receipts survive unchanged. Reassess against the actual removal diff before reconstruction.

**Boundary accepted, removal still under review** — [Inventory integration](../../evidence/production/architecture-audit/1/receipt.md) covers 204,045 identities including one installed unit. Both recovery receipts verified. The 578 outstanding metadata entries now have classifications. Five private scripts remain protected, with only their public integration paths subject to inspection. New and changed files require a final delta. [Ownership](../../evidence/production/architecture-audit/2/receipt.md) and the [matched gameplay challenge](../../evidence/production/architecture-audit/3.2/receipt.md) are under independent review. Initial removal rehearsals prepared exact edits in 54 gameplay and 40 guidance files, plus 659 inactive copies. All are provisional until the reviewers finish checking embedded facts and dependencies. Supersede the unsafe first gameplay draft.

**Scope and rules accepted** — See [root evidence](../../evidence/production/architecture-audit/1.1/receipt.md), [census](../../evidence/production/architecture-audit/1.2/receipt.md) and [rules](../../evidence/production/architecture-audit/2.1/receipt.md). Coordinator verified the active desktop entry and the 34 numbered rules, exception and additional sections. The phone and rollback are protected deployment surfaces. The initial 8,618-file recovery rehearsal passed. Challenge evidence is provisional pending integration. The synthetic outside case failed and actual Village street and inn captures were reviewed at phone size. No changes to live data or gameplay.

**Inventory checkpoint** — Two independent enumerations agree on 204,044 checkout entries. The additional service unit was accounted for by metadata. Review private provenance, wrapped payloads and active copies before clearance. The first ownership trace finds ending checks in both the source and the destination. The current state does not authorize a rebuild.

**Execution opened** — Joey authorized the tree. Three Astra 6.3 Low roles own inventory and recovery, guidance and release evidence, and code ownership. Preparation may proceed in parallel from approved public inputs. Review results in dependency order. Keep replacement work locked until integration 4 independently passes.

Use at most three simultaneous worker assignments in this proposed schedule plus coordinator review. Each row waits for the previous row in this conservative schedule. The dependency column in the index permits earlier starts where capacity allows. Serialize access to a shared staging tree, emulator or release tool. Use immutable inputs and isolated outputs when working in parallel.

| Window | Eligible work in this schedule | Handoff |
|---|---|---|
| A | 1.1 | Bound project roots |
| B | 1.2, 2.1 | Metadata and requirements |
| C | 1.4 → 1.3 → 1.5 → 1 | Safe inventory and recovery |
| D | 2.2, 2.3 | Guidance and executable sources |
| E | 2.4, 2.5 → then integrate 2 after both | Owners and producers |
| F | 3.1, 3.3, 3.4 | Expected capabilities, visual evidence and workflow challenges |
| G | 3.2 → 3.5 → 3 | Findings with independent decisions |
| H | 4.1 → 4.2 → 4.3 → 4.4 → 4.5 → 4 | Removal, breakage and independent absence check |
| I | 5.1 → then 5.2 and 5.3 in parallel | Shared interfaces, guard checks and one proven journey |
| J | 5.4 → 5.5 → 5 → root | Repair coverage and final verification |

**First action on execution** — refresh the root instructions and applicable handoff claims, then start 1.1. Hold deletion until 4.1 passes. Hold implementation of replacements until integration 4 passes. If the audit finds a material conflict, record it immediately. Keep searching unaffected areas while the issue is resolved.

**Automation and usage** — Log repeated steps by task ID with `python3 -B tools/automation.py architecture-audit note`. Track intervention and cached input, uncached input and output per worker and coordinator, marking unavailable readings explicitly. Carry observations through every handoff. At integration use `python3 -B tools/automation.py architecture-audit report` with branch files where applicable. Favor indexing once and rechecking changed inputs, owners, consumers and evidence. Preserve independent review of consequential findings.
