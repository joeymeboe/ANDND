# Ask the DM with a ChatGPT subscription

[Production index](README.md) · [Project log](../../PROJECT_LOG.md) · Revision 6 · December 14, 2026 · 0.50 installed · 50a desktop active

**Desktop 50a** — [Live Android emulator checks](../../evidence/production/dm50-format/checks.md) · [Opening scene reply](../../evidence/production/dm50-format/live-opening-answer.png)

**0.50 update** — [Local limits off and stream compatibility](../../evidence/production/typed50/checks.md) · [Delivery](../../evidence/production/31/delivery50.log)

**0.49 update** — [Checked observations, answer validation and receipts](../../evidence/production/typed49/checks.md) · [Delivery](../../evidence/production/31/delivery49.log)

**0.48 update** — [Typed question screen](../../evidence/production/typed48/phone-typed.png) · [Signed checks](../../evidence/production/31/signed48.log). Joey chose automatic AI routing on submission. One explicit tap starts the desktop checks and send. The four preset buttons use only the current game view. The earlier 0.47 screen captures document the previous flow.

## What Joey should be able to do

Sign in to ChatGPT once on the Bazzite desktop and approve plan use for ANDND. Open Death House on the enrolled phone, tap **Ask the DM**, review what would be shared, then deliberately send one question. Read a short scene explanation or consider a suggested legal action. Only a separate game confirmation can change the campaign. Ordinary play still works with the desktop connected when ChatGPT is signed out, offline or out of allowance.

**Acceptance** — From a signed phone build, one approved request reaches the selected account through the desktop, displays one grounded answer and leaves the saved decision unchanged. Reopening the app does not send it again. Disconnecting ChatGPT leaves ZeroTier, updates, saves and ordinary choices working. Record the account-specific result separately from the offline checks. A successful login alone does not prove inference works.

**Scope** — This is an optional, single-player route for Joey’s personal instance. It uses the public Responses API under a separately authorized ChatGPT plan. It neither redeems API credits nor reads an existing chat. It may draw on the same allowance as Work and Codex. Typed questions use ChatGPT. The four quick answers remain local. The DM can select reviewed observations or suggest one action. Keep free-form NPC memory, automatic narration, voice, regional travel and use by other players out of this change. Preserve the existing paid-key path as a separate, untouched feature. No paid fallback.

**Example** — The player asks “Can I open the door?” If “Open the door” is already an available choice, the DM can suggest it. The player sees the usual cost and can back out. If there are two visible doors, the DM can ask which one. A hidden door is never included, and asking the question alone never opens anything.

**Why 3 × 2** — Desktop identity, DM behavior and phone delivery each have three independently testable outputs. Brain Tree XX resolves to N = 3, M = 2. All 9 leaf plans and all 4 integrations, including the root, are expanded. This record supplements [08](08.md), [09](09.md), [10](10.md), [11](11.md), [12](12.md), [13](13.md) and [31](31.md). It does not change completion of the original 32 items.

## Inputs checked and decisions

