# Campaign conversion · First private mechanics batch

[ANDND roadmap](../ROADMAP.md) · Brain Tree 3×2 · Revision 1 · Plan and execution

**Outcome** — Extract at least four source-reviewed decisions on distinct previously unconverted pages, covering three or more check forms. Each decision is a disposable mechanics fixture. Independently test positive, negative and denied paths. A conversion here does not approve an area, character, room, route, outcome or source page for play.

**Inputs and limits** — Read the Stage 8 review queue and its local primary source, after integrity checks. The 0.16 release, Stage 8 records and all real plays are read-only. The [regional plan](full-campaign-brain-tree.md) is a reference. Stage 6 hosting and the Stage 7 gate still constrain in-game deployment. No network, hosted DM, phone, release or shared engine edits.

**Contract** — The developer owns the offline conversion scripts and synthetic tests. Keep all source locators, interpretation, pinned expectations, fixtures, results and detailed traces in `private/campaigns/conversion/`. Publish only anonymous aggregate counts. Each reviewed row binds a page fingerprint, an exact cue, a reviewed context, a typed check and a limited success predicate. Each instance is separate. The [rules milestone](rules-expansion-brain-tree.md) owns the check and replay API. Its verified root blocks 3.1 and all dependent execution. The two trees share one implementer, so do not add their estimates to infer delivery dates.

## Execution schedule

All nine SMART leaves and four integrations are expanded. Windows give the order for one implementer. Estimated active effort is **13–35 hours**, including **4–8 hours** for integration. The first combined check at W8 accounts for **8–22 hours**. These are provisional engineering estimates, not elapsed times. No deadline or budget was set. No external wait is expected with the pinned inputs available. If they change, pause dependent checks and add review time before resuming. The next eligible row is the first unfinished row with verified inputs.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Reconcile the intake | — | W1 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 1.2 | 1 | 2 | Recover the printed context | 1.1 | W2 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 1.3 | 1 | 2 | Set the approval boundary | 1.2 | W3 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 1 | root | 1 | Reviewed inputs | 1.1 1.2 1.3 | W4 | 1–2 | complete | [Checks](../evidence/conversion/verification.log) |
| 2.1 | 2 | 2 | Compile the decision set | 1 | W5 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 2.2 | 2 | 2 | Refuse unsafe records | 2.1 | W6 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 2.3 | 2 | 2 | Verify isolation | 2.1 | W7 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 2 | root | 1 | Reproducible conversion | 2.1 2.2 2.3 | W8 | 1–2 | complete | [Checks](../evidence/conversion/verification.log) |
| 3.1 | 3 | 2 | Resolve reviewed checks | 2 | W9 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 3.2 | 3 | 2 | Enforce prerequisites | 3.1 | W10 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 3.3 | 3 | 2 | Reconstruct interruptions | 3.2 | W11 | 1–3 | complete | [Checks](../evidence/conversion/verification.log) |
| 3 | root | 1 | Independent play checks | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Checks](../evidence/conversion/verification.log) |
| root | — | 0 | Bounded conversion handoff | 1 2 3 | W13 | 1–2 | complete | [Checks](../evidence/conversion/verification.log) |

### 1.1 · Reconcile the intake

- **Specific** — Identify the exact Stage 8 queue and independently recover its eligible population.
- **Measurable** — Require the original 190 review-only pages, 19 missing families and unchanged source fingerprints. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the read-only queue, register, supplement and primary PDF. No prerequisites.
- **Relevant** — C1 protects the baseline against accidental widening.
- **Time-bound** — Start at implementation start. Finish in W1, 1–3 active hours.
- **Execution** — Check pins, compare membership and refuse a changed source. See the schedule for status and evidence.

### 1.2 · Recover the printed context

- **Specific** — Recover the original local text and rendered context for candidate checks.
- **Measurable** — Reproduce the selected page text fingerprints and locate each exact cue unambiguously. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the pinned source, local PDF tools and page coordinates. Requires 1.1.
- **Relevant** — C1 keeps bad transcription from becoming authority.
- **Time-bound** — Start after prerequisites clear. Finish in W2, 1–3 active hours.
- **Execution** — Inspect the printed context, locate the condition and record its limits privately. See the schedule for status and evidence.

### 1.3 · Set the approval boundary

