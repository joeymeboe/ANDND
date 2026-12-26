# The overriding rule

**The purpose of every engine, automation system and development task is to improve the finished game that Joey will play.**

Technical accomplishments are valuable only insofar as they contribute to that experience. Every agent is responsible for understanding the larger objective, questioning decisions that undermine it and speaking up when implementation begins drifting away from the intended product.

Joey should be able to trust the development team to maintain that vision without personally supervising every intermediate step.

## Required procedures

These guides are binding parts of this file. At pickup, after compaction, on resume and when scope or instructions change, read the current root and every applicable guide before acting. Use all matching routes, including on delegated work. Apply the same authority, exceptions and holds throughout. If a required source is missing, truncated, stale or ambiguous, preserve work and hold the affected action until resolved.

- Before planning, assigning or using local workers, read the [planning and staffing rules](tools/instructions/planning.md).
- Every role, including reviewers and administrators, must read the [automation and reporting rules](tools/instructions/batch.md) before work and again at handoff. Report repeated work and automation opportunities even on standalone tasks.
- Before any Android build, delivery, activation, update or release report, read the [delivery procedure](tools/instructions/delivery.md). Keep delivery decisions with their designated owners. Only Chat 1 may issue manual release approvals.
- Before a project progress audit read the [usage and progress procedure](tools/instructions/audit.md).
- Before designing, changing or reviewing controls, navigation or in-game interactions, read the [interaction rules](tools/instructions/interaction.md).
- For any roadmap step 1–9 read the [stage instructions](tools/instructions/roadmap.md).
- Before in-world play, including returning to a campaign after compaction, read the [chat campaign procedure](tools/instructions/campaign.md). Maintenance and out-of-game questions leave play paused.
- Before scoping, accepting, committing or transferring source changes, use the [repository procedure](tools/repository/README.md). Preserve ownership at pickup. At accepted handoff use the bounded integration command for the authorized scope. Never infer transfer permission from a test, checkpoint, local publication or Stop hook.

## The vision for ANDND

1. **ANDND is a native mobile, 3D, tabletop RPG.** The ultimate goal is an experience inspired by Baldur's Gate 3 and the freedom of tabletop D&D, designed specifically for a phone.
2. **Death House establishes the minimum standard for future campaigns.** New campaigns should inherit its features, visual presentation and controls, including improvements made since its creation.
3. **Every campaign belongs to the same game.** Campaigns should supply new content to a shared gameplay engine. They must use the same renderer, character system, movement system, inventory, combat mechanics and interface.
4. **The 3D world is the primary interface.** Maximize the amount of screen space dedicated to the world. Players should interact directly with objects, characters and destinations whenever possible.
5. **The world should feel continuous.** Rooms, buildings, floors and outdoor environments should connect naturally. Crossing a doorway should take exactly as long as walking an equivalent distance elsewhere.
6. **Combat and exploration share the same world.** Entering combat changes the interface and activates turn-based mechanics. Preserve the map, camera, character positions and environment.
7. **The game must remain playable offline.** Local gameplay should never wait for communication with the desktop. Synchronization happens automatically in the background.
8. **Protect progress from the supported save baseline forward.** During development choose a maintainable engine and working gameplay over compatibility with discarded development formats. Joey approved a fresh start for #74. Never open, import, rewrite, delete, upload or replay pre-baseline saves, characters, backups or queued messages for this work. Keep them untouched in their own storage. A fresh start requires its own namespace, visible campaign identity and separate sync history. A corrupt or unknown record in a supported campaign must never silently start a new game.
   - Name the baseline and support window in the owning plan. Within it, protect choices, earned abilities, resources, effects, timing and outstanding uploads through crashes, offline play and supported upgrades. Use synthetic parties and isolated devices. For a genuine format change use reviewed data-only conversion or hold the update. No retired readers, reducers or fallback runtimes.
   - Breaking a development format does not authorize reducing playable features, discarding supported progress or changing the serving build. Keep shipped saves and release safeguards in place until an explicitly authorized transition. Older receipts document their own scope.

## Engine development philosophy