- **Production baseline** — The starting [user service](../../campaign/andnd-zerotier.service) used the frozen 0.46 host after the class release. Preserve the shared earlier reader and active journal. At planning time the [ZeroTier handler](../../campaign/session-zero44.cjs), [native bridge](../../android/src/io/joey/briarwick/ZeroLink.java) and [game client](../../game/zero-link44.js) only supported the original game and update commands. The [campaign reader](../../campaign/session-desktop40.cjs) owns the saved revision, active actor, visible choices and decision stamp. Stage both sides together in a new release. Compare with the current release at execution time and isolate unrelated class changes.
- **Reuse selectively** — The [old provider](../../campaign/dm-openai.cjs) classifies a choice index. It uses a non-streamed response and a server-side token ceiling. Neither fits the [plan preview requirements](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations). Reuse validation ideas and [local usage accounting](../../campaign/dm-usage.cjs). Keep credentials, provider bodies and response parsing separate.
- **Authority** — [OpenAI’s local project example](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt), [registration](https://developers.openai.com/siwc/token-sharing-open-source/sign-in), [account lifecycle](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions), [plan terms](https://openai.com/policies/sign-in-with-chatgpt-terms/) and [plan usage controls](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) are reference inputs. Local personal use is documented. Joey authorized direct plan use on the desktop. Model availability and remaining allowance still require an actual player request. Distribution to additional users requires a separate review and their own authorization.
- **Usage and privacy** — Follow [project instructions](../../AGENTS.md). Use public synthetic data, fake credentials, disposable saves and a fake network transport until only account-specific verification remains. No API-key lookup, model list, login probes, scheduled calls, live benchmarks or automatic retries. No tests using private dialogue or hidden campaign content. Keep Joey’s real game paused. No subscription upgrade, credit purchase or change to account limits is planned.

## Implemented interfaces

See the [desktop setup instructions](../../campaign/chatgpt47.md). The host checks each approved operation against the active actor, reviewed packet and current desktop connection before sending.

| Owner | Boundary | Agreement |
| --- | --- | --- |
| 1.2 and 1.3 | Desktop sign-in and status | A local desktop setup action opens the system browser. Only the desktop sees OAuth material. The phone sees a coarse state such as signed out, ready, sign-in required or unavailable. Signing out of ANDND’s ChatGPT connection leaves the phone enrollment intact. |
| 2.1 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |
| 2.2 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 2.3 and 3.1 | Consent and delivery | Bind one opaque operation to the play, actor, decision stamp, reviewed packet digest, account binding and policy revision. Use local-only identifiers. Commands are `dm-review`, `dm-send`, `dm-status` and `dm-cancel`. Only `dm-send` may generate. Expire old reviews. A status read may recover a result, never submit a turn. |
| 3.2 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |

## Execution schedule

**Uncorrected estimates** — The durations below, including the individual work windows, are original forecasts for a single implementer. No adjustment based on prior estimated versus actual completion times has been applied.

The original forecast assumes one implementer. Joey authorized parallel development by two chats. Chat 1 owns 1, 2.2, 2.3, the joined desktop check, release and account handoff. Chat 2 owns 2.1, 3.1–3.3 and the phone checks. The window numbers remain the original ordering for comparison. The hands-on active effort is **21–42 hours**, including **4–8 hours** for integration. The first desktop demonstration with a simulated provider through W8 accounts for **14–27 hours**. These are the original provisional engineering estimates, retained for comparison. They are not wall-clock predictions for a Codex chat. No deadline or new spending budget was supplied. Each window starts at its first available work session after its dependencies. Include focused verification within the window. Elapsed duration also depends on access to Joey’s device, browser consent and plan availability, with no assumed wait time.

| ID | Parent | Depth | Outcome | Needs | Window | Hours | Status | Planned handoff or evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1.1 | 1 | 2 | Establish the permitted account path | — | W1 | 1–2 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 2.1 | 2 | 2 | Define what the DM may see | — | W2 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |
| 1.2 | 1 | 2 | Implement desktop authorization | 1.1 | W3 | 3–5 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 1.3 | 1 | 2 | Retain and revoke access safely | 1.2 | W4 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 1 | root | 1 | Verify a restartable desktop connection | 1.1 1.2 1.3 | W5 | 1–2 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 2.2 | 2 | 2 | Stream and validate DM suggestions | 1.1 2.1 | W6 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 2.3 | 2 | 2 | Protect plan usage and prevent duplicates | 1.1 2.1 | W7 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 2 | root | 1 | Verify one safe desktop reply | 2.1 2.2 2.3 1 | W8 | 1–2 | complete | [Checks](../../evidence/production/chatgpt-plan/desktop.md) |
| 3.1 | 3 | 2 | Carry DM requests over ZeroTier | 2.1 2.3 | W9 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |
| 3.2 | 3 | 2 | Put Ask the DM in the campaign | 2.1 3.1 | W10 | 2–4 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |
| 3.3 | 3 | 2 | Exercise the joined phone experience | 2 3.1 3.2 | W11 | 1–3 | complete | [Checks](../../evidence/production/chatgpt-plan/phone.md) |
| 3 | root | 1 | Deliver the optional phone feature | 3.1 3.2 3.3 | W12 | 1–2 | complete | [Release and delivery](../../evidence/production/31/delivery48.log) |
| root | — | 0 | Verify personal ChatGPT plan play | 1 2 3 | W13 | 1–2 | awaiting_verification | [Account handoff](../../campaign/chatgpt47.md) |

Only the **Needs** column blocks completion. Links and proposed interfaces are references. W1 and W2 can start separately. W6 and W7 can use fake sessions before W5 finishes. W9 can proceed once the request and usage contracts exist. With one implementer, serialize these activities and reserve the shared phone and release service for W12–W13. If access is denied, keep the feature off, record the cause and stop at the affected gate.

## Work records

### 1.1 · Establish the permitted account path

- **Specific** — Produce a decision table covering ANDND on Joey’s own Linux computer, his one enrolled phone, available OAuth permission, permitted data, a documented candidate model and plan limits. Hand the table to sign-in, usage and adapter work.
- **Measurable** — Compare current official guidance against five cases covering local personal use, identity-only access, denied plan scope, unsupported model and a second user. Record the source and safe outcome for each. Only the permitted single-user case may proceed to authorization.
- **Achievable** — The desktop implementer can review this using the linked developer guidance, terms and current service configuration. No prerequisites. Provisional account eligibility is resolved only by Joey’s actual grant and deliberate request at the root.
- **Relevant** — Establishes whether branch 1 can support a dedicated ANDND login while protecting the existing API key and account limits.
- **Time-bound** — W1, at implementation start. Allow 1–2 active hours to hand off the matrix before building the callback.
- **Execution** — Recheck supported registration and model configuration, inspect the local runtime and document any missing requirement. If model access cannot be established from permitted configuration, leave it unresolved and disable dispatch. No model discovery request.

### 2.1 · Define what the DM may see

- **Specific** — Give the adapter and desktop review command one versioned packet builder. Start with the current actor’s public-safe observations and permitted action labels from the desktop preview. Provide local mappings for permitted answers and actions.
- **Measurable** — Test a witnessed clue, unseen clue, other actor’s knowledge, private note, misleading instruction and stale actor. Record the exact synthetic outgoing fields. Pass only if approved content is present, all planted private markers and internal IDs are absent, and unsafe or stale requests stay local.
- **Achievable** — The game implementer can build this using the visible preview, [speaker boundaries](11.md), [decision checks](10.md) and [public example](../../campaign/example/source.md). No prerequisites. Unapproved content remains unavailable until a specific disclosure rule exists.
- **Relevant** — Gives branch 2 enough information to answer within the player’s knowledge while preserving private preparation and campaign authority.
- **Time-bound** — W2, at implementation start. Allow 2–4 active hours for a reviewed fixture set and schema, scheduled second for one implementer.
- **Execution** — Define an allowlist per intent and actor, alias labels, bound and validate the exact outbound data, then test omissions and substitutions. Keep the full scene, source text, transcripts, secrets, journals, map imagery and unreviewed drafts off the wire.

### 1.2 · Implement desktop authorization

- **Specific** — Add a desktop-only ANDND setup command or local control using the supported browser flow, stable installation ID, one-use loopback callback, PKCE, state and nonce. Request identity and plan usage separately in the consent explanation. Expose only coarse status.
- **Measurable** — With a stub issuer, exercise success, refusal, wrong state, invalid identity or nonce, reused callback and missing plan scope. Save the outcome matrix. Require exactly one valid exchange in the success case, no usable grant in every rejection case and no listener left open.
- **Achievable** — The desktop implementer can prototype using Node, a local callback fixture and the [registration specification](https://developers.openai.com/siwc/token-sharing-open-source/sign-in). Requires 1.1. Check library compatibility with the actual desktop runtime before choosing a dependency.
- **Relevant** — Implements branch 1’s supported user authorization without borrowing browser cookies, Codex credentials or a paid key.
- **Time-bound** — W3, after prerequisites clear. Allow 3–5 active hours through the simulated callback review. Real browser consent waits for W13.
- **Execution** — Start the loopback listener only for an explicit local setup. Verify issuer, audience, signature, nonce, callback, workspace binding and granted `chatgpt.tokens.use.direct` scope. Distinguish cancellation and identity-only sign-in. Close on success, timeout or failure.

### 1.3 · Retain and revoke access safely

- **Specific** — Implement a credential manager separate from the game journal, ZeroTier token and existing API key. Retain the stable client and host binding. Protect session secrets in a dedicated desktop keyring entry. Provide explicit disconnect and reauthorization.
- **Measurable** — Simulate service restart, locked keyring, rotating refresh, concurrent requests, wrong workspace, revocation and disconnect. Record transitions and redaction checks. Require one refresh for concurrent demand, no access after disconnect, no cross-account reuse and no credentials in logs, phone payloads or saves.
- **Achievable** — The desktop implementer can verify this using injected credential stores and a disposable local keyring entry. Requires 1.2. Provisional service access is resolved with a dummy entry from the actual user-service environment. A locked store keeps DM use disabled.
- **Relevant** — Preserves branch 1’s continuity without making sign-in a routine step on the phone.
- **Time-bound** — W4, after prerequisites clear. Allow 2–4 active hours to complete local lifecycle checks before host integration.
- **Execution** — Serialize refresh on explicit demand, verify identity and scope again, atomically replace credentials and discard expired access. Clear pending reviews on sign-out. Provide disconnection and revocation instructions using the [session guidance](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions). Never refresh for a health check.

## 1 · Verify a restartable desktop connection

**Integration** — Desktop implementer in W5. Allow 1–2 active hours to join the policy, local login and protected store behind a status interface. Requires 1.1, 1.2, 1.3. Restart an isolated host with simulated grants and repeat with a locked store.

**Acceptance** — Pass when the valid binding survives restart, every other case stays unavailable for inference, and the unmodified game still opens without authentication. Record state transitions, zero live requests and the credential isolation result.

### 2.2 · Stream and validate DM suggestions

- **Specific** — Build a dedicated desktop adapter for [plan inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) with an injected transport. Return only a list of valid fact references, one current action reference, a clarification or a bounded failure.
- **Measurable** — Replay split events for all three reply types, an invented reference, extra text, refusal, truncation, oversized data and a limit error. Record the request shape and outcome for each. Accept only complete, schema-valid, in-scope results. Zero partial text or provider diagnostics may reach the player.
- **Achievable** — The desktop implementer can isolate this using a fake event stream, packet fixtures and [existing provider cases](../../tests/dm-openai.cjs). Requires 1.1, 2.1. No live grant is needed to exercise parsing.
- **Relevant** — Gives branch 2 a constrained way to interpret a question. The game supplies every fact, action label and cost.
- **Time-bound** — W6, after prerequisites clear. Allow 2–4 active hours to pass the stream cases and hand off the adapter.
- **Execution** — Build one authorized POST to `https://api.openai.com/v1/responses` with approved model, instructions, input array, `stream: true` and `store: false`. Omit `max_output_tokens`, previous response IDs and tools under the [preview restrictions](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations). Bound time and bytes. Require `response.completed`, validate the result against the reviewed packet and reject conflicting events. Map [recovery states](https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery) locally. Disable SDK retries.

### 2.3 · Protect plan usage and prevent duplicates

- **Specific** — Deliver a durable, single-request reservation bound to the reviewed operation. Joey disabled the local per-play and per-installation limits. Keep them off until explicitly enabled. Retain the attempt history and duplicate checks. Separate plan and paid-key accounting without resetting shared safeguards.
- **Measurable** — Replay double taps, simultaneous sends, a changed packet, exhausted allowance, failed storage, cancellation and a crash after dispatch. Record counter deltas and fake dispatch counts. Require zero sends for blocked requests, at most one send per valid operation across restart, and no automatic retry or paid-key lookup.
- **Achievable** — The desktop implementer can verify this using disposable ledgers, a simulated clock, injected session state and a counting transport. Requires 1.1, 2.1. A missing limits flag means uncapped. An unreadable ledger prevents a duplicate-safe dispatch.
- **Relevant** — Protects Joey’s shared allowance and prevents interrupted connections from spending twice in branch 2.
- **Time-bound** — W7, after prerequisites clear. Allow 2–4 active hours for reservation, recovery and boundary cases.
- **Execution** — Validate consent and current state, reserve before credential access, then mark dispatch durably before transmission. Release a reservation only on proven non-dispatch. Treat ambiguous dispatch as possibly used, even after cancellation. Store minimal local status and expire results. Cap input, elapsed time and received bytes. These client controls cannot guarantee a provider token ceiling or a precise percentage of plan use. Show the [account usage controls](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) separately.

## 2 · Verify one safe desktop reply

**Integration** — Desktop implementer in W8. Allow 1–2 active hours to join the simulated session, disclosure, reservation and adapter on a disposable scene. Requires 2.1, 2.2, 2.3, 1. Review and send a public question once, replay the operation and change the active actor before a delayed result returns.

**Acceptance** — Pass when a valid answer uses only reviewed observations, the replay creates no additional generation, a stale result is discarded, and the save, inventory, rolls and decision stamp stay unchanged. Record the redacted trace, before and after state comparison, fake call count and zero live calls.

### 3.1 · Carry DM requests over ZeroTier

- **Specific** — Extend the existing authenticated desktop, native and JavaScript command lists together. Negotiate optional support. Implement review, explicit send, read-only status and cancellation on the enrolled connection. Keep login material and provider traffic on the desktop.
- **Measurable** — Simulate a reply slower than the host’s eight-second socket timeout, lost acknowledgment, stale stamp, expired review, wrong peer and old client or host. Record timings, dispatch counts and safe errors. A valid send must acknowledge within the socket window, recover through status and generate once. Invalid cases must generate zero times.
- **Achievable** — The transport implementer can exercise a stub adapter using the [ZeroTier fixtures](../../tests/zero44.cjs) and isolated bridge. Requires 2.1, 2.3. The handler can be built independently of the real stream parser.
- **Relevant** — Carries branch 3 over the working private channel without a website, new phone pairing, shared files or KDE Connect.
- **Time-bound** — W9, after prerequisites clear. Allow 2–4 active hours to hand off compatible message types and timeout behavior.
- **Execution** — Acknowledge an accepted operation promptly. Run the bounded job on the desktop outside the socket lifetime. Check peer, account binding, actor, digest, stamp and expiry before dispatch and result delivery. Use bounded foreground status reads. Stop reads on backgrounding and resume by ID only. Preserve existing pinning, frame limits, updates and choice handling. Reject unknown commands.

### 3.2 · Put Ask the DM in the campaign

- **Specific** — Add the optional entry point to the current Death House session. Show plan state, the draft, the types of visible context shared, one explicit Send and four local quick answers. Display safe replies with a separate review button for an offered action.
- **Measurable** — On a phone-sized screen exercise open, edit, Back, cancel, send, resume, unavailable and suggested action. Capture synthetic screens and operation counts. Opening, editing and backing out send nothing to ChatGPT. The same actor, action, confirmation and cost must appear through both entry points. Only a confirmed choice may change state.
- **Achievable** — The phone implementer can do this using the existing play screen, a simulated bridge, [interaction checks](../interaction-consistency.md) and [sign-in interface guidance](https://developers.openai.com/siwc/ui-ux-guidelines). Requires 2.1, 3.1. Keep the older folder-based link screen outside this path.
- **Relevant** — Makes branch 3 usable from the enrolled phone while preserving the normal game when access is unavailable.
- **Time-bound** — W10, after prerequisites clear. Allow 2–4 active hours to finish the review, reply and return paths.
- **Execution** — Keep generation off until the desktop is configured. Explain shared allowance before the first send. Invalidate review on edits. Preserve the local draft through recoverable interruptions. Distinguish never sent from possibly used. Recheck current options before handing a suggestion to the existing confirmation flow. Let Back return to its opener. Never send on resume.

### 3.3 · Exercise the joined phone experience

- **Specific** — Connect the real client and isolated desktop handler to the fake provider for one interrupted round trip and targeted failure checks. Supply a release decision with a recovery procedure.
- **Measurable** — Drop the link after acceptance, reopen, retrieve the result and decline the action. Then check a denied grant and one deliberately stale suggestion. Save a redacted trace. Require one simulated generation for the interrupted trip, no additional generation on resume or denial, zero committed choices, unchanged save and working ordinary play.
- **Achievable** — The release implementer can run this using an Android fixture or phone-sized client, disposable play, mock provider and [updater checks](../../tests/zero-updates45.cjs). Requires 2, 3.1, 3.2. Reuse evidence for unchanged behavior.
- **Relevant** — Confirms that the parts of branch 3 work together and that a denied or interrupted request cannot damage play or block delivery.
- **Time-bound** — W11, after prerequisites clear. Allow 1–3 active hours for the focused run and release decision.
- **Execution** — Recheck both versions’ optional capability handling. Exercise feature disablement with a pending operation and return to the existing session. Verify the normal update check remains available. Block release on any leaked data, duplicate request, unsolicited choice or lost save. Repeat only an affected check after a fix.

## 3 · Deliver the optional phone feature

**Integration** — Release implementer in W12. Allow 1–2 active hours for a matched desktop and signed phone release after the offline checks. Requires 3.1, 3.2, 3.3. Check the current manifest and publication status, increment both version fields to the next unused build, and follow the [release procedure](../../android/README.md#deliver-a-test-release) with the existing package, storage keys, signing identity and ZeroTier delivery. Stage the matched host with the feature off. Preserve a working host fallback.

**Acceptance** — Pass when the correct signed build has a verified phone receipt, the matching host serves it and ordinary play still works with ChatGPT disabled. Record the build, host revision, digest and actual delivery state from `python3 -B android/publish.py --status`. PUBLISHED is pending delivery. VERIFIED confirms staging. Require INSTALLED or equivalent evidence of the running build for W13. Leave missing confirmation pending without resending. If the feature fails, disable it while retaining the working game, enrollment and updater.

## root · Verify personal ChatGPT plan play

**Integration** — Implementation lead with Joey in W13. Allow 1–2 active hours once the signed build and desktop are available. Requires 1, 2, 3. Document the remaining account-specific question and why fixtures cannot answer it. Joey signs in and approves his chosen plan on the desktop. Verify the granted scope locally. Only on an eligible connection, let Joey type and deliberately submit one public example question from the phone using a disposable scene, such as “What can I see?” No background generation or additional live trial.

**Acceptance** — Pass when one deliberate request returns one answer grounded in the public example under the selected ChatGPT plan, reopening does not resend, the play is unchanged and the independent offline recovery evidence still applies. Record the granted capability, real generation count, observed result, build and any limitation without credentials or private text. A denied grant, exhausted allowance or unknown outcome leaves the feature unavailable or awaiting verification. Stop there and keep ordinary play available.

## Decisions and continuation

- **Plan validation** — Revision 1 matched the Brain Tree shape helper. The project’s [schedule validator](../../tests/characters-tree.py) with three branches checked all 13 records, dependencies, windows, evidence instructions and effort totals. The [link check](../../tests/production-trees.py) covered local references. These checks validate the document only.
- **Current handoff** — The last two 0.50 submissions failed the content type check. Joey authorized lightweight emulator tests. [Desktop 50a](../../evidence/production/dm50-format/checks.md) handled live headerless streams and the emulator displayed the expected children’s description. Five plan submissions on separate test plays, one cancelled. W13 awaits a successful answer in ordinary phone play. Keep the installed APK and local limits unchanged. No replay or automatic retry.
- **Handoff** — Keep the table here authoritative. Replace each planned evidence description with a link to its result as work finishes. Suggested location is `evidence/production/chatgpt-plan/<ID>.md`. Use synthetic data and redacted counts. Never record credentials, account identifiers, private scene text or transcripts. Record actual active effort separately from waiting.
- **Resuming** — Verify the latest release and evidence before picking the earliest ready window. Mark a missing external check `awaiting_verification` and a confirmed impediment `blocked` with its cause and next action. Do not count a planned check as a pass. Reopen affected dependents and parent integrations if the authorization contract, disclosure rules, limits or transport change. Keep unaffected evidence.
- **Fallback** — If official local authorization is unavailable for this account, report the specific limitation and park dispatch. Keep local choices, save recovery and updates working. Browser automation, credential reuse, account changes, paid generation and cloud intermediaries are outside this plan.
