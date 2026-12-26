# Automated Android release pipeline · Brain Tree XX

**[Scope for #74](universal-effects.md#supported-campaigns).** For #74 use a distinct package, disposable key and storage, without activation or publishing. Verify isolation and supported upgrades with synthetic saves. This does not relax the existing phone pipeline or authorize a production baseline change. Earlier results retain their original scope. This instruction governs conflicting historical steps for #74 only.

## Brief and scope

Revision 1 · release-auto · Plan and implement. The player gets a single compatible update through the existing ZeroTier channel. A resumed release must never overwrite, resend or skip a decision. Developers should run one reusable command with explicit independent decisions, seeing the changed files, required evidence, safety stops, and receipt. Meter release work separately from feature work starting with the next authorized update. Keep usage low. No new APK, production changes, signing, private save inspection or service changes for this tooling task.

N = 3 and M = 2. Nine leaves, four integrations and 13 nodes, fully expanded. IDs give depth and parent by removing the last component. Single digits belong to root. Chat 1 coordinates and accepts. Three Astra Low workers in parallel with a freed slot for metering if needed. Estimates below are **uncorrected** active minutes, low confidence. Finish this session with no supplied deadline. Waits for checks and dependencies are separate. Real release savings and device delivery depend on a later release.

## Contract

Use the reviewed 0.161 process, prior signed APKs, existing offline candidate, recovery tool, signed publisher and receipts. Keep shared code in tools/release/ and private per-version evidence in private/releaseN/. The runner supplies plan.json with code, version, prior, from, to, predecessor, priorSigned, installed, installedSha, author and backup. Derive trust from prior decisions, signed bytes and approved candidate. Treat this interface as an available reference now. Commands accept N first. Preserve independent approval of the build and signed APK. Review feature-specific evidence separately from repeatable release checks. Reject unexpected changes and stale proof. Rehearse with disposable fixtures and existing receipts only.

## SMART leaf record

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Derive the approved baseline and changed inputs for the next candidate. | Compare the enrolled prior digests and classify scoped changes. Reject drift and retain a delta receipt. | prep uses prior reviews and existing assembly. | Retire bespoke rewrites. | Start now, 4–9. | Read inventory, compare, verify controls. | complete |
| 1.2 | Assemble matching client, worker and reader with safe staging. | Verify all digests agree in an offline rehearsal and reject mismatched readers. | prep after 1.1 with candidate and unit tools. | Keep app and desktop compatible. | After 1.1, 4–10. | Parameterize assembly, verify stage boundaries. | complete |
| 1.3 | Preserve current and skipped-version queues, backup and recovery evidence. | Verify synthetic saves and retained journals or stop on incompatible identity. Keep evidence private. | prep after 1.2 with save probes. | Prevent lost progress. | After 1.2, 3–7. | Bind synthetic checks to candidate. | complete |
| 2.1 | Replace per-version verification with a reusable policy. | Check existing predecessor, changed proof and rejected invalid transition in isolated cases. | review uses 161 contract. | Keep signoff meaningful. | Start now, 4–9. | Derive paths and enforce reviewed artifacts. | complete |
| 2.2 | Bind build and signing to separate independent decisions. | Fail on stale digest or missing approval. Require installed identity and exact APK assets. | review after 2.1 uses package audit. | Prevent unreviewed releases. | After 2.1, 4–10. | Produce drafts, verify signatures, record explicit decisions. | complete |
| 2.3 | Connect packaging and publisher to approved reader and feed. | Check reviewed inputs, hashes and actual target dependency. No live writes in rehearsal. | review after 2.2, reference 1 interfaces. | Remove hardcoded release changes. | After 2.2, 3–7. | Route gate and replace fixed references. | complete |
| 3.1 | Implement release command, safe versioning and backup. | In isolation choose next code once and require recovery before release. Log a compact checkpoint. | runner uses current feed and supplied contract. | One command replaces repeated setup. | Start now, 4–9. | Discover state, prepare inputs, run diagnostics. | complete |
| 3.2 | Resume through both decisions, staging, signing, activation and receipt. | Demonstrate pause, retries and published receipt without duplicate submission in mock execution. | runner after 3.1 with agreed APIs. | Minimize recurring work and failures. | After 3.1, 5–12. | Save progress, verify phases and report exceptions. | complete |
| 3.3 | Record release-only token costs and compare next update with 160 and 161. | Fixture checks must distinguish cached, uncached, output and gaps. No fake savings for unavailable measurements. | metering worker or runner after 3.1. | Verify usage reduction. | After 3.1, 4–9. | Wire start, receipt and reporting, document scope. | complete |

## Integration and execution

| Node | Integration and acceptance | Owner and allowance |
|---|---|---|
| 1 | Join 1.1–1.3. Validate evidence and compatibility against the candidate before consuming it. | Chat 1 after branch, 2 minutes. |
| 2 | Join 2.1–2.3 and 1. Validate author separation and binding of the release to artifact digests. | Chat 1 after both, 2 minutes. |
| 3 | Join 3.1–3.3 with 2. Trace one safe rehearsal, resumability and cost collection. | Chat 1 after branch and gates, 2 minutes. |
| root | Join 1, 2 and 3. Verify command, previous receipt, release instructions, measurement handoff and merged automation. | Chat 1 after all joins, 2 minutes. |

Branches may implement against the agreed interfaces before dependent integrations finish. Scheduling uses only the blocking links above. No release is authorized by these fixtures. Preserve old evidence. Actual acceptance of a future APK and measurement of its savings are independent of the rehearsal.

## Decisions and continuation

Use the existing owner procedure for shared release code. The release channel reported 0.161 installed at planning. Record rehearsal artifacts and deviations here.

The prep, review and runner workers own branches 1, 2 and 3 respectively. Release checks use the prior signed decision, candidate and installed receipt. The feature record requires actual gameplay evidence plus movement timing when movement is affected. Backup source fingerprints for release tooling are under private/release-pipeline/baseline/. This is an implementation reference only.

The 0.161 desktop inventory does not fully enumerate client-only movement files. Preparation will capture both source and artifact changes with an initial installed-source baseline. The runner will preserve the exact previous client, start a release against an explicit predecessor, and avoid reusing stale evidence. Skipped upgrades use the last reported installation independent of the latest publication.

The runner's mock process test covered a single bump, stale decisions, drift before approval, prior HTML handling, lost replies and no blind retries. Read-only inspection of the enrolled feed selected 161 as both installed and published, with 162 next. No version was reserved. See private/release-pipeline/runner/fixture.log. A fourth Astra Low worker took 3.3 when the runner slot became available.

## Acceptance and handoff

**1 complete.** Accepted the three preparation leaves against tools/release/delta.cjs, prep-common.cjs, desktop.cjs and save.cjs. The initial source list at private/release-pipeline/baseline/161.json is pinned. Subsequent lists come from the prior approved delta. The isolated 162 candidate compared 20 desktop paths and preserved six queued operations each from 160 and 161. Recovery used two synthetic copies with nine pending operations. See private/release-pipeline/prep/162/ and prep/current.log. The negative checks exercised client changes, reader drift and changed historical decisions.

**2 complete.** The reusable review.cjs and signed.py, architecture gate and Android scripts bind candidate, package, reader, prior receipt and feature evidence. The 162 rehearsal rejected a stale digest and staged 327 matching reader files in a disposable copy. The feature assertions, installation and recovery manifest in that rehearsal were synthetic. Signed decisions, wrong author, altered evidence, selection, publication and repeat controls were checked with fixtures. See private/release-pipeline/review/receipt.md and stage.log. Signing inspection now compares the subprocess digest directly. The next actual signed APK must pass this path.

**3 complete.** The release executable and tools/release/runner.py implement preparation, two explicit decisions, signing, desktop activation, a dry run, publication and a receipt check. Runner process fixtures covered repeat invocation, skipped upgrades, changed inputs, prior HTML, signing recovery, lost responses and duplicate prevention. Usage fixtures exercised session boundaries, deltas and incomplete counters. Status and report were exercised on the checkout. See private/release-pipeline/runner/fixture.log, tools/release/usage-test.py and tools/release/USAGE.md.

**Root complete for implementation and offline rehearsal.** The [runbook](../../tools/release/README.md) and AGENTS.md direct subsequent updates through this pipeline. The installed build remained 0.161 throughout, with no live signature, deployment, release request or service change. The staged rehearsal and simulated final steps cannot establish a real delivery. New native code, pack generations and desktop file membership changes still require compatibility review. Resume a failed preparation with the documented command, and stop on an ambiguous submission until reconciled.

**Historical V1 procedure, superseded by V2.** Read the receipt first. For 161 still current, begin the authorized update with `./release next --after 161 --author AUTHOR`. Keep unrelated work out of the measurement. Include any release-only workers with their own counters. After the matching receipt run `./release report 162`. Report differences in uncached input, cached input and output separately. Earlier release worker references lack release-only coordinator measurements. The first comparable full interval will serve as the next baseline. No savings are observed yet.

**Automation.** The combined report and implementation counters are in private/release-pipeline/automation.md and implementation-usage.json. Reusable source comparison, upgrade replay, approval binding, status recovery and cost reporting replace repeating the same steps by hand. Worker registration and substantive gameplay review remain explicit. No provider calls.

## Publishing Engine V2

Revision 2 · release-v2 · Plan and implement. Keep the V1 record above as history. N = 3, M = 2. Nine leaves and four integrations, all 13 nodes expanded. Root at depth zero has branches 1, 2, 3. Each leaf at depth two belongs to its first digit. Branches own evidence, review and delivery respectively. The corresponding V1 responsibilities continue under 1, 2 and 3.

**Goal.** Joey gets one compatible ZeroTier update with saves intact. One authorized invocation handles familiar releases, with no agent polling or manual flags for mechanical results. Pause for real judgment, incompatible evidence or uncertainty. Show the exact next action. A repeat cannot publish twice or silently choose another version. A tooling rehearsal never touches a live save, key, feed, service, version, trust anchor or phone. Use existing 0.164 and 0.165 observations, the repository release procedures and disposable fixtures. This task covers publishing. Expanded gameplay diagnostics and movement changes are separate. Minimize agent cost, no deadline supplied.

**Contract available to all branches.** Keep the V1 release files and CLI. Run from the repository root. For N after preparation, node tools/release/collect.cjs N emits one JSON object with files (repository-relative, including private/releaseN/auto/report.json), summary, movement, routine and reason. It exports synchronous validate(n,delta,report) returning that same object from independently checked evidence. Exact HTML and worker, both phone widths, recovery and applicable timing are mandatory. New visual or uncovered behavior needs actual independent review. Associate automated decisions with a distinct machine reviewer. Keep V1 author separation, review stages, package verification, cold and queued recovery proofs and enrollment. For known releases the runner invokes review.cjs N auto-build SHA and auto-signed SHA after inspecting each draft, with no fabricated human decision. A manually approved build may use automatic signed verification only when its bytes and existing identity checks match. Unrecognized or unsafe changes must stop before publishing. Only explicit ship --after P --author NAME authorizes that successor. Reuse the original single-writer lock and durable submission checkpoint.

**Schedule.** The interface above is a reference input, so no branch waits to start on another implementation. Each branch works down its own rows, then joins. All time windows below are **uncorrected**, uncertain active minutes after the listed prerequisites. Browser and subprocess waits are separate. Chat 1 coordinates, owns AGENTS.md, metering, runbook and final acceptance. Three Astra Low workers own the branches outside the adopted work queue. No live publishing. Detailed disposable evidence stays under private/release-v2/.

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Map exact source changes to tests using the release delta. | Cases for routine, movement, mixed and unknown paths select required checks or escalate. | proofv2, delta and V1 policy, none | Avoid unnecessary tests and uncovered changes. | Start now, 3–6 | Classify and record coverage. | complete |
| 1.2 | Collect game and restore evidence against exact artifacts. | Exercise 320 and 390 offline. Require cold restoration and the long and interrupted journeys for movement. Retain screenshots. | proofv2, 165 harness, after 1.1 | Replace manual assembly. | After 1.1, 6–14 | Reuse the replay on a disposable candidate and record results. | complete |
| 1.3 | Validate the automatic evidence record independently. | Reject missing, mismatched or stale files and broken assertions. Unfamiliar visual changes require inspection. | proofv2, checked fixtures, after 1.2 | Avoid trusting arbitrary success flags. | After 1.2, 4–8 | Recompute the verdict from bound outputs and test negative controls. | complete |
| 2.1 | Define automated eligibility and role identity for the V1 decision records. | Original approvals remain readable. Reject self-review, bad scopes and unsupported evidence. | reviewv2, current gate, none | Preserve review integrity. | Start now, 3–7 | Extend both policy and record construction. | complete |
| 2.2 | Verify approved build and signed package independently. | Fail on stale proofs, substituted package or unexpected native changes. Preserve separate manual decisions. | reviewv2, existing inspection, after 2.1 | Automate deterministic comparisons. | After 2.1, 5–10 | Reconstruct and verify exact bytes at both stages. | complete |
| 2.3 | Exercise the policy and interrupted decision recovery in isolation. | Identical retries succeed, conflicting retries fail, no real trust changes. | reviewv2, synthetic decisions, after 2.2 | Remove avoidable agent retries. | After 2.2, 3–6 | Retain positive and negative cases. | complete |
| 3.1 | Add a resumable single command around the locked runner. | One call can complete a routine case. Missing reviews stop with an actionable result. | shipv2, existing process fixtures, none | Minimize calls. | Start now, 6–12 | Bind the exact predecessor and reuse V1 operations. | complete |
| 3.2 | Repair the receiver startup race and handle interruptions. | Delayed healthy startup succeeds, wrong process blocks, interrupted submission never resends. | shipv2, service fixture, after 3.1 | Eliminate repeated manual recovery. | After 3.1, 3–7 | Check health with bounded retries and reconcile known receipts. | complete |
| 3.3 | Automate receipt observation and concise results. | Distinguish published, staged and installed. Timeouts and changed feeds cannot resend. | shipv2, mock feed, after 3.2 | End agent polling. | After 3.2, 3–7 | Integrate optional waiting and metering, test transition paths. | complete |

| ID | Children | Integration and evidence required | Owner and window after children | Status |
|---|---|---|---|---|
| 1 | 1.1–1.3 | Exercise real collector and validator on disposable test data and compare selected paths and pins. | proofv2, 2–4 | complete |
| 2 | 2.1–2.3 | Verify both identities and independent signed inspection with isolated good and altered records. | reviewv2, 2–4 | complete |
| 3 | 3.1–3.3 | Run the command through disposable publication and replay with startup, resume and receipt faults. | shipv2, 2–4 | complete |
| root | 1–3 | Join all interfaces, reconcile V1 and V2 instructions and counters, inspect proof and exercise the combined path in isolation. Check live state is unchanged. | Chat 1, 5–10 | complete |

### Integration and handoff

**Accepted for tooling use.** All 13 nodes have disposable evidence. The [runbook](../../tools/release/README.md) and [coordinator instructions](../../AGENTS.md#playtest-delivery) replace the routine manual sequence. The next authorized update can use the known predecessor 165. The live channel remained at 0.165 INSTALLED with no 166 plan. No game, save, enrollment or live delivery changes were made in this rehearsal.

* **1** used the archived game with synthetic saves on two phone widths. Both cold restores and the interrupted route succeeded. The two fresh 100-square 3× captures restored correctly but had maximum frame gaps of 55.6 and 64.1 ms. Both correctly failed the movement gate at 50 ms. No movement acceptance was issued. Stale or incomplete evidence was rejected. See private/release-v2/proof/results.md.
* **2** retained the V1 baseline and exercised V2 review, identity separation, tamper rejection, signed inspection and interrupted approval recovery with synthetic enrollment and package inputs. Only matched version-only repackaging and narrowly bounded diagnostic outbox settings qualify for automated build review today. See private/release-v2/review/receipt.md.
* **3** ran ten isolated runner scenarios including exact manual resume, delayed startup, wrong process, lost response, replay, signature recovery and receipt observation. No duplicate submission. See private/release-v2/ship/test.txt.
* **Root** joined real offline captures from a disposable candidate with a synthetic prior, the Python packager and independent validator. The joint check verified the compact review note, rejected a changed summary and rejected a missing capture. The usage test covers separate counters and unavailable readings. Service and delivery boundaries were simulated. Live V2 operation and token savings await a real authorized update.

**Combined automation report.** Evidence selection and reuse, cold journeys, review records, package inspection, safe startup recovery, one-time submission, receipt watching and compact metering replace recurring coordination. New feature judgment stays with Chat 1. The remaining opportunity is to turn recurring manual findings into narrowly verified checks with rejection examples. Per-task observations and implementation counters are in private/release-v2/automation.md and implementation-usage.json. These are development readings, separate from release cost. Elapsed seconds include waits. Active time by leaf is unavailable. Coordinator readings are provisional and exclude the final response.

| Owner | Elapsed seconds | Calls | Uncached input | Cached input | Output |
|---|---:|---:|---:|---:|---:|
| proofv2 | 374 | 57 | 69,226 | 3,117,088 | 11,409 |
| reviewv2 | 441 | 37 | 43,552 | 1,818,566 | 8,063 |
| shipv2 | 201 | 24 | 34,996 | 1,004,227 | 7,717 |
| coordinator | 767 | 90 | 186,178 | 17,574,527 | 21,672 |
