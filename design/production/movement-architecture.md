# Movement architecture · Brain Tree XX · revision 1

**0.106 · 21/21 verified** · [Integrated result](../../evidence/production/movement-architecture/r1/result.md) · [Combined automation](../../evidence/production/movement-architecture/r1/automation.md)

December 16, 2026 · Mountain time · Plan and execute the follow-up to #43. The .105 checks covered prepared reversals and a mocked walking clock. Joey still observed holds at squares and thresholds. Preserve that historical evidence, and measure real worker journeys. No deadline supplied. Minimize test runs, use disposable saves and the enrolled update channel only. Do not change the game rules, old saves, phone identity, desktop wire protocol or offline entitlement. Physical phone timing remains unknown until observed there.

N=4, M=2. All 16 leaves and five integrations expanded, 21 nodes total. Dotted IDs have depth two and the integer parent. Each integer has depth one under root. Work proceeds in four branches because history, motion, scene retention and device evidence have separate owners. The coordinator owns integration. All allowances below are uncorrected active minutes with low confidence. Start at the beginning of the indicated window once listed dependencies pass. W1 is parallel design and preparation, W2 implementation, W3 integration and W4 device and release. Allow 45–100 elapsed minutes including parallel work and up to 20 minutes of emulator/build waits. Track publication and installation separately. Inputs are the current .105 reader, app, fixture and #43 evidence. Checks below use the new implementation unless marked historical.

## Interface agreements

A tap sends a local play command with stamp, play, width, operation, first choice and target. The installed worker alone checks the exact route and spends each fresh choice. A one-way reached count authorizes saving that prefix. Stop, disappearance or an actual game interruption must discard the tail. Playback uses one distance clock. Compact intermediate revisions preserve observer continuity. An offered ordinary passage uses one local round trip and keeps both underlying decisions in the existing outbox. Preserve manual decisions and the original hosted path for saves without the installed pack. Same-floor visuals retain the prior surface until the authorized view is ready. Keep full checks on imported state. These are reference contracts, not dependencies on future work.

## Leaf records

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution |
|---|---|---|---|---|---|---|
|1.1|Optimize history reuse in offline bundle|Compare long synthetic replay and digests with unchanged rules, require parity and record timings|History owner, installed reader, no dependency|Reduce cost of each validation|W1 20–35|complete · inspect, bound cache, compare · [result](../../evidence/production/movement-architecture/r1/history/receipt.md)|
|1.2|Resolve a whole offered destination in one worker job|Reject wrong stamp or target, follow fresh offers only, stop on changed state, record fixture|Lead, RoomTravel and phone API, no dependency|Remove UI round trips per tile|W1 6–12|complete · bind, resolve, check · [result](../../evidence/production/movement-architecture/r1/result.md)|
|1.3|Persist reached prefixes and keep pending commands ordered|Stop before and during travel, verify no later revision or duplicated command on reopen|Lead, journal, after 1.2|Protect local progress and replay|W2 5–12|complete · stage, seal, compare · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|1.4|Expose motion channel in installed app|Count one play per destination and no new hosted verbs in fixture and source review|Lead, HouseOffline, after 1.2|Keep ZeroTier out of playback|W2 3–6|complete · wire, gate, inspect · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|2.1|Drive visible path from one clock|Delayed fixture crosses intermediate squares without holding at boundaries at 1/2/3×|Lead, minimap, no dependency|Maintain constant walking speed|W1 5–9|complete · replace loop, trace · [result](../../evidence/production/movement-architecture/r1/clock.json)|
|2.2|Bind the local route to the current view|Trace one destination with the correct final actor and revision, reject stale replies|Lead, session UI, after 1.4 and 2.1|One tap initiates travel|W2 4–8|complete · connect, verify · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|2.3|Cancel motion safely on Stop, background and interruptions|Controlled fixture preserves reached count, reduced motion ends without intermediate animation|Lead, RAF and view lifecycle, after 2.2|Avoid unearned movement|W2 3–6|complete · interrupt, settle, inspect · [result](../../evidence/production/movement-architecture/r1/result.md)|
|2.4|Retain fallback and existing controls|Check step-only adapter and fixed camera/control space on walk|Lead, existing regression, after 2.3|Support old hosted saves|W3 2–5|complete · compare, record · [result](../../evidence/production/movement-architecture/r1/result.md)|
|3.1|Resolve exact go and confirmation together in worker|Check ordinary two-command outbox with one reply, decline nonmatching choices|Lead, reader and journal, no dependency|Avoid a second passage wait|W1 5–9|complete · gate, combine, verify · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|3.2|Prepare doors during movement and pass through observed stamps|Inspect warm and cold paths for correct actor, display and reverse offer|Lead, helper lanes and UI, after 1.2 and 3.1|Stop restarting work at each square|W2 4–8|complete · promote, preload, observe · [result](../../evidence/production/movement-architecture/r1/result.md)|
|3.3|Keep reusable floor meshes and dimmed memory|Check warm reverse reuse plus unchanged observer restrictions with renderer fixture|Display owner, mesh and memory, no dependency|Keep visited rooms visible|W1 12–25|complete · retain, compare · [result](../../evidence/production/movement-architecture/r1/display/receipt.md)|
|3.4|Hand over the surface at arrival|Verify same-floor continuity on immediate returns, no blank intervening game page|Lead, RoomView, after 3.2 and 3.3|Avoid visible reloads|W3 3–6|complete · inspect swap, measure · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|4.1|Build a real worker journey with ground taps|Fixture finds a valid multi-square route, records motion and arrives at expected target|Harness owner, house42, no dependency|Exercise actual input|W1 12–22|complete · instrument, drive · [result](../../evidence/production/movement-architecture/r1/harness/receipt.md)|
|4.2|Measure immediate room reversals|Record tap-to-ready without driver sleeps and match return rooms, count failures|Harness owner, after 4.1|Measure doorway latency honestly|W2 6–12|complete · reverse, aggregate · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|4.3|Run integrated disposable Android journey|Require successful movement, immediate round trips and consistent journal. Record elapsed times and limitations|Lead, emulator, after 1, 2, 3 and 4.2|Qualify signed release|W4 4–10|complete · build fixture, run, inspect · [result](../../evidence/production/movement-architecture/r1/journeys.json)|
|4.4|Publish playable build and record receipt|Compare version, hash and publisher state. Keep phone installation separate|Lead, Android tools, after 4.3|Deliver to Joey|W4 3–7|complete · sign, publish, check · [result](../../evidence/production/movement-architecture/r1/result.md)|

