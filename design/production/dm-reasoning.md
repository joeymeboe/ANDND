# Ask the DM · Explain what this character knows

[Priority 2 · backlog #32](../../ROADMAP.md#ask-the-dm) · [To-do list](../../TODO.md#priority-2) · December 15, 2026 · Revision 1 · Brain Tree XX · Offline integration reviewed

**Player outcome.** A player asks what changed, why it matters, then “What could I do about it?” The DM connects an observation, a recent event and something this adventurer learned. It uses its own phrasing within verified meanings, distinguishes memory from current sight, and suggests a relevant legal choice. A question, answer or suggestion changes nothing in the game. The player decides what to do.

**Example for development.** On a synthetic pier, a character saw a brass token, heard a ferryman say he accepts brass and just saw him return. A useful answer to “Why keep it?” connects the report to the token without guaranteeing passage. “Can I ask him?” can suggest speaking if the current actor has that offer. A second actor who missed the report learns nothing about it from the first actor’s question. If the ferryman leaves, the first actor may recall his words but cannot be told he is still present.

**Shape and ownership.** N = 3 and M = 2. The three outcomes are releasable evidence, an explanation with conversational continuity, and safe delivery in play. Three tasks each separate risks that can fail independently. All nine leaves, three branch integrations and one root are expanded. This is the authoritative feature plan. [Dialogue](09.md), [NPC witness scope](11.md) and the [subscription plan](chatgpt-plan.md) supply existing inputs. [Production item 32](32.md) concerns custom player content and has a separate numbering system.

## Starting point and constraints

- [Ask the DM](../../campaign/ask-dm47.cjs) currently selects a few approved facts and unique actions. [The stream reader](../../campaign/chatgpt-stream47.cjs) accepts clarification, fact indices or one action index. Selecting unrelated lines or returning their concatenation alone cannot pass the new explanation check. The [prior emulator result](../../evidence/production/dm50-format/checks.md) covers the older format.
- [The House reader](../../campaign/dm-house43.cjs) supplies current views and committed rows. [The desktop session](../../campaign/session-desktop40.cjs) owns authoritative replay and the stamp. [Earlier dialogue evidence](../../evidence/production/09/handoff34.md) informs the comparisons. An available journal line, shared room or NPC memory on its own never grants permission to share it.
- Keep the [existing connection, limits, draft and recovery rules](../../campaign/chatgpt47.md). Only an intentional typed Send can dispatch. Quick answers stay local. No API-key fallback, probes, automatic retries, extra analysis requests or background work. Use stub transport, synthetic public scenes and disposable play only. Keep source material, hidden data, real speech, raw prompts and replies out of tests and receipts. Do not collect internal model reasoning.
- No new rules, grants, campaign regions, chat transcript store, NPC simulation or change to confirmation policy. [#37](../../TODO.md#priority-3) owns routine confirmations. [#30](../../TODO.md#awaiting-verification) owns live phone verification. Neither is a prerequisite for building and checking this offline. No release or implementation is authorized by writing this plan.

## Interface decisions

**Local evidence.** The desktop assembles a read-only snapshot for the selected play, actor, rules revision, head and current stamp. Each candidate has a local subject, predicate, value, source revision, audience, time and evidence type. Separate current sight, witnessed change, retained knowledge and attributed report. Keep raw IDs, audience, provenance and action bindings host-only. A contradiction retires an obsolete current assertion. A report remains attributed. Missing evidence means unknown. As a starting rule, take the most recent relevant change and its immediate predecessor per subject, plus independently retained knowledge. W3 checks whether this window answers the example without losing corrections.

**Packet.** Prefer the current three fields `question`, `facts` and `actions`. Keep the 400-character question, 16 facts of at most 240 characters, 24 action labels of at most 120 characters and 8,192 serialized UTF-8 bytes. Include only approved plain-language claims and unique eligible labels. Never append a previous question to the submitted text. Store no question history. The temporary follow-up anchor refers only to revalidated meanings of an answer the player actually saw.

**Proposed answer contract.** A negotiated extension may return a short explanation, claim indices, an explicit relation and optionally one action index, or a clarification. The desktop must independently check the meaning of every clause, connector, subject, tense and qualification before display. A citation alone cannot validate prose. Keep the current 512-character result bound unless a measured need is reviewed. W6 decides which paraphrases can be verified. Unknown wording falls back to a safe short answer or clarification. Prior clients retain their current format.

## Execution schedule

The **uncorrected** active effort is **37–74 hours**, including **8–16 hours** for integration. The first playable offline desktop exchange through W8 accounts for **25–50 hours**. These low-confidence windows include verification for one implementer. Start each at the first available work session after its listed prerequisites and finish within its range before dependent work. No deadline or cost budget was supplied. The largest uncertainties are available witnessed event types and language validation. Re-estimate after W2 and W6. Record actual active time, external waits and elapsed time separately. Live response quality and latency remain unmeasured.

The rows give a serial order. Independent W1 and W2 preparation can overlap under separate owners. Serialize edits to the same adapter. Needs lists completion gates only. Linked sources and the proposed contracts above are available now. Roles below are proposed. The integration uses synthetic replies and a disposable desktop journal.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Recognize visible subjects | — | W1 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/dm-evidence/receipt.md) |
| 1.2 | 1 | 2 | Reconstruct personal knowledge | — | W2 | 4–8 | checked | [offline](../../evidence/production/spells/overnight/dm-evidence/receipt.md) |
| 1.3 | 1 | 2 | Select bounded evidence for one question | 1.1 1.2 | W3 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/dm-evidence/receipt.md) |
| 1 | root | 1 | Bind evidence to the current observer | 1.1 1.2 1.3 | W4 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/dm-evidence/receipt.md) |
| 2.1 | 2 | 2 | Resolve follow-up subjects | 1 | W5 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/dm-answer/receipt.md) |
| 2.2 | 2 | 2 | Verify explanations in fresh wording | 1 2.1 | W6 | 6–12 | checked | [offline](../../evidence/production/spells/overnight/dm-answer/receipt.md) |
| 2.3 | 2 | 2 | Explain a relevant available option | 1 2.2 | W7 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/dm-answer/receipt.md) |
| 2 | root | 1 | Answer a connected exchange | 2.1 2.2 2.3 | W8 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/dm-answer/receipt.md) |
| 3.1 | 3 | 2 | Bind replies and recovery to one request | 1 2 | W9 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/release60.md) |
| 3.2 | 3 | 2 | Present an answer and preserve player choice | 3.1 | W10 | 3–6 | checked | [offline](../../evidence/production/spells/overnight/dm-phone/receipt.md) |
| 3.3 | 3 | 2 | Challenge privacy and interruption handling | 3.1 3.2 | W11 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |
| 3 | root | 1 | Join the phone and desktop safely | 3.1 3.2 3.3 | W12 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |
| root | — | 0 | Qualify the improved DM exchange | 1 2 3 | W13 | 2–4 | checked | [offline](../../evidence/production/spells/overnight/release61.md) |

