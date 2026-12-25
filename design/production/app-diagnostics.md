# 73 · App-wide diagnostics · Brain Tree XX

Revision 2 · 21/21 implementation checks · Android 0.167 published over ZeroTier · Phone pickup pending

## What Joey should see

**Start with Resume campaign.** With Debug mode on, the existing wait screen should show the current operation and elapsed time under “Checking the current decision…”. Examples are “Checking local save”, “Replaying history · 420 of 900” and “Drawing the map”. Show a count only when the engine knows the total. If the app genuinely needs the desktop, say what it is waiting for. Never invent progress while a stage is stuck. Keep Back usable. [#62](../../ROADMAP.md#campaign-resume-loading-bar) owns the loading bar and can reuse these events.

**Settings → Diagnostics → Last resume** should show the total from tap to usable controls, time on the loading screen, the slowest blocking stage, a stage breakdown, cache result and outcome. Include first visible game frame and first usable controls separately. Preserve the last interrupted attempt if a retry succeeds. Highlight work that continued in the background. An unusually slow or failed resume should leave evidence without requiring a screenshot or another attempt.

**Settings → Diagnostics → Report uploads** should show a live bar such as “3 of 5 reports delivered · 2 remaining”, the current state, last desktop acknowledgement in local time and any retention losses. Include **Report issue** and **Upload now**. Show campaign backup separately using its existing status. Debug mode off stops recording and delivery and clears pending diagnostic data, leaving saves alone.

**Across the app**, a tap that does nothing should be traceable to a missed input, a rejected action, queued work, slow processing, missing display update or an unknown cause. The desktop should give a short evidence-backed explanation without an agent reading raw logs. No permanent overlay on the 3D world.

## Starting evidence and shared contract

- Reuse the [0.165 recorder](debug-mode.md), [loading checkpoints](loading-checkpoints.md) and [Barovia regression](barovia-arrival.md). The earlier 135-square phone trace showed a 5,732 ms save wait with a maximum 35 ms frame gap. The current recorder times the next animation frame. It cannot establish whether the intended action took effect. The 0.166 delayed replay is the positive control.
- Live path to trace first: `game/session-ui.js` → `game/house-offline.js` → `campaign/offline/worker.js` → `campaign/offline/loading.js` and the journal → response validation → actual scene and controls. Track cold app launch separately from time after the tap. A first download, local resume, recovery, and a retry are distinct paths.
- Extend `game/walk-debug.js` and `AndndPerf.java` where necessary. Each attempt gets a short, report-local number. Link parent and child events with monotonic offsets, stage, start/end, outcome, wait reason and relevant counts. Correlate clocks at handoffs. Preserve overlapping work and distinguish blocked time from background time. Do not add concurrent durations together. Mark unavailable measurements explicitly.
- Keep a bounded rolling buffer, cheap counters and a small, separate persistent record of the last unfinished stage. Never block gameplay on diagnostics. Use approved numeric event and reason codes. Exclude names, save identifiers, story content, raw input coordinates, typed text, screenshots, map data, raw exceptions, credentials and save contents. Diagnostics use local processing and the existing authenticated ZeroTier route. No model calls or external analytics.
- Today the sender keeps six reports, the desktop keeps 64, and version 1 accepts up to 23 rows of 80 integers. Use these as compatibility and storage baselines. Version the new payload explicitly, negotiate support and keep old queued reports readable. Check the Android bridge, receiver and native release proof before changing the wire. Never relabel a new payload as version 1. If the desktop is older, keep incompatible reports queued and show why.

## Shape and schedule

N = 4, M = 2. Four outcomes divide resume, app coverage, delivery and interpretation. All 16 leaves and five integrations are expanded. The prefix is the parent of each depth-two leaf. Branches 1–4 are depth-one children of root. Joey authorized implementation, scoped tests and one ZeroTier update. Revision 2 retains all revision 1 task IDs.

The proposed owners are Astra Low roles A, B and C for branches 1, 2 and 3. A takes branch 4 after the resume example. Chat 1 owns acceptance and integration. The windows below are **uncorrected**, low-confidence active minutes after each start condition. Browser, build, phone and delivery waits are separate. No deadline supplied. Reuse evidence and record actual effort, waits, interventions and token counters including coordinator time at execution.

### 1 · Resume campaign first

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Define shared event codes, stage boundaries and a sample resume trace. | A fixture with concurrent sync attributes only the actual blocking interval to resume and rejects unknown payload fields. | A, recorder and worker, no blocker after authorization. | Give every branch one definition of completion. | On start, 4–8 | Trace the request through the UI and worker, publish the schema and fixture. | complete |
| 1.2 | Measure tap, wait screen, worker readiness, request queue, checkpoint lookup and validation, journal read, recovery, history replay and reply. | Compare warm and cold loads, missing or stale checkpoint, valid backup, offline local save and first copy. Each identifies the path, counts, waits and outcome. | A after 1.1, disposable checkpoint and sync fixtures. | Explain time spent behind the wait screen. | After 1.1, 8–16 | Instrument actual boundaries and retain stage timings, cache reasons, save size and history counts. | complete |
| 1.3 | Measure response decoding, state restoration, world preparation, first displayed screen and input readiness. | A slow display and a disabled control produce different timelines. Resume into exploration, combat or a pending decision reaches the intended usable screen. | A after 1.2, scene and interface hooks. | A returned save can still leave the player waiting. | After 1.2, 5–10 | Link the first matching display and control activation to the request. Track first real input separately if present. | complete |
| 1.4 | Show current stage on the wait screen and Last resume in Settings. Retain interrupted and failed attempts. | A deliberately delayed replay is correctly identified. Back, retry, failure and process restart preserve the right attempt. Debug off removes diagnostic text. | A after 1.3, Settings and session UI. | Let Joey see where loading stopped. | After 1.3, 6–12 | Capture 320 and 390 px screens. Compare elapsed time with an independent observer and verify existing saves and Back. | complete |

### 2 · App-wide coverage and incident capture

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 2.1 | Inventory every app entry point and subsystem, including Android startup, WebView, lifecycle, settings, linking, updates, content, creation, play and recovery. | Match registered screens, routes and native entry points to a trace and owner or an explicit coverage gap. Flag future unclassified additions. | B after 1.1, existing client and native dispatchers. | Prevent silent coverage gaps beyond the map. | After 1.1, 4–8 | Generate the inventory, identify shared hooks and distinguish Android-owned external screens. | complete |
| 2.2 | Connect touch and control events to accepted, deferred, cancelled, superseded, rejected and visibly applied outcomes. | A queued waypoint, rejected combat target, inventory transfer and delayed menu each show a distinct outcome and reason. Barovia 165 and 166 separate delayed movement from a slow frame. | B after 2.1 and branch 1 acceptance, shared handlers and delayed replay. | Explain unresponsive controls anywhere. | After both, 8–16 | Instrument common dispatch and completion points, including taps without a matching handler. Preserve legitimate multi-tap gestures. | complete |
| 2.3 | Connect renderer, camera, navigation, combat, spells, character screens, journal, Ask the DM, saves, sync and Android resource events. | Each inventory group has an exercised route. Inject representative render, worker, network and storage delays and distinguish them with correlated events. | B after 2.2, existing game counters, Android sampler and mocks. | Separate game delays from device or connection problems. | After 2.2, 10–20 | Reuse existing metrics. Record only request stages and status codes for external services. Explicitly flag unavailable native counters. | complete |
| 2.4 | Capture automatic and manual incidents with context before and after the event. | Inject a freeze, repeated unhandled taps, deferred action, stalled resume, save failure, exception and interrupted launch. A normal walk, ordinary idle and background pause produce no false freeze. | B after 2.3, rolling buffer and lifecycle hooks. | Preserve intermittent problems without constant uploads. | After 2.3, 6–12 | Calibrate triggers with healthy traces. Merge overlapping events, preserve manual captures, and mark interrupted sessions without assuming a crash. | complete |

### 3 · Durable delivery and Settings

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 3.1 | Extend existing phone, bridge and desktop validation for the shared payload. | Old reports drain, new reports round-trip with a compatible receiver, an old receiver leaves them pending, malformed data is refused. | C after 1.1, PerfDelivery, ZeroLink and campaign/session-zero44.cjs. | Protect existing installs and reports. | After 1.1, 6–12 | Check version negotiation, reproduce the native build if changed, and run the disposable receiver fixture. | complete |
| 3.2 | Persist the report queue, acknowledgement state, retries, failure reasons and losses separately from game saves. | Offline restart, dropped reply, duplicate delivery, full storage, eviction, foreground interruption and reconnection preserve honest counts. | C after 3.1, existing sender and desktop receipts. | Keep delivery reliable without slowing play. | After 3.1, 6–12 | Count a report once after matching acknowledgement. Preserve pending work on cancellation and prioritize gameplay and backups. | complete |
| 3.3 | Add live progress and last successful delivery to Settings. | In a five-report batch, three acknowledgements show 60% and two remaining. A retry never advances the bar. New arrivals enter the next batch. Show idle, paused, offline, retrying, failed and delivered states. | C after 3.2 and branch 1 acceptance, existing Diagnostics tab. | Make queued and received reports distinguishable. | After both, 5–10 | Subscribe to sender state while visible. Show an indeterminate indicator for one transfer, separate save status and visible gaps if reports were discarded. | complete |
| 3.4 | Wire Report issue, Upload now, in-game capture shortcut and existing off switch. | A manual capture preserves the incident before navigating away. Offline sends wait. Repeated taps never duplicate submissions. Debug off cancels and clears only diagnostics. | C after 3.3 and 2.4, real queue and UI. | Let Joey preserve an issue even if automatic detection misses it. | After both, 4–8 | Exercise controls, cancellation and restart. Inspect both phone widths and verify gameplay still preempts reports. | complete |

### 4 · Desktop diagnosis and regression detection

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 4.1 | Extend tools/performance-report.cjs to reconstruct attempts and print stage timelines. | Both versions decode. Overlapping samples and totals are counted once. Missing events and clock uncertainty stay visible. | A after branch 1, sample and retained numeric fixtures. | Turn a report into a useful account of the delay. | After 1, 5–10 | Parse, correlate, distinguish blocking and concurrent work, and retain a detailed view. | complete |
| 4.2 | Automatically summarize each receipt with the slowest blocking stage, observed impact and confidence. | Correctly classify delayed checkpoint validation, replay, rendering, input deferral and storage. Leave ambiguous cases unresolved. | A after 4.1 and 3.1, local desktop reader. | Avoid an agent reading every log. | After both, 6–12 | Analyze after durable receipt, off the request path. Rebuild a missing summary without resending. | complete |
| 4.3 | Group similar incidents and compare comparable versions and devices without persistent device identifiers. | Separate warm and cold resumes, save-size ranges, pace and connection state. Duplicates do not inflate totals. Sparse or incident-only samples carry a warning. | A after 4.2, archived and synthetic datasets. | Identify repeat failures and whether fixes hold. | After 4.2, 5–10 | Compare matched traces, report sample counts and avoid estimating all-player failure rates from incident reports. | complete |
| 4.4 | Automate release checks for coverage, privacy and recorder cost. | Known delays are detected, redaction fixtures pass, buffers stay bounded and measured diagnostics overhead causes no lost input, added blocking I/O or movement-gate regression. | A after 4.3, 2 and 3, existing release and replay fixtures. | Keep diagnostics useful and inexpensive. | After all, 6–12 | Compare on and off using matched runs. Check generated coverage, payload size, runtime cost, offline saves and queue recovery. | complete |

## Integration and handoff

| ID | Children | Owner and active window after children | Passing evidence | Status |
|---|---|---|---|---|
| 1 | 1.1–1.4 | A and Chat 1, 3–6 | Accept one real offline Resume campaign journey with an intentional delay, matching timeline, usable controls and phone screenshots before expanding instrumentation. | complete |
| 2 | 2.1–2.4 | B, 3–6 | Reconcile the inventory with exercised paths. Record unavoidable platform blind spots. A missing app-owned route keeps this open. | complete |
| 3 | 3.1–3.4 | C, 3–6 | Trace a captured incident through restart and authenticated acknowledgement. Confirm progress, no duplicate, privacy and unaffected save sync. | complete |
| 4 | 4.1–4.4 | A, 3–6 | Generate a concise diagnosis from integrated reports. Check matched comparisons, unknowns, overhead and redaction evidence. | complete |
| root | 1–4 | Chat 1, 5–10 plus release waits | Independently verify the same release candidate from Resume tap through offline capture, Settings, reconnect and desktop diagnosis. Inspect the app, protect current saves, consolidate automation and usage and use the approved delivery procedure only during authorized implementation. Record the actual receipt and device evidence separately. | complete |

**Execution order.** A starts 1.1. B inventories surfaces and C prepares compatibility after the schema is agreed. A completes the resume example before expanding across the app. A then handles desktop analysis while B and C finish instrumentation and delivery. C can use the schema fixture before real incident capture exists. Close 2 and 3 before 4.4, then 4 and root. Dependencies above are blocking. Earlier designs and fixtures are reference inputs.

**Handoff.** The authorized release is published. Observe the existing receipt only. Keep #62 separate. Future changes should reuse the recorder, receiver and existing offline fixtures.


## Implementation ledger

Chat 1 coordinates the direct maintenance assignment outside the adopted queue. A is resume73, B is coverage73 and C is delivery73. Reuse the V1 performance transport, negotiate the inner format, retain the native envelope and keep acknowledgements independent of game saves. The working contract is private/diagnostics73/resume/contract.md. Test only isolated data and the actual release candidate. A change to the bundled reader can cause the first resume after upgrade to rebuild the local acceleration checkpoint. Preserve the original journal and compare cold and warm load paths.


### Review record

- **1** · The offline journey uses a disposable 208-decision campaign and a controlled delay in history replay. Both phone widths show the operation, known history length and elapsed time, then the game. The observer times the first enabled control independently. Back, retry, restart, the last interrupted attempt, a verified warm load and clearing only diagnostic records were checked. The worker fixture covers missing, stale and invalid checkpoints, suffix replay and mirror recovery. First download and combat or pending-decision readiness have branch checks. Only the exploration journey was rendered end to end. See private/diagnostics73/resume/.
- **2** · The inventory covers 79 client and worker modules and 19 Android classes. The assembled app exercised Settings, creation, resume, the game menu, reporting, powers, camera, inventory and Game Log. Controlled handlers distinguish deferred, rejected, cancelled and superseded input, worker, storage, render and network delays, context loss, a stalled foreground resume and unexpected interruption. Timing marks distinguish dispatch, an opportunity to paint and actual control readiness. The recorder can miss physical touches Android never passes on, early process death and work inside the OS picker or installer. See private/diagnostics73/coverage/ and native/.
- **3** · Both Settings widths show queued, sending, partial, confirmed and loss states. Three acknowledgements out of five produce 60%. The next batch waits. A manual report persists immediately, and new activity can add a bounded follow-up. Isolated TLS exercised negotiation, mismatched replies, lost acknowledgement, duplicate suppression, restart, preemption and 27 malformed inputs. The caps remain six queued and 64 received. See private/diagnostics73/delivery/.
- **4.1–4.3** · Each accepted report gets a private summary after receipt. Run `node tools/performance-report.cjs --detail` for timing, `--compare` for matched samples or `--rebuild` for missing summaries. The reader flags incomplete and overlapping intervals. Selected incidents cannot establish a general failure rate. Privacy and cost checks cover 5,000 synthetic inputs per mode with no synchronous input writes. This measures recorder cost in a VM. See private/diagnostics73/desktop/.

- **4.4 and root** · The release collector checks the surface inventory and selects diagnostic input, desktop and loopback tests when relevant files change. The first collection correctly refused a changed input fixture. The second used the final sources. Both 320 and 390 px offline captures restored and accepted follow-on movement on the first available frame, with worst gaps of 19.5 and 47.7 ms, including 100 squares at 3×. The diagnostic journey matched both candidate hashes before adding a controlled 1,350 ms replay delay. The desktop reported 2,683 and 2,708 ms to usable controls, within 6 ms of the independent observer. Verified checkpoint resumes measured 399 and 394 ms. These are browser measurements. The original checkpoint may need a one-time rebuild on upgrade. Two recovery copies, nine queued operations, 20 desktop comparisons and both native builds passed review. The signed APK matched the reviewed HTML, worker and Android code. Published once via release167a. Receipt PUBLISHED, device staging and physical timing unverified. See private/release167/diagnostics/, auto/, save/, desktop/, native/ and review/.

### Automation and usage

The joined observations are in private/diagnostics73/automation.md. We automated route inventory, repeatable delay and retry fixtures, receipt analysis, comparison grouping and release checks. Future work could generate the numeric vocabulary from one schema and freeze test inputs before timed collection so late edits cannot waste a capture.

The four Astra Low assignments covered resume and analysis, app instrumentation, delivery and native evidence. Chat 1 coordinated and reviewed the combined result, hooked checks into release collection and approved the exact build and signed package. No player intervention, live provider calls or access to player content for diagnostics tests. At the post-publication reading, actual elapsed time was 1,023 seconds including waits. Worker elapsed times overlapped. Active time is unavailable. See private/diagnostics73/implementation-usage.json.

| Observed tokens | Uncached input | Cached input | Output |
|---|---:|---:|---:|
| Astra Low workers | 287,132 | 19,182,040 | 63,493 |
| Coordinator, provisional at reading | 189,570 | 22,179,320 | 20,095 |
| Release, included in coordinator | 16,822 | 4,434,211 | 5,106 |
| Publication, included in release | 1,681 | 440,826 | 388 |

Counts overlap as labeled. They do not measure account usage or savings. The four ship invocations resumed one release. No duplicate submission.