## Integration schedule and evidence

Each parent requires its four children and the listed checks. Execution order follows dependencies above. W1 starts with 1.1, 1.2, 2.1, 3.1, 3.3 and 4.1. Lead serializes its own work. Branch owners can prepare harnesses against the agreement before the final build.

|ID|Children|Lead integration and pass condition|Window and allowance|Status|
|---|---|---|---|---|
|1|1.1–1.4|Build the signed worker source. Match saved history and accepted prefixes against normal reader semantics|W3 3–6|complete|
|2|2.1–2.4|Join client to 1, verify timing and interruption without per-square UI confirmations|W3 3–5|complete|
|3|3.1–3.4|Join passage and memory with 1, confirm reversible travel without extra prompts or blank floor|W3 3–5|complete|
|4|4.1–4.4|Compare fixture build and release inputs, verify actual publication receipt|W4 2–4|complete|
|root|1–4|Reconcile evidence, release, assumptions and combined automation against request and project log|W4 2–4|complete|

Evidence goes in evidence/production/movement-architecture/r1. Reopen any dependent check if an interface changes. Preserve failures and the reason for corrections.

## Integration and continuation

Executed December 16, 2026, approximately 11:40–11:58 MST. Elapsed time includes parallel workers, emulator and publication. Individual active and waiting times were not metered separately. The original estimate above remains uncorrected. The coordinator retained the .105 desktop protocol and the exact pinned traversal input. A private cursor in the worker validates the full continuation. [Checks by branch](../../evidence/production/movement-architecture/r1/result.md#results-by-branch) are the acceptance record for the four joins.

The first integrated device check showed a doorway snap and a delayed release of controls after Stop. Reopened 2.3, 3.4 and 4.3, added cosmetic interpolation on adjacent same-floor arrivals and immediate zero-distance cancellation. Rechecked Android movement and the seated arrival through 19 intermediate poses, six immediate returns and recovery. The two clients matched the eight comparable checkpoints. The last partial walks correctly chose different visible squares at different widths.

**Root accepted** · All child joins passed, the release inputs match, and the ZeroTier publication was checked. PUBLISHED (awaiting phone) ANDND-0.106.apk over ZeroTier. SHA-256 9759c7a04970699fe5855e779179517afa3c657eb49f547acb2c66839685f6ec Physical performance and installation are separate observations. Check status before any future delivery. A cold restore or a save that is still hosted can take longer.