## Work records

### 1.1 · Recognize visible subjects

- **Specific** — Produce a host map from current reader observations to approved subject and property records for the packet builder. Cover visible people, objects, exits, light and encounter state.
- **Measurable** — Compare the same synthetic scene with sight, darkness, smoke, departure and an encounter. Require the expected subject set in each and zero details inferred from hidden targets, private labels or scenery. Record category counts and differences.
- **Achievable** — The reader owner can do this using the existing scene filter and [ask fixtures](../../tests/ask-dm47.cjs). No prerequisites.
- **Relevant** — A correct explanation starts with what the selected character can perceive now.
- **Time-bound** — W1, at implementation start. Allow 2–4 active hours.
- **Execution** — Label the expected visible set first. Trace each allowed predicate to a current reader field, exclude unmapped observations and compare after removing a subject.

### 1.2 · Reconstruct personal knowledge

- **Specific** — Supply a read-only event and memory selector for the same observer. Distinguish firsthand changes, retained discoveries, reported claims, corrections and revoked knowledge.
- **Measurable** — Split a synthetic party, let one member learn a fact, reunite, explicitly relay it and restore before the relay. Require the expected audience and attribution at each point, identical results on cold replay, and no facts from cancelled or future turns. Save an audience matrix.
- **Achievable** — The DM owner can trace committed receipts using the House reader’s steps and resolve methods and [journal](../../campaign/session-journal40.cjs). No prerequisites. Where recipient proof is missing, classify that type as unavailable and record the missing binding.
- **Relevant** — The DM can remember events without turning one character’s private knowledge into party knowledge.
- **Time-bound** — W2, at implementation start when the reader owner is available. Allow 4–8 active hours.
- **Execution** — Inventory releasable event kinds, match recipients and revision lineage, derive current and superseded facts, then compare fresh and restored selections. Never infer permission by searching raw narration.

### 1.3 · Select bounded evidence for one question

- **Specific** — Merge the two selectors into a deterministic packet and host-only reference table. Rank by requested subject and relation, prefer current evidence for present-tense questions and preserve qualifications.
- **Measurable** — Test a relevant older fact among unrelated new events, a corrected report, tied subjects, an oversized multibyte entry and an injection in a label. Require identical packets on repeat, all bounds respected, no dangling qualifications and no private fields. Capture byte counts and selected categories.
- **Achievable** — The desktop owner can implement this using the current project and prepare functions plus synthetic event rows. Requires 1.1, 1.2.
- **Relevant** — This keeps relevant history available within a single request while excluding irrelevant or unverified details.
- **Time-bound** — W3, after prerequisites clear. Allow 3–6 active hours.
- **Execution** — Filter before ranking. Deduplicate by subject, predicate and time, keep attribution attached, drop whole optional claims to fit and clarify when essential evidence is missing.