- **Specific** — Write a private review ledger for at least four isolated checks from distinct pages.
- **Measurable** — Require an explicit prerequisite, ability, DC, scope limit and independent expectations for every accepted row. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the private review and typed rules specification. Requires 1.2.
- **Relevant** — C1 distinguishes a usable check from the unconverted surrounding scene.
- **Time-bound** — Start after prerequisites clear. Finish in W3, 1–3 active hours.
- **Execution** — Keep unsupported effects outside the contract and seal the review revision. See the schedule for status and evidence.

## 1 · Reviewed inputs

**Integration** — W4, 1–2 active hours. Requires 1.1, 1.2, 1.3. The module developer will join the frozen intake, inspected evidence and private review ledger by page and decision.

**Acceptance** — Pass when every decision has one approved interpretation, clear limits and a verified primary source. Record the combined result in the evidence linked in the schedule.

### 2.1 · Compile the decision set

- **Specific** — Construct a deterministic private batch with one typed check per approved decision.
- **Measurable** — Two independent builds must produce identical bytes and preserve reviewed type, ability and DC. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the sealed ledger and local Python runtime. Requires 1.
- **Relevant** — C2 makes every conversion reproducible.
- **Time-bound** — Start after prerequisites clear. Finish in W5, 1–3 active hours.
- **Execution** — Resolve each locator, sort stable IDs and serialize canonical records. See the schedule for status and evidence.

### 2.2 · Refuse unsafe records

- **Specific** — Validate content and authority before exposing any compiled record.
- **Measurable** — Reject changed sources, unknown fields, duplicated decisions and approval inflation without publishing a partial batch. Record results in the scheduled evidence.
- **Achievable** — The module developer works using mutations of reviewed or synthetic data. Requires 2.1.
- **Relevant** — C2 prevents an unsafe conversion from silently taking effect.
- **Time-bound** — Start after prerequisites clear. Finish in W6, 1–3 active hours.
- **Execution** — Test each malformed input and retain the last accepted output. See the schedule for status and evidence.

### 2.3 · Verify isolation

- **Specific** — Separate private inputs, compiled decisions and traces from the public results.
- **Measurable** — Require private permissions and a closed aggregate output shape on success and error. Record results in the scheduled evidence.
- **Achievable** — The module developer works using filesystem permissions, captured output and release checksums. Requires 2.1.
- **Relevant** — C2 limits disclosure and protects existing installations.
- **Time-bound** — Start after prerequisites clear. Finish in W7, 1–3 active hours.
- **Execution** — Compare the output to the whitelist and test a failure containing a synthetic sentinel. See the schedule for status and evidence.

## 2 · Reproducible conversion

**Integration** — W8, 1–2 active hours. Requires 2.1, 2.2, 2.3. The module developer will combine the deterministic compiler, refusal suite and private output checks.

**Acceptance** — Pass when two builds agree, malformed cases are refused and no source detail enters public evidence. Record the combined result in the evidence linked in the schedule.

### 3.1 · Resolve reviewed checks

- **Specific** — Bind the compiled cases to the verified rules root and disposable characters.
- **Measurable** — For each case require the selected success and failure totals or outcomes to match independent expectations. Record results in the scheduled evidence.
- **Achievable** — The module developer works using the verified rules root, trusted character factory and local Node runtime. Requires 2.
- **Relevant** — C3 checks the same dice and bonuses a future host will use.
- **Time-bound** — Start after prerequisites clear. Finish in W9, 1–3 active hours.
- **Execution** — Run isolated examples and compare expected totals, outcomes and consumed dice. See the schedule for status and evidence.

### 3.2 · Enforce prerequisites

- **Specific** — Reject decisions from a missing context, wrong fixture or unreviewed branch.
- **Measurable** — Verify at least one refusal per decision with zero committed changes and no additional dice. Record results in the scheduled evidence.
- **Achievable** — The module developer works using disposable contexts and the verified rules API. Requires 3.1.
- **Relevant** — C3 keeps a mechanic from granting access to unreviewed interactions.
- **Time-bound** — Start after prerequisites clear. Finish in W10, 1–3 active hours.
- **Execution** — Change one condition at a time and compare the prior state. See the schedule for status and evidence.

### 3.3 · Reconstruct interruptions

