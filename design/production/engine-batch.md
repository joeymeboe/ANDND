# Engine upgrades and next work

December 15, 2026 · [Operator guide](../../campaign/engine-batch/README.md) · [Offline evidence](../../evidence/production/engine-batch/receipt.md) · [Automation](../../evidence/production/engine-batch/automation.md) · [Priority list](../../TODO.md)

## Scope completed

Chat 1 integrated source checks, comparisons, class progression and spell dependencies. Three Astra 6.3 workers handled character examples (high), magic and quest checks (medium), and the inventory and preference matrix (low). The existing mapmaking tools keep their private scenes and release procedure. The new work applies their repeatable batches, explicit exceptions and replay evidence to the other content builders. The spell builder supplied the pattern for a separate catalog, reader inventory and grouped review.

| ID | Responsibility | Evidence |
|---|---|---|
| C | Character and power previews, generated template cases | [Adapter](../../campaign/engine-batch/characters.cjs) and [template checks](../../tests/engine-batch/template-cases.cjs) |
| S | Spell registration, current reader and grant join | [Adapter](../../campaign/engine-batch/spells.cjs) and [cross-engine comparison](../../campaign/engine-batch/report.cjs) |
| A | Animation reuse and command verification | [Recipe probe](../../campaign/engine-batch/magic.cjs) and [failure isolation](../../tests/engine-batch/magic.cjs) |
| R | Optional rules storage combinations | [Generator](../../campaign/engine-batch/preferences.cjs) and [coverage](../../tests/engine-batch/preferences.cjs) |
| Q | Quest witnesses and replay | [Adapter](../../campaign/engine-batch/quests.cjs) and [bounded checks](../../tests/engine-batch/quests.cjs) |
| I | Snapshot reuse, class gaps, review groups and handoff | [Runner](../../campaign/engine-batch/run.cjs), [level coverage](../../campaign/engine-batch/progression.cjs) and [focused checks](../../tests/engine-batch/run.cjs) |

## Active overnight run

Joey approved the run and its 20-minute check. See the [current assignments and decisions](overnight.md). Keep the local development agent paused under #39. Preserve existing holds, approvals and release rules. Apply the overnight API authorization below.

Chat 1 should coordinate and develop alongside the others. Use Astra 6.3 only, Ultra for Chat 1, low for straightforward work and higher reasoning for dependencies, rules decisions and integration. Start at the top of the current priority list. Prefer independently owned changes, keep scarce shared files with one owner, and reuse the current schedules, handoffs and matching evidence. Start with the highest eligible item, currently #1 including #2 and #3.

At each requested 20-minute check, inspect worker progress and the first unblocked priority. Resolve pending questions, restart eligible work and move idle workers to independent scopes. Keep checking while a worker is active or actionable work remains. End the prompt when all work is complete or at a genuine stopping point. Preserve the first unfinished action and dependencies when work pauses. Follow the existing progress and usage instructions for audits.

## Unattended instructions for this run

Include these instructions in the starting assignments and the recurring prompt. They apply to the overnight run only.

**Do not wake Joey.** Send ordinary questions to Chat 1 only. Keep making independent progress while awaiting a reply. Chat 1 should decide reversible details using project evidence and record the question, decision and rationale below. If a question accidentally reaches Joey, do not send a reminder. After 30 seconds without a reply, park only the step that needs the answer. Preserve completed work and continue independent work on the same item first, then the next eligible priority. Silence never grants permission.

**Approvals and other blockers.** Prefer operations already allowed in the workspace. Use the existing automatic review for eligible requests. Avoid starting optional steps that require interactive sign-in or manual confirmation. If a required permission is unavailable, use an authorized alternative or record the exact blocked step, owner and condition for resuming. A prompt cannot dismiss an operating system or app approval dialog. If a worker cannot continue, Chat 1 should keep other workers moving without taking over its files or repeating its request. Keep security settings intact.

**API calls.** Joey authorizes as many necessary development calls as the work requires for this run, overriding the usual offline-only restriction for those calls. Use only `gpt-6-luna` for direct OpenAI API calls. Use standard pricing with low reasoning for ordinary requests or none for the existing strict classifier. No automatic change to another model, premium service tier or alternate billing route. The development chats remain Astra 6.3. Use public or synthetic test inputs, keep credentials in the keyring, and preserve the existing privacy rules. If Luna is unavailable, continue offline and defer only the live check. Avoid blind retries. Record model, counts, token usage and outcome separately from Codex usage. Do not log credentials or player content.

**Coordinator check-in.** Review the current assignments, saved checkpoints, waiting questions and holds. Reassign only independent work when a chat is stalled. Reuse matching checks, keep the release process with Chat 1 and continue until no eligible work or active worker remains. Keep routine notes local for the morning report. Record unresolved approval needs and anything still awaiting phone verification. No routine messages to Joey.

Workers should bring uncertain decisions to Chat 1 first. Use the project's evidence, approved rules sources and relevant community guidance where available. Choose a reasonable reversible default when evidence is incomplete. If still blocked, isolate only the dependent step and continue elsewhere. Log each question, choice, rationale, affected scope and any deferred part here as it happens. Return the list to Joey when work ends.

Keep level 5 as the minimum for each included class. Close #4 at playable level 5 with both sources and both party roles. After the priority list and remaining level 5 work, raise the entire roster to 12 before moving on to 20. A level target never issues a campaign award.

## Decisions for Joey

These are the coordinator’s decisions during engine preparation. See the [overnight log](overnight.md) for subsequent rulings.

| Question | Decision and reason | Follow-up |
|---|---|---|
| Does one advanced subclass cover its parent? | Count the lowest consecutive level across selectable paths in both slots. Show the best path separately so Mastermind cannot hide Assassin’s missing levels. | Keep disabled historical paths visible and separate. |
| Which classes belong in the active count? | Include the 14 creator classes and Mystic in development. Keep Artificer visible as a grant-only reference until it has a reader. | Revisit reference-only classes before the higher-level phase. |
| Can desktop Mystic previews clear #4? | Keep #4 open for effects, saving, recovery and phone play through 5. A level 20 loader is outside this milestone. | Preserve the normal House award cap of 3. |
| Can automation approve content? | Treat generated choices, renderer traces and example routes as offline evidence only. Keep withheld sources, live acceptance and release decisions separate. | Visual checks remain necessary when appearance changes. |
