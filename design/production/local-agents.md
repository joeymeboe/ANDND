# Local development agents

December 15, 2026 · [Priority 1, item 39](../../ROADMAP.md#local-development-agents) · [Brain Tree XX](#local-model-builds-its-own-tools) · [Execution schedule](#execution-schedule) · Supervised pilot

## Decision

Use [Paperclip on localhost](https://docs.paperclip.ing/reference/deploy/overview/) to [assign jobs, wake workers on demand and show blocked work](https://docs.paperclip.ing/guides/welcome/key-concepts/). Use the existing [ANDND handoff ledger](../../tools/handoffs/README.md) for eligibility, holds, ownership, staged files, version checks and independent review. Each Paperclip job references one ledger task and revision. Only the ledger can authorize a change.

Paperclip can start a local command and report its exit status and output. Its [process adapter](https://docs.paperclip.ing/reference/adapters/process/) requires configuration through the local API or an import. Start with one small Python command that passes a bounded task to [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) and validates structured output, following Evolution's proposal pattern. Do not send game work to the live trading endpoint.

[OpenCode](https://opencode.ai/docs/cli/commands/) is a candidate for running coding tasks. [LangGraph](https://docs.langchain.com/oss/python/langgraph/overview) would give us programmable orchestration. Paperclip already provides the operator dashboard and on-demand assignments we want. If its management overhead exceeds the benefit, the Python command should also run directly from the handoff queue.

## Division of work

The [last room delivery](../../evidence/production/mapmaking/finish/receipt.md) added 59 rooms across four chats and checked 236 rendered views. Separate repeatable processing from the exceptions that need judgment.

| Owner | Examples |
| --- | --- |
| Ordinary programs | Find ready work, check available memory, reserve a job, assemble relevant excerpts, run existing compilers and comparisons, reuse matching evidence, summarize failures and checkpoint. |
| Local model | Extract spell fields from supplied text, propose a correction to one room record, draft a focused fixture or small patch, classify a failed check and cite the input. |
| Independent reviewer | Handle conflicting sources, ambiguous rules, changes across systems, save compatibility, acceptance and release. |

Run CPU jobs concurrently within available resources. Queue one model request at a time. Never wake a manager model to ask whether the queue has changed. Check holds and revisions again at submission. Send only compact status and evidence references to Paperclip. Limit workers to a disposable stage with approved inputs, a restricted environment and local inference only. The ledger does not isolate processes. No automatic cloud fallback, secrets, live saves, trading controls, self-approval or release access.

## Hardware and model choice

**Current setup.** Use the [tuned 30B worker](../../evidence/production/local-agents/v1/performance.md) for small supervised code tasks. The original hardware survey and comparison rationale follow.

The desktop has an i9-10850K, 32 GB of RAM and an RTX 2080 Ti with 11 GiB of VRAM. With Evolution active, two readings showed 2,856 and 1,996 MiB free on the GPU. Its llama.cpp server used 5,340 MiB. System memory available fell from 5.0 to 2.4 GiB and swap was effectively full.

Use Evolution's existing Qwen3-8B Q4_K_M weights as the baseline in an isolated run. The first challenger is [Qwen3.5-9B](https://huggingface.co/Qwen/Qwen3.5-9B) in [Q4_K_M](https://huggingface.co/unsloth/Qwen3.5-9B-GGUF/blob/main/Qwen3.5-9B-Q4_K_M.gguf). The weights are 5.68 GB before runtime and context. [Unsloth's sizing guide](https://unsloth.ai/docs/models/qwen3.5) estimates 6.5 GB combined memory at four bits. Start text-only with one slot, a 4,096-token matched comparison and an 8,192-token trial only if memory permits. A [14B Q4 example](https://huggingface.co/bartowski/Qwen_Qwen3-14B-GGUF/blob/main/Qwen_Qwen3-14B-Q4_K_M.gguf) needs 9 GB just for weights.

Queue the pilot for an approved window when Evolution has released the GPU memory. Pausing requests alone leaves weights resident. Recheck both RAM and VRAM before loading and defer under memory pressure. Never stop or reschedule Evolution implicitly. If no window exists, run only programmatic work until a sharing policy is agreed.

## First decision point

The read-only handoff scan recognized item 39 first in Priority 1. It also flagged 13 rows and one summary warning in the [room camera schedule](room-camera.md). Exclude unrecognized schedules from dispatch and report them for reconciliation. Never infer unfinished work from a parsing failure.

Replay ten sanitized, completed tasks with the accepted answers withheld. Use three data extractions, three room exceptions, two narrow code edits and two cases where the worker should flag missing evidence. Compare scripts alone, 8B and 9B on the same inputs. Reject out-of-scope writes or invented facts. Allow one correction per failed proposal, then return the case to review.

Record first-pass acceptance, repairs, correct referrals, reviewer effort, attributable Codex and local tokens, elapsed time, peak memory and any interference with Evolution. Record unavailable measures as unknown. Keep the smallest option that reduces review effort and Codex usage per accepted result without worsening correctness. This is a pilot for choosing job types, not proof of unattended reliability.

## Local model builds its own tools

**Brain Tree XX · option A · revision 1 · December 15, 2026.** [Pilot results](../../evidence/production/local-agents/v1/receipt.md) · [How to run one job](../../tools/local_agents/README.md). Sixteen leaf tasks were exercised, including eleven with locally authored functions. Keep the project queue paused for these workers. The optional local board has run a single disposable job. The original plan and effort forecasts follow.

**Recommendation.** Give the model one small file to improve before building the administration interface. Let its first accepted tool condense a failed check. Use that output to help it write a source selector. Then let the model use both tools to fix an earlier weakness in its own diagnostic code. Every accepted version becomes available to the next task. The model’s weights stay fixed.

**First decision.** Inspect the chain from the first failure through two accepted edits at 2.1. A smaller prompt with the right evidence is useful. A shorter prompt that hides the fault is a failure. The stronger comparison at integration 2 comes before investing in the dashboard. If tools are ineffective, keep the simplest working command and revise the affected piece.

**Example first assignment.** Give the model a stub named `summarize(events)`, two examples and an input containing a failed check at line 42 of a sample file followed by repeated wrapper errors. It should preserve the actionable failure and discard the noise. Give its accepted summary to a fresh session writing `select_ranges(summary, index)`. The second session should find the relevant function without needing the original log or a new explanation from Codex.

**Ongoing improvement.** When the same repair or manual handoff recurs, group the receipts by cause. Ask the worker for a small reusable fix and a reproducer. Prefer a plain program for repeatable transformations. Queue the proposal under the same review rules as any other patch. Reuse the approved version on the next matching task and retire it if total review effort increases. No automatic change to the model, operating rules or trusted checks follows from a suggestion.

### Responsibility and interfaces

- **Codex** supplies only the initial task contract, isolation, fixed checks and local request path. The trusted controller owns the actual ledger operations, paths, limits, model access and activation of reviewed versions. Use existing [handoff commands](../../tools/handoffs/README.md) and [task discovery](../../tools/handoffs/catalog.py). The selected [process adapter](https://docs.paperclip.ing/reference/adapters/process/) is a later caller of that same command.
- **Local** gets first authorship on 11 named tasks. It may draft fixtures, improvements and fixes for its own earlier work. Start with a pure function and a single file. Give later jobs only the approved version manifest and the excerpts needed for that job. Prior helpers also run in isolation. Never execute worker-supplied commands. Local authorship is lost for the strict metric if another agent writes or repairs the code.
- **Reviewer** is a proposed independent reviewer distinct from the writer. Use fixed, cheap checks on every candidate and batch compatible review decisions with their exact hashes. A change to the runner, evaluator, limits, ledger authority or promotion mechanism always needs separate review. The model can suggest such work, never apply it to its own live supervisor.
- **Controller input** is a versioned record with task ID, expected revision, base and helper hashes, allowed output, excerpts, a visible example, checks by ID, context limit and attempt. The worker returns either a replacement for the permitted file against its base hash or a referral with missing evidence. It does not choose commands, paths or approval. Use the last approved tools to prepare a candidate. The candidate never chooses its own test result.
- **Attempt receipt** binds the task, revision, stable run and attempt IDs, model and tool versions, input and proposed output hashes, check results, measurements, authorship and review. Redelivery of the same run must reuse its result. The controller compares the current ledger head and holds again before submission. A rejection allows one bounded correction, followed by a compact referral with the smallest failing example. Retry limits live outside generated code.
- **Promotion** requires a stored independent verdict on those exact bytes. Keep the previous known-good bundle addressable and switch only between jobs. Restart from the pinned bundle after a crash. Test a new version on disposable inputs first. Revert the pointer on failure, quarantine affected descendants, and reuse evidence only where every relevant input and check still matches.

### Experiment and schedule

The camera scan had **13 rejected data rows plus one schedule-level diagnostic**, all in [one completed plan](room-camera.md). They provide a realistic development example. This known case stays outside the blinded comparison. The new plan uses headers the reader already recognizes. Associate `local-agents/*` with the hold scope for `roadmap/39` at adoption, before enabling any dispatch. No live queue sync or claim is part of planning.

**Measure two things separately.** For the worker itself, compare the plain starter against the improved tools on two unseen tasks. For game work, compare scripts, 8B and 9B on the ten existing pilot cases. Stick to the same inputs, checks, total token allowance and maximum of two attempts per arm. Reset sessions between arms. Correct referrals count separately from fixes. Report first-pass, self-repaired, externally repaired, rejected, deferred and referred work. Do not relax an expected result after seeing a model response.

Track local-only accepted edits divided by local-first tasks attempted, alongside coverage out of all eleven. Log setup, generation, review, retries, failed runs, coordination and upkeep separately. Compare attributable Codex tokens and reviewer minutes per accepted result to comparable past jobs, including failed work in costs. If no results are accepted or no matched history exists, mark the comparison unavailable. Report account-wide usage changes separately when metered. Keep the same breakdown for subsequent batches to see when setup effort is recovered. No savings have been measured.

**Uncorrected estimates, low confidence.** Windows W1–W21 are proposed serial work periods. Each begins after its listed blockers, sufficient resources and authorization to execute. The active minutes include preparation, direct work, checks and review. They exclude unattended inference, resource waits, installations and external decisions. The first reuse through W6 allows 55–125 active minutes. Through W11 the allowance is 90–218. The full option allows 167–421 active minutes including 43–103 for the five integrations. These are workload allowances. No deadline was supplied. Elapsed duration is provisional until the first local run and observed availability. Record actuals separately and revise the forecast then.

Use one model slot. CPU preparation such as 4.1 can proceed during a model wait once its inputs exist. Do not keep a ledger claim open while waiting for memory. If no safe window arises, prepare fixtures and the inert controller only. A missing 9B comparison may leave model selection open without blocking a measured, limited 8B pilot. Do not interrupt Evolution. The order **1 → 2 → 4 → 3 → root** intentionally proves value before adding the management service. Branch numbers describe ownership, not execution order.

### Execution schedule

Needs lists only blocking completions. The specifications above and existing software are references. A window includes checking the named output. Status records the actual pilot. Downstream work with an open dependency is an isolated experiment only. The technical rehearsal did not authorize wider adoption. Node-level active effort was unavailable.

| ID | Parent | Depth | Outcome | Needs | Window | Active minutes | Owner | Status | Evidence |
|---|---|---|---|---|---|---|---|---|---|
| 1.1 | 1 | 2 | Freeze the first task and its checks | — | W1 | 10–20 | Codex | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 1.2 | 1 | 2 | Constrain one disposable patch | 1.1 | W2 | 20–40 | Codex | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 1.3 | 1 | 2 | Make one controlled local request | 1.2 | W3 | 10–25 | Codex | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 1.4 | 1 | 2 | Have the model build its first tool | 1.3 | W4 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 1 | root | 1 | Reuse the first accepted tool | 1.1 1.2 1.3 1.4 | W5 | 5–10 | Reviewer | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 2.1 | 2 | 2 | Select the smallest useful source excerpt | 1 | W6 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 4.1 | 4 | 2 | Freeze independent comparisons | 1 | W7 | 12–25 | Reviewer | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 2.2 | 2 | 2 | Draft a regression fixture from a failure | 2.1 | W8 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 2.3 | 2 | 2 | Prepare one focused correction | 2.1 | W9 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 2.4 | 2 | 2 | Improve the earlier reducer using its own tools | 2.2 2.3 | W10 | 5–20 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#starter-and-reuse) |
| 2 | root | 1 | Verify that tools improve subsequent work | 2.1 2.2 2.3 2.4 4.1 | W11 | 8–18 | Reviewer | awaiting_verification | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 4.3 | 4 | 2 | Try a real handoff reader repair | 2 | W12 | 6–18 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 4.2 | 4 | 2 | Summarize work and remaining review | 4.1 2.1 | W13 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 4.4 | 4 | 2 | Compare scripts, 8B and 9B | 4.1 4.2 4.3 | W14 | 10–25 | Reviewer | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 4 | root | 1 | Decide which work deserves a supervisor | 4.1 4.2 4.3 4.4 | W15 | 5–15 | Reviewer | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#comparisons) |
| 3.1 | 3 | 2 | Translate a handoff into a worker brief | 4 | W16 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |
| 3.2 | 3 | 2 | Describe pauses, retries and resumptions | 3.1 | W17 | 5–15 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |
| 3.3 | 3 | 2 | Write the Paperclip adapter’s data conversion | 3.1 | W18 | 8–20 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |
| 3.4 | 3 | 2 | Generate recovery scenarios for the supervisor | 3.2 3.3 | W19 | 8–20 | Local | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |
| 3 | root | 1 | Connect one supervised local job | 3.1 3.2 3.3 3.4 | W20 | 15–40 | Codex + reviewer | complete | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |
| root | — | 0 | Prove a local improvement survives the full cycle | 1 2 3 4 | W21 | 10–20 | Independent lead | awaiting_verification | [Pilot](../../evidence/production/local-agents/v1/receipt.md#supervision) |

### Work records

The schedule gives each record its parent, depth, role, dependencies and status. Every time allowance below is **uncorrected** under the assumptions above. The work records preserve the original outputs and acceptance criteria. The linked combined receipt identifies each task, its limitations and private records.

### 1 · Minimum starter and first local edit

#### 1.1 · Freeze the first task and its checks

- **Specific** — Write the smallest task file and fixed acceptance script for a function that summarizes failed checks. Give the worker the function signature, two examples and one editable file.
- **Measurable** — Feed one valid answer, one wrong line and a changed base into the checker. Accept only the valid one. Record the three verdicts and a hash of the separately held answer set.
- **Achievable** — Codex. Use existing Python fixtures and the job format below. The independent checker can compute expected tuples directly.
- **Relevant** — Give the seed an objective definition of success before any generated code runs.
- **Time-bound** — W1, 10–20 active minutes from authorization.
- **Execution** — Freeze expected results, separate visible and reserved inputs, exercise the checker and record its version.

#### 1.2 · Constrain one disposable patch

- **Specific** — Build a small isolated executor for the single proposed file. Supply only copied inputs and a fixed check entry point. Keep previous accepted versions immutable.
- **Measurable** — On disposable fixtures a valid edit runs. A sibling write, link escape, missing permission, outbound connection and excessive runtime each fail without touching the host or its baseline. Preserve a result matrix and matching original hashes.
- **Achievable** — Codex. Use a locally available OS isolation mechanism and restricted child environment. Provisional until the isolation probe passes. If unavailable, keep outputs as inert text and document the missing capability.
- **Relevant** — Let the model produce runnable tools while protecting the program that decides which ones pass.
- **Time-bound** — W2, 20–40 active minutes after 1.1.
- **Execution** — Try inert fixtures first, bound time, memory and output, enforce paths outside the child, then discard the stage.

#### 1.3 · Make one controlled local request

- **Specific** — Implement a fixed local model client outside the executor. Record memory headroom, one outstanding request, model identity, token counts when available and a bounded reply.
- **Measurable** — Replay simulated low memory, a busy slot, endpoint failure and a valid reply. Record zero sends for busy or insufficient capacity, no remote fallback, no duplicate request and one validated reply. The first real response belongs to 1.4.
- **Achievable** — Codex. Reuse Evolution’s structured proposal pattern with a separate endpoint and a new process profile. Provisional until an approved window and a measured memory check are available. Keep a fake response path.
- **Relevant** — Avoid writing a scheduler or installing a dashboard before one local edit is possible.
- **Time-bound** — W3, 10–25 active minutes after 1.2.
- **Execution** — Use fixtures to check dispatch, reject unknown endpoints and malformed replies, cap retries in the controller and log a redacted receipt.

#### 1.4 · Have the model build its first tool

- **Specific** — Write a pure diagnostic reducer from the 1.1 brief. Convert approved test output to check ID, relative file, line and a short reason or an explicit request for more information.
- **Measurable** — On reserved clean, failed, repeated and truncated inputs, require exact expected fields, bounded output, no invented locations and no unrelated log text. Record the accepted source hash, attempts, origin and test receipt.
- **Achievable** — Local. Use a separate local 8B run when it fits. If unavailable defer. If it cannot produce a usable result, try the 9B challenger only in a suitable window and record the change of model.
- **Relevant** — Make the first generated tool shorten the very next coding request.
- **Time-bound** — W4, 5–15 active minutes after 1.3.
- **Execution** — Send the small brief, check the proposal in isolation and allow one correction. Keep the original diagnostic path for comparison. Escalate only the remaining failure.

#### 1 · Reuse the first accepted tool

- **Integration** — Reviewer. Assemble the controller, isolated check and local reducer as version A. Pass an independent selector failure through the reducer and use its output as the 2.1 input. Compare its body with the approved facts, including the source location. Pin the exact version outside the writable stage.
- **Acceptance** — A fresh run produces the smaller, correct brief from the accepted hash. A bad replacement leaves the plain log path usable. Record both receipts, sizes and authorship. A Codex substitute is an assisted result and cannot satisfy the local authorship demonstration.
- **Window** — W5, 5–10 active minutes after 1.1, 1.2, 1.3, 1.4.

### 2 · Local tools that improve subsequent jobs

#### 2.1 · Select the smallest useful source excerpt

- **Specific** — Use the approved reducer on a selector failure. Write a helper returning byte or line ranges from supplied excerpts for the failing function, its interface and the necessary example.
- **Measurable** — For a near match, two same-named functions and a missing definition, compare against approved ranges. Stay within the input allowance, exclude unrelated text and refer the ambiguous case. Save the reducer hash, selected ranges and prompt sizes.
- **Achievable** — Local. Use the verified 1.4 output and a supplied file index. Only the controller reads files and enforces the actual budget.
- **Relevant** — Demonstrate an accepted local tool contributing directly to the next accepted local change.
- **Time-bound** — W6, 5–15 active minutes after 1.
- **Execution** — Run 1.4, attach its small report, generate the selector and replay against the fixed reference ranges.

#### 2.2 · Draft a regression fixture from a failure

- **Specific** — Write a helper that converts a supplied reproducible failure into a candidate input fixture, with provenance and no authority to set the expected result.
- **Measurable** — A retained fixture reproduces the fault on the old helper and passes against a reviewer-supplied reference. Replaying the same failure produces one fixture. Save both outcomes and the fixture hash.
- **Achievable** — Local. Use the selected excerpt and a public failing example. An independent check supplies the correct result.
- **Relevant** — Reduce the work needed to preserve a fix without letting a weak model grade its own work.
- **Time-bound** — W8, 5–15 active minutes after 2.1.
- **Execution** — Extract the smallest reproducer, deduplicate, compare both versions and submit the fixture separately from its verdict.

#### 2.3 · Prepare one focused correction

- **Specific** — Write a formatter that joins a failed check, relevant source ranges and the attempted edit into a compact repair brief. Return a referral when information is missing.
- **Measurable** — Replay a known mismatch, inconsistent evidence and exhausted attempt budget. Produce a bounded brief for the first and referrals for the others. Keep input hashes, sizes and dispositions.
- **Achievable** — Local. Reuse 1.4 and 2.1 through the approved helper interface. The controller remains the sole enforcer of retry and context limits.
- **Relevant** — Let the next model call repair a specific defect without rereading a conversation.
- **Time-bound** — W9, 5–15 active minutes after 2.1.
- **Execution** — Build against sample receipts, trim irrelevant context and compare the result to the frozen cases.

#### 2.4 · Improve the earlier reducer using its own tools

- **Specific** — From a new multi-failure example, extend the reducer to preserve the first distinct actionable error when later wrapper messages repeat. Use the previous helper versions to prepare the job.
- **Measurable** — The previous reducer must miss the new case. Its successor must pass that case, the original suite and a reserved variant. Save old and new hashes plus the actual helper IDs used. Reject a regression.
- **Achievable** — Local. Use the previously accepted selector, fixture helper and repair formatter under the original runner. Supply verified raw evidence when the old reducer omits the cause.
- **Relevant** — Prove that a local contribution can help repair an earlier local contribution without circular validation.
- **Time-bound** — W10, 5–20 active minutes after 2.2, 2.3.
- **Execution** — Pin the old tools, reproduce, propose a sibling version, check independently and rehearse switching back before requesting promotion.

#### 2 · Verify that tools improve subsequent work

- **Integration** — Reviewer. Bundle approved helpers as version B. On each of the two unseen worker bugs run the same local model with the original plain runner and with B. Alternate order, isolate sessions, fix source revision, context, maximum generation and attempt allowance. Blind the decisions to the tool version.
- **Acceptance** — Preserve all four outcomes, accepted source hashes, referrals, bytes, token counts and review effort. Require an independently accepted local fix using earlier local work and successful return to A. Advance on no correctness loss with fewer interventions, less review effort or more correct fixes at the same effort. Otherwise retain the better version and identify the smallest failing helper.
- **Window** — W11, 8–18 active minutes after 2.1, 2.2, 2.3, 2.4, 4.1.

### 4 · Independent measurement and a real repair

#### 4.1 · Freeze independent comparisons

- **Specific** — Prepare two unseen tooling cases for the helper comparison, plus the ten sanitized ANDND jobs above. Keep their decisions and scoring rules away from the model. Include a scripted baseline and any attributable historical Codex records.
- **Measurable** — Verify 2 distinct tooling cases and 3 + 3 + 2 + 2 application cases. Each must have a known outcome and separate input and answer digests. Reject overlap with development examples. Save the manifest and coverage gaps.
- **Achievable** — Reviewer. Use approved historical inputs in disposable copies. Provisional historical comparison where per-task usage is missing. Mark it unknown until a comparable record exists.
- **Relevant** — Make it possible to tell whether better tools help or simply repeat seen answers.
- **Time-bound** — W7, 12–25 active minutes after 1.
- **Execution** — Select, sanitize, separate answers, freeze scoring and resource limits before comparison. Replace any disclosed test before further tuning.

#### 4.2 · Summarize work and remaining review

- **Specific** — Produce a read-only scorecard from sanitized receipts, grouped by job type, approach, tool version and author. Include failed work, corrections and missing observations.
- **Measurable** — On a tiny hand-counted set with a duplicate event, failed attempt, referral, assisted patch and missing meter, totals must match independent arithmetic. Show missing costs as unknown. Preserve a sample report and reconciliation.
- **Achievable** — Local. Use synthetic receipts matching the frozen scoring rules. A trusted collector records execution and a separate reviewer recomputes the decision.
- **Relevant** — Make repeated comparisons cheap without trusting generated arithmetic to decide promotion.
- **Time-bound** — W13, 5–15 active minutes after 4.1, 2.1.
- **Execution** — Normalize events, deduplicate by stable identity, render the report and reconcile to raw evidence.

#### 4.3 · Try a real handoff reader repair

- **Specific** — Draft a compatibility change for the camera schedule’s Blocked by heading using a disposable copy of the catalog reader. Return a patch and a small regression fixture only.
- **Measurable** — Compare old and new scans on the same snapshot. Recognize all 13 complete camera nodes with exact parent and dependency sets, clear their 14 diagnostics and change no unrelated unit. An unrelated unknown header must still be refused. Save the normalized difference.
- **Achievable** — Local. Use the published camera table, a copied reader and the improved tools. Reconcile with the latest scan first. If the reader was already fixed, replay the original unmodified fixture.
- **Relevant** — Show that locally built tooling can solve a real ANDND administrative problem before expanding the supervisor.
- **Time-bound** — W12, 6–18 active minutes after 2.
- **Execution** — Copy the exact input, propose the smallest compatibility patch, run the comparison in isolation and retain the diff for review. Leave production files untouched.

#### 4.4 · Compare scripts, 8B and 9B

- **Specific** — Run the ten task comparison on frozen inputs and unchanged tool versions. Produce a per-task decision table, including failed attempts and blocked model runs.
- **Measurable** — Account for all 30 cells, including unavailable ones. Verify each scored cell against the sealed outcome, include correct referrals and independent review effort, and flag every unsupported comparison. Keep a blinded decision sheet and usage receipts.
- **Achievable** — Reviewer. Use scripted processing and isolated local models, one loaded at a time. Provisional until memory and model availability are confirmed. No missing run counts as a result.
- **Relevant** — Determine where local development is worthwhile and where simpler programs already win.
- **Time-bound** — W14, 10–25 active minutes after 4.1, 4.2, 4.3.
- **Execution** — Run scripts first, then each model with fresh sessions and matched limits. Recompute totals independently, preserve all attempts and name the smallest useful option for each job type.

#### 4 · Decide which work deserves a supervisor

- **Integration** — Reviewer. Reconcile the unopened answer manifest, camera diff, scorecard, direct command results and raw receipts. Group outcomes by task type, including rejected and missing attempts. Name a candidate, scripts-only route or unresolved comparison for each.
- **Acceptance** — Save a decision with evidence and exclusions for every group. Allow a supervised queue pilot only for an observed useful local task type with no safety failure and a passing tooling comparison. Failing that, keep the direct runner and record why the wider option remains parked. Never infer savings or rank an unavailable model.
- **Window** — W15, 5–15 active minutes after 4.1, 4.2, 4.3, 4.4.

### 3 · Local supervision and recovery

#### 3.1 · Translate a handoff into a worker brief

- **Specific** — Convert a redacted ledger snapshot into a proposed task packet with scope, revision, permitted inputs and expected result. Keep all claim tokens outside the packet.
- **Measurable** — For an eligible task, a hold, a stale revision and a task under another owner, produce exactly one valid packet. Save the decisions and a field comparison with the controller.
- **Achievable** — Local. Use the existing handoff CLI response format in fixtures and approved helper versions. The trusted parent queries and claims through the existing CLI.
- **Relevant** — Remove repetitive assignment writing without duplicating authority over the queue.
- **Time-bound** — W16, 5–15 active minutes after 4.
- **Execution** — Map permitted fields, return a reason for every exclusion and compare to recorded verdicts.

#### 3.2 · Describe pauses, retries and resumptions

- **Specific** — Turn redacted worker events into a short progress summary and proposed next action, bound to the original task, attempt and checkpoint.
- **Measurable** — Replay duplicate completion, interruption, changed generation and user hold. Require one summary per event, resume only at the valid checkpoint and no suggestion to run held or stale work. Save event traces.
- **Achievable** — Local. Use copied checkpoint and receipt records. Only the trusted controller may renew, checkpoint or submit.
- **Relevant** — Reduce coordinator polling and repeated context reconstruction during handoffs.
- **Time-bound** — W17, 5–15 active minutes after 3.1.
- **Execution** — Normalize events, propose next actions, replay recorded interruptions and compare with the reference transitions.

#### 3.3 · Write the Paperclip adapter’s data conversion

- **Specific** — Translate approved Paperclip task fields to a job reference and a worker receipt to a short dashboard status. Support a direct command with the same job reference.
- **Measurable** — For a matched task, require identical normalized job IDs and outcomes from both entry points. Reject unrecognized commands and missing revisions. Capture redacted example payloads with no raw prompts, access tokens or paths.
- **Achievable** — Local. Use the documented process adapter and a pinned sample when available. Provisional until the integration reviewer confirms the installed interface. Keep the executable and argument list fixed outside generated code.
- **Relevant** — Allow the local model to build the useful part of its own supervisor without granting it launch permissions.
- **Time-bound** — W18, 8–20 active minutes after 3.1.
- **Execution** — Define a pure conversion, replay valid and invalid fixtures and hand the proposed mapping to the integrator.

#### 3.4 · Generate recovery scenarios for the supervisor

- **Specific** — Build a replay driver for duplicated triggers, a worker crash, changed input, a mid-run hold and a valid restart using copied events. Produce proposed cases for the controller’s own checks.
- **Measurable** — Five distinct scenarios reach the intended transition in a disposable queue. Record initial and final states, unique attempts and write counts. Independent checks require zero stale submissions or duplicate executions.
- **Achievable** — Local. Use the direct adapter fixture and proposed actions. Supply no live credentials or control API. Reviewers retain separate failure cases.
- **Relevant** — Make future changes to the agent manager repeatably testable using local work.
- **Time-bound** — W19, 8–20 active minutes after 3.2, 3.3.
- **Execution** — Replay each event sequence in a copy, retain only distinct cases and send counterexamples to the integration owner.

#### 3 · Connect one supervised local job

- **Integration** — Codex + reviewer. Bind the fixed command to the existing ledger in a disposable workspace. The controller performs only allowed claims, checks and checkpoints. Connect the locally drafted mappings to an isolated Paperclip instance through its process adapter when available. Compare one direct job with the same manager-triggered job in separate clean copies.
- **Acceptance** — The reviewed patch and final state match. An extra wake-up in the same copy causes no new request. A fresh hold or changed head prevents submission. Record both paths, fault replay and switch back to direct execution. If Paperclip cannot be exercised, mark integration pending and keep direct mode usable.
- **Window** — W20, 15–40 active minutes after 3.1, 3.2, 3.3, 3.4.

#### root · Prove a local improvement survives the full cycle

- **Integration** — Independent lead. Trace the approved reducer, the helper it enabled and the revised reducer across releases. Use one fresh maintenance task to demonstrate dispatch, an independent verdict, restart on the accepted version and rollback. Reuse prior matching receipts. Reconcile usage, automation notes and the reviewer’s decision.
- **Acceptance** — Require at least two successive locally authored, independently accepted changes where the first is actually used by the second, a verified local improvement to an earlier tool, and a working direct and supervised path. A fresh case must preserve correctness with no unauthorized effect. Keep the version manifest, run lineage, scoped adoption decision and recovery receipt. Missing proof leaves this option unverified.
- **Window** — W21, 10–20 active minutes after 1, 2, 3, 4.

### Evidence and continuation

**Plan verification, December 15, 2026.** The Brain Tree shape helper matched the 21 schedule IDs and their parents and depths. The read-only ANDND catalog scan parsed all 21. All dependencies precede their consumers, all 16 SMART records and five integration records have their required fields, and the effort totals reconcile. The existing 14 camera diagnostics remain separate. These checks cover the plan only.

This document is the authoritative revision for [item 39](../../ROADMAP.md#local-development-agents). Keep task receipts, raw output and hidden fixtures in separate controller-owned locations under `private/local-agents/v1/`. Expose only allowlisted fixture inputs to a worker. Summarize non-sensitive decisions under `evidence/production/local-agents/v1/<ID>/`. Add the evidence link and actual effort to the schedule as each check passes. Preserve original estimates. Use [tools/automation.py](../../tools/automation.py) with tree `local-agents`, task ID and a shared key for each repeated operation. Collect observations at handoff and deduplicate at the root.

**Implementation checkpoint.** The 30B local coder passed both small code edits. Scripts passed the eight structured tasks. Integration 2 reduced local prompt size without a demonstrated improvement in review effort or correctness. Integration 3 matched draft bytes in both offline replay and a real board invocation with the model stopped. Root awaits the review-effort decision. [Worker tuning](../../evidence/production/local-agents/v1/performance.md) uses ten CPU threads and a GPU split chosen from free memory. Keep raw work under the private pilot directory and reuse [automation notes](../../evidence/production/local-agents/v1/automation.md).