## 1 · Bind evidence to the current observer

**Integration** — The DM owner joins both selectors and the packet builder behind the desktop resume boundary in W4. Allow 2–4 active hours. Requires 1.1, 1.2, 1.3.

**Acceptance** — Pass when changing only hidden data leaves all outward context identical, switching the speaker changes only permitted evidence, and restore reproduces the authorized packet without a game write. Archive the versioned contract, audience comparison and redacted size results.

### 2.1 · Resolve follow-up subjects

- **Specific** — Produce an expiring local reference to the last displayed answer’s subject and relation. Resolve pronouns and short follow-ups against freshly authorized evidence for that same actor and session.
- **Measurable** — Compare “Why?”, “Which one?” and a named correction after one clear subject, two candidates, a changed view, actor switch, expiry and restart. Require one correct antecedent or a neutral clarification. Save reference outcomes and verify that no earlier speech travels in the packet.
- **Achievable** — The conversation owner can do this using the existing operation handles and [bounded dialogue work](../../evidence/production/09/brief29.md). Requires 1.
- **Relevant** — A follow-up should continue the intended topic without reviving stale or private information.
- **Time-bound** — W5, after prerequisites clear. Allow 3–6 active hours.
- **Execution** — Bind the follow-up to an opaque handle returned with a displayed answer. Retain only approved references within the existing expiry. Resolve explicit corrections first, recheck scope and discard the handle on loss of authority.

### 2.2 · Verify explanations in fresh wording

- **Specific** — Add a proposed answer schema and local meaning checker for paraphrase, sequence, contrast, reported knowledge and explicitly supported cause. Allow the DM to compose short sentences and vary wording within those meanings.
- **Measurable** — Accept two distinct natural phrasings of the same supported explanation. Reject a swapped speaker, false negation, invented number, dropped uncertainty, chronology presented as cause and unsupported extra clause even with valid references. Record a clause-by-clause pass table and the safe fallback result.
- **Achievable** — The language and rules owner can prototype this using [the strict stream parser](../../campaign/chatgpt-stream47.cjs) and paired synthetic outputs. Requires 1, 2.1. The supported language range is provisional until the pairs pass.
- **Relevant** — The DM should explain the connection in its own words without presenting guesses as discoveries.
- **Time-bound** — W6, after prerequisites clear. Allow 6–12 active hours.
- **Execution** — Define a small language for supported relations with reversible phrasing. Parse generated clauses back into attributed claims, compare to allowed evidence and reject any unmatched text. Preserve the legacy parser separately. If only stock sentences work, leave this leaf open and record the first unsupported pair.

### 2.3 · Explain a relevant available option

- **Specific** — Return at most one optional suggestion tied to an existing unique action and a supported reason. Distinguish player requests for advice from descriptions or a request to explain a past event.
- **Measurable** — For a reachable interaction, a withdrawn offer, duplicate labels, a stale price and an ineligible actor, require only the relevant current option to survive. A descriptive question must cause zero actions. Save expected and observed choices and unchanged game hashes.
- **Achievable** — The rules owner can bind references using the existing action allowlist, host choice IDs and [decision checks](10.md). Requires 1, 2.2.
- **Relevant** — A useful recommendation helps the player decide without spending resources or promising a result.
- **Time-bound** — W7, after prerequisites clear. Allow 3–6 active hours.
- **Execution** — Match the requested goal to an allowed affordance, validate its rationale, recheck the live action and cost at display and selection, and drop stale or ambiguous advice. Return to the normal choice flow for unresolved targets.

## 2 · Answer a connected exchange

**Integration** — The conversation owner joins the subject resolver, verified phrasing and option binding in a desktop stub exchange in W8. Allow 2–4 active hours. Requires 2.1, 2.2, 2.3.

**Acceptance** — Pass when the pier example answers a description, a “why” follow-up and a request for advice with the intended evidence. A changed speaker or missing report must remove the unsupported connection. Record expected meanings, verified wording variants and zero automatic commits.

### 3.1 · Bind replies and recovery to one request