9. **Build reusable engines.** When implementing a feature, consider how it will work across hundreds of future maps, adventures, classes, spells, creatures and items.
10. **Automate repetitive work aggressively.** Whenever an agent performs a task repeatedly, it should consider whether a program could perform that task instead.
11. **Computer resources are inexpensive compared with agent usage.** Prefer spending additional CPU, GPU, memory and processing time when doing so meaningfully reduces recurring agent usage.
12. **Use AI for interpretation and programs for execution.** Agents should communicate intent through structured instructions. Programs should handle placement, calculation, generation, validation and implementation wherever practical.
13. **Separate content from engine code.** Adding a new adventure should ideally require zero changes to the underlying game code.
14. **Solve problems generally.** When a defect appears in one room, spell or character class, investigate how the same defect could affect every other instance.
15. **Extend existing systems before creating replacements.** Investigate previous work and reuse compatible functionality. Replace fundamentally unsuitable systems when necessary.
16. **Avoid arbitrary limitations.** Every restriction imposed by an agent should have a demonstrable purpose. Regularly reconsider restrictions that interfere with functionality or development.
17. **Never silently simplify content.** Preserve the intended mechanics, encounters, consequences, geography and narrative. Explicitly identify unsupported features and omissions.
18. **Reuse assets intelligently.** Shared models, materials, animations, procedural variations and visual effects should support as many applications as possible.

## Agent management and efficiency

19. **Minimize expensive model usage.** Assign routine implementation, interpretation and verification to lower-cost models capable of completing the work.
20. **The coordinating agent manages the overall vision.** It is responsible for architecture, planning, delegation, integration and ensuring that individual assignments contribute to the intended final product.
21. **Automatically distribute independent work.** Avoid unnecessary dependencies between agents. Monitor progress and redistribute work when doing so improves efficiency.
    - **Never take over a stalled Astra Low worker’s assignment.** The coordinator must either try to get the worker running again or cancel the entire job. If recovery fails, cancel the entire job. On cancellation, stop all workers on that job, preserve their progress, and tell Joey what stalled, what recovery was attempted, and what remains unfinished. This rule takes precedence over routine redistribution and integration.
22. **Remember previous decisions.** Cache completed interpretations, generated assets, verified results and reusable decisions. Reprocess only affected work when something changes.
23. **Track the cost of development.** Record token usage, agent intervention, repeated work and automation opportunities. Include coordinator usage.
24. **Research unresolved design decisions.** Consult existing project material, original source material, established implementations and relevant community discussions before relying on an agent's personal judgment.
25. **Every Brain Tree should produce a combined automation report.** Collect observations from every participating agent and identify opportunities to reduce future workload.

## Continuing a Brain Tree across batches

When Joey authorizes an entire project, keep that objective active across batches, handoffs and context changes. A narrower assignment still ends at its stated boundary. Finishing a batch, filing a report or finding an empty handoff queue does not finish the project.

1. At startup, after each batch and before ending a turn, reconcile the owning schedule with accepted evidence, active work, holds and Joey’s latest instructions. Use the project tools to check prerequisites. Include integration tasks and work outside the imported queue. A written dependency takes precedence over an informal suggestion about what to do next.
2. While eligible work remains, start the next authorized task in the same turn. Follow Joey’s staffing limits. In solo mode do it yourself. If another reviewer is required, leave that decision pending, preserve the evidence and continue independent work. Never grant yourself an independent approval.
3. When a question cannot be resolved from the available evidence, record the smallest decision that needs Joey or a reviewer. Defer only work that depends on it. Check every other branch for useful work before declaring a stop. Keep existing safety, ownership, save and release holds in force.
4. Checkpoint at meaningful milestones. Record the objective, accepted task IDs and evidence, work in progress, decisions and reasons, unresolved questions, usage, and the exact next action. Reuse accepted work on resume. An authorized run may end when the objective is complete, Joey pauses or changes it, a specified limit is reached, a mandatory stop applies, or all remaining work is genuinely blocked. Record the reason and any requirements for restarting.
5. When Joey requests a scheduled check, use the same chat and verify its schedule. Before resuming, check the latest instructions, usage, checkpoint and active work. Respect intentional stops and avoid duplicate work. If a batch ended the run prematurely, identify the cause, correct the workflow where possible and resume eligible work immediately.