- **Specific** — Check restart, cancellation and duplicate delivery on each disposable history.
- **Measurable** — Every restored receipt must equal an uninterrupted run and a corrupt or mismatched transcript must fail. Record results in the scheduled evidence.
- **Achievable** — The module developer works using separate JSON histories and trusted digests. Requires 3.2.
- **Relevant** — C3 keeps decisions isolated during retries and return visits.
- **Time-bound** — Start after prerequisites clear. Finish in W11, 1–3 active hours.
- **Execution** — Resume each preview, cancel and retry, then compare two runs across processes. See the schedule for status and evidence.

## 3 · Independent play checks

**Integration** — W12, 1–2 active hours. Requires 3.1, 3.2, 3.3. The module developer will reconcile case outcomes, denied prerequisites and interrupted histories with the rules integration.

**Acceptance** — Pass when each case has distinct valid and denied trials with consistent receipts and no authority beyond its check. Record the combined result in the evidence linked in the schedule.

## root · Bounded conversion handoff

**Integration** — W13, 1–2 active hours. Requires 1, 2, 3. The module developer will rebuild and replay the private batch from the pinned review and compare the baseline again.

**Acceptance** — Pass when all branches pass, the rules root is verified and the queue and 0.16 checksums remain unchanged. Record the combined result in the evidence linked in the schedule.

## Continuation

**Verified revision 1** — All 13 nodes passed for a private mechanics trial. The [aggregate results](../evidence/conversion/verification.log) cover eight reviewed decisions on eight distinct pages, two of each form. No page or area moved to playable status. The original 190-page queue and its 19 missing whole-rule families remain unchanged.

**Reproduce** — Run `bash tests/conversion.sh` from the project root. The check runs the full rules suite first. It requires Node 22, Python with pypdf 6.21.4, the original authorized local volume and the protected review files. Set `CONVERSION_PYTHON` to that interpreter if the local runtime is unavailable. The command only replaces disposable material in the private conversion directory. Use `python3 -B tests/rules-expansion-trees.py` for a separate document check. A failed verification should reopen the relevant rows before any promotion.

- **C1** — The [compiler](../campaign/conversion/compile.py) verifies the queue, population, primary checksum, supporting registers and each extracted page fingerprint. Eight printed cues were checked against private rendered strips at 216 dpi. The sealed review records the trigger, numeric comparison, limits, normalized offset and independently chosen character and dice examples. A skill requires a matching skill category as well as an ability cue. Generic ability text alone cannot authorize a skill.
- **C2** — [Conversion checks](../tests/conversion.py) compared independent builds byte for byte. All 168 malformed input cases preserved the accepted output. [Privacy checks](../tests/conversion-privacy.py) verify restrictive local file modes, scan the two handoffs for private identifiers and compare the packaged game to the released HTML. The runner also tests that failures suppress private diagnostics. A checksum requires a trusted review source. It does not replace human review.
- **C3** — [Isolated sessions](../campaign/conversion/session.cjs) take a verified batch and a trusted digest, then bind a separate play, decision, trigger, actor and revision. The host supplies presence and trigger evidence. The adapter can compare a check but cannot move a character or apply its narrative consequence. Each passive negative example explicitly injects a synthetic disadvantage for testing. It adds no campaign rule. [Two fresh Node processes](../tests/conversion-trials.cjs) agreed on eight successes and eight intended failures. All 32 pending and completed checkpoint restores agreed, and 368 invalid play requests were refused, including changed context, a different decision and stale confirmation. Repeating a successful request produces no additional commit.

**Original handoff** — Review a second, disjoint set of candidate cues against the source. Deduplicate by physical page and exact offset against the first ledger. Retain this revision as the comparison set. First adjudicate any omitted condition or consequence and define the host’s witness and persistence contract. The current batch has no outstanding local test blocker. In-game use still depends on the shared campaign owner and the [Stage 6](interactive-dm-brain-tree.md) and [Stage 7](first-area-brain-tree.md) gates. On source changes reopen the intake and its dependents. On changes to the rules root rerun all dependent trials. The next batch needs its own review and independent outcomes. Story integration, witness changes, conditions, actual effects, connected geography and release remain separate work.

**Follow-up** — [Continue with the linked 3×2 record](campaign-conversion-batches-brain-tree.md). This keeps the original pilot as the comparison set. For release checks, use the embedded HTML in the frozen 0.16 APK. The working game advances separately.