- **Specific** — Negotiate the extended format across the authenticated desktop bridge. Bind the question, context, reference mapping, optional follow-up handle and answer version to the same review proof, actor, stamp and account binding.
- **Measurable** — Simulate duplicate Send, a lost response, a changed head, cancellation, expiry and reconnection. Require one dispatch at most per deliberate operation, no stale answer, no automatic resend and unchanged legacy handling. Record stub counts and status transitions.
- **Achievable** — The transport owner can simulate the request lifecycle using [ZeroLink](../../campaign/session-zero44.cjs), [attempt receipts](../../campaign/chatgpt47.cjs) and [existing history tests](../../tests/chatgpt-history47.cjs). Requires 1, 2.
- **Relevant** — A well-grounded answer belongs to exactly the decision the player asked about.
- **Time-bound** — W9, after prerequisites clear. Allow 3–6 active hours.
- **Execution** — Freeze the reviewed projection for that operation, revalidate its authorization before sending and returning, and never advance conversational focus on an unread status poll. Reject a changed binding and preserve the original operation fence across restart.

### 3.2 · Present an answer and preserve player choice

- **Specific** — Update the Ask panel to explain the newly shared context before Send, show a concise explanation, separate the suggested choice and allow a linked follow-up or a fresh topic. Keep Back, cancel, local answers and ordinary play available.
- **Measurable** — At 320 and 390 px use the same synthetic conversation. Require readable text, intact drafts, one submission per Send and zero submissions on typing, Back or quick answers. Declining leaves game state untouched. Accepting routes once to the correct current action with the normal cost and decisions. Capture redacted control and transition counts.
- **Achievable** — The client owner can exercise this using [session UI](../../game/session-ui.js) and the [phone fixture](../../tests/ask-dm-phone47.cjs). Requires 3.1.
- **Relevant** — The player can distinguish explanation, uncertainty and an optional next move.
- **Time-bound** — W10, after prerequisites clear. Allow 3–6 active hours.
- **Execution** — Render escaped text only. Pass the handle only for a follow-up from a displayed response. Clear it on a new topic. Preserve existing navigation and the current confirmation policy. Check an older host and an offline session.

### 3.3 · Challenge privacy and interruption handling

- **Specific** — Deliver a focused adversarial comparison of both sides of the new interface across private state changes, malformed responses and interrupted choices.
- **Measurable** — Mutate hidden facts only, inject a malicious question, submit forged claim and action references, then switch actors or rewind a disposable save while pending. Require identical public answers for hidden-only differences with a deterministic stub, no leaked fields in displays, accessibility or receipts, and zero extra writes or requests. Save refusal categories and deltas.
- **Achievable** — A proposed independent reviewer can compare both adapters using synthetic canary values, the existing stub transport and disposable journal. Requires 3.1, 3.2.
- **Relevant** — This tests whether a visible answer, retained hint or delayed reply can bypass the observer boundary.
- **Time-bound** — W11, after prerequisites clear. Allow 2–4 active hours.
- **Execution** — Compare serialized packets and visible UI, inspect retained local keys and log fields, then reopen the game at the prior decision. Isolate the first failing boundary and recheck only affected dependents.

## 3 · Join the phone and desktop safely

**Integration** — The client and desktop integrator combines the negotiated bridge, Ask panel and privacy comparison in W12. Allow 2–4 active hours. Requires 3.1, 3.2, 3.3.

**Acceptance** — Pass when a new client and host complete a follow-up, a mixed-version pair retains a safe legacy path, and a disconnected player can still use all four local answers. Save capability pairs, dispatch counts, returned decisions and state comparisons.

## root · Qualify the improved DM exchange

**Integration** — The integration owner compares the same disposable exchange end to end through the authorized reader, stub, client and game in W13. Allow 2–4 active hours. Requires 1, 2, 3.

**Acceptance** — Pass when the first character can explain a change using current sight, one recent event and earlier knowledge, then follow up and consider a justified legal action. The second character must receive only their own account. Decline, reopen, explicitly choose once and compare the final state with the equivalent ordinary game action. Require zero unsupported claims, hidden disclosures, duplicate sends or extra costs. Archive a redacted offline decision record. Keep live language quality and the separate enrolled-phone check unverified until eligible evidence exists.

## Continuation and automation

At kickoff, reconcile the current reader and negotiated format, then start W1 and W2. Put future aggregate receipts under `evidence/production/dm-reasoning/v1/<ID>/` and link them in the schedule. Record changed inputs, failed criteria, next steps and each blocker’s clearance condition. Reopen dependents if a changed observation or schema invalidates proof. Receipts are linked in the schedule and consolidated in the overnight record.

| Nodes | Automation |
| --- | --- |
| 1.1–1.3 and 1 | Generate paired audiences and vary hidden fields independently. |
| 2.2 and 3.3 | Reuse one set of minimally altered clauses at parsing and display. |
| 3.1–3.3 and 3 | Count dispatches and state changes with one disposable bridge recorder. |
| root | The project’s [plan validator](../../tests/characters-tree.py) checked structure, SMART fields, timing and dependencies with three branches. Keep the meaning and usefulness review independent. |