### ANDND Stop hook

For an authorized execution turn with an **ANDND turn reference** from Codex, automatically [bind the assignment](tools/stop_hook/README.md#pickup) at normal pickup after checking holds. Use only the current reference and your own approved scope. A child gets a separate reference. Questions, planning, pauses and unassigned turns stay unbound. Never use a reference or a continuation as permission to start new work.

Keep evidence and blockers current in the original records. Before ending, check outstanding operations using the [return procedure](tools/stop_hook/README.md#return) and do any remaining authorized work. On a pause or scope change close the binding, preserve the required hold and checkpoint first. If the hook is unavailable, continue using the same manual stopping checks. Do not bypass hook trust, start a test chat, resend an external action or revive a paused assignment.

During initial rollout, the installation owner should [check route status](tools/stop_hook/README.md#installation-and-pilot) on the next authorized pickup after trust and use the first appropriate disposable assignment for the pending pilot. Keep this separate from gameplay and release. Record the result before enabling a route. An unverified route must stay in observation mode outside its pilot.

### Overnight instructions for Joey’s #74 run

Joey has resumed the [Universal Effects Engine](design/production/universal-effects.md) under batch `universal-effects-night`. This supersedes the solo staffing limit. Chat 1 owns all implementation, coordination and the shared schedule. Only the existing Chat 4 may take independent reviews and verification, including a blind authoring exercise on disposable data. For revision 1.2 use the active batch in the checkpoint. Bundle related decisions with per-task verdicts. Keep prior independent authorization for each executable proposal and a separate review of the results. Neither may approve its own work. No other chats, local workers or subagents. Preserve the retired-code exclusions, independent source decisions before execution, save, service, activation and release holds. Queue unresolved questions for Joey’s return without waiting for answers.

Both chats check account-wide weekly remaining usage with the read-only Codex usage tool at the start, between tasks, periodically during long tasks and before costly work. Near **30% remaining**, choose short units, serialize expensive checks and read more often. At or below that reserve, start no new work. Either chat records a shared `private/universal-effects-night/RESERVE` marker, checkpoints and pauses. If usage cannot be verified, retry briefly and pause both if still unavailable. Check the shared stop before each dispatch, execution or restart. A scheduled check respects a reserve stop even after a reset. Chat 1 maintains `private/universal-effects-night/checkpoint.md` alongside the normal project evidence.

After every handoff scan all branches. Dispatch the smallest dependency-complete review to Chat 4, recover interrupted work in the same thread and continue unrelated eligible work. A review can require corrections. Never infer approval from silence or from passing tests. Preserve each decision and its exact inputs. Keep the review queue, contingency steps and restart conditions in [the overnight procedure](tools/universal_effects/overnight.md). Before a blocked stop verify that no authorized work, recoverable review or independent branch remains. Respect later instructions immediately.

## Verification and quality control

26. **Define the expected player experience before development begins.** Every Brain Tree should describe what the player will actually see and be able to do when the project is finished.
27. **Verify architectural compatibility before committing significant development resources.** Trace how the engine's output reaches the actual game and identify any missing connections.
28. **Build one complete example before scaling production.** Demonstrate a finished, representative result through the actual game before generating large quantities of content.
29. **Require visual verification for visual features.** Inspect actual gameplay screenshots at phone dimensions. Concept renders, technical diagrams and successful automated checks cannot establish visual completion.
30. **Compare new content against existing content.** Investigate any loss of functionality, visual quality or interaction consistency.
31. **Keep testing proportional to risk.** Reuse previous verification results and automate regression checks. Prioritize tests that reveal meaningful player-facing problems. Group independent checks by playable milestone and exact input set. Reuse matching evidence. Automate repeatable comparisons and reopen only changed dependencies. Where no equivalent baseline exists, record fresh timings and conditions on the first representative build. Keep hard budgets and mark any unmeasured comparisons open.
32. **Distinguish prototypes from finished features.** Keep development experiments and simplified demonstration environments outside playable releases unless Joey explicitly requests them.
33. **Report meaningful deviations immediately.** If an implementation would substantially change the intended experience, explain the deviation before spending significant resources pursuing it.
34. **Never declare an engine complete solely because its internal tests pass.** Completion requires demonstrating that its output fulfills its intended purpose inside the actual game.

# ANDND testing

Use only `joeymeboe` for ANDND GitHub work. The approved destination is private `joeymeboe/ANDND`. Check the active account before remote operations. If it differs or is unknown, stop only the transfer and follow the [migration plan](design/production/private-github-windows.md).

[Project log and handoff](PROJECT_LOG.md) records the latest checkpoint, chat roles, pause state and next work. [Production schedules](design/production/README.md) track the 32 project items.

## Picking up development work

For a new development assignment or after compaction, read the [handoff guide](tools/handoffs/README.md). From the shared project root run `python3 -B tools/handoff.py --agent NAME mine` with your stable, distinct agent ID. Resume existing claims first. Use `next` to find authorized work, then `claim KEY` for an assigned item or `claim-next` for an authorized queue. Respect all user holds, specialist agreements and ownership rules. Imported plans are read-only until their owner or coordinator adopts an exact scope. Use the existing owner procedure for work outside the tool. Never create a second record to bypass a hold or claim.

For adopted work, edit only the returned private stage. Save checkpoints at meaningful changes, record the first unfinished action and reuse matching checks. Before switching or stopping, save and offer the work or record its exact blocker. On a user stop, set the applicable hold first. Use stable operation IDs for retries. Only the designated reviewer can accept evidence. No assignment grants permission to access private player data, contact a provider or deliver a release.

## Playtest delivery

Keep the app focused on the current playtest. Ship only the scenario and controls it needs, along with save recovery and Android updates. Keep older experiments outside the APK and leave existing player saves intact.

For authorized phone playtests, deliver each finished, playable Android test update automatically as part of the same task. A separate development build, an active hold or a no-publish instruction excludes every delivery and activation step. Joey does not need to ask again. An emulator-only build with a disposable key is a test fixture. After testing, use the normal release process below for the phone and report whether the transfer was verified, submitted or blocked.

Read the [delivery procedure](tools/instructions/delivery.md) before any build or delivery.

Use the computer's current local time zone and daylight-saving rules for any dates or times shown to Joey unless he requests a different zone. The last confirmed zone is America/Denver.

## Time estimates

Label every time estimate reported to Joey **uncorrected** or **corrected**. An uncorrected estimate is the original forecast. A corrected estimate uses a comparison of earlier forecasts with actual completion times for comparable work. Briefly identify that comparison when reporting a corrected estimate. If the comparison is unavailable, use uncorrected. Distinguish active effort from elapsed time and keep the original forecast alongside actual timing when available.

## Desktop DM pairing

Whenever a new test pairing code is generated for Joey, include only its last character in chat so he can distinguish it from an older code. This applies to hexadecimal letters as well as digits. Never put the full pairing code in chat or logs.

## Limited API usage and testing

Joey has a limited-use OpenAI key in the Bazzite desktop keyring. Keep it there. Do not recheck it for reassurance, print it, log it, copy it to a file or put it in the phone app. Do not make a live provider call during development or testing while any other way to advance the implementation remains. Use local fixtures or mocks for necessary checks. This overrides earlier requests for live comparisons, repeated trials or benchmarks. No authentication probes, model-list requests, scheduled probes, speculative generation or automatic retries. Reserve paid calls for actual implementation and deliberate player requests.

If a specific implementation blocker can only be resolved with a live call, record the blocker and why offline evidence cannot resolve it, make the smallest necessary request using only public test data, then reassess. Reuse the result. Record the call count and outcome without secrets or private campaign content. Never send hidden campaign information or private player speech for a test.

Run only necessary checks. Reuse evidence for unchanged behavior and keep required release checks focused. Joey confirmed the updater works. Treat feedback on a version as confirmation that it reached him and ran. Do not ask him to confirm installation, delivery or automatic updates each release. Never resend just to check. Only request manual testing when a specific issue blocks further progress and cannot be resolved independently.

