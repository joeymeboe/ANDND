# Persistent movement controller · Brain Tree XX

## Brief

Revision 1 · move-162 · Plan and execute. A player who finishes walking can tap a valid destination on arrival and see the character advance on the first eligible animation frame, even with a one-second local save delay. Keep Stop, normal pace, camera, companion, redirects, offline saving and later sync. A genuine interruption such as a fight or a decision still takes priority. No timer-based grace period, bypassing the rules, duplicate movement, lost reached steps or publishing predicted steps.

Use the approved 0.161 [unified navigation](unified-navigation.md), original 0.160 arrival traces, weighted planner, ticket and isolated worker. The 0.160 proof showed that a marker could be queued while the walk waited. 0.161 proved mid-walk turns. Neither established the new arrival requirement. Feature evidence in private/release162/ and [release tooling](automated-release.md). Only one authorized ZeroTier update after the verification gate. Keep player data untouched. No providers.

## Shape and schedule

N 3, M 2, nine leaves plus four integrations, all 13 nodes expanded. Component count of each ID denotes depth. Its prefix is its parent, with single digits belonging to root. Three Astra Low roles work in parallel, Chat 1 reviews and releases. Time allowances below are **uncorrected** low-confidence active minutes, starting at the indicated step and finishing before that branch joins. Fixture preparation and interface agreement can overlap. Finish this session, no deadline supplied. Build waits and phone receipt are separate.

The game view retains control at a safe arrival. A continuation is addressed by its origin, reached prefix and validated target. The phone writer resolves subsequent input in order, independent of the screen clock, and prevents obsolete results overtaking newer commands. A real stop or failure must reconcile to a valid saved location. The UI and authority owners agree the precise transport before editing. This is a reference interface. Dependencies in Achievable and integrations block acceptance only.

## SMART plans

| ID | Specific | Measurable | Achievable | Relevant | Time-bound | Execution | Status |
|---|---|---|---|---|---|---|---|
| 1.1 | Keep the arriving actor, board, legal graph and touch owner available. | Check the old final pose can start a route without awaiting a reply or remount. Record controller behavior. | motion, existing minimap and waypoint tools. | Accept a new tap immediately. | Start now, 3–6. | Trace landing and define handoff. | complete |
| 1.2 | Start replacement travel at that pose on the first frame after a valid tap. | Check pose changes on the first eligible frame at the existing pace with no reset or prior path replay. | motion after 1.1 with worker contract. | Preserve motion and perception. | After 1.1, 5–10. | Carry origin, phase and follower. Check new and mid-walk goals. | complete |
| 1.3 | Reconcile the session and map without overwriting a newer walk. | Confirm old replies cannot hide Stop or steal the camera and actions validate against the right decision. | motion after 1.2, 2.1. | Avoid race conditions. | After 1.2 and 2.1, 3–7. | Test stop and delayed result. | complete |
| 2.1 | Define the immediate next-leg contract for the local worker. | In isolated play confirm it retains ordered identity and refuses a stale or interrupted continuation. | writer with 0.161 ticket and rules. | Keep saves independent of input. | Start now, 3–7. | Agree handoff and guards. | complete |
| 2.2 | Execute and persist reached legs exactly once, preserving old journals. | Check planned and reached prefixes on delayed completion and Stop. Preserve operation order. | writer after 2.1. | Protect real progress. | After 2.1, 5–10. | Serialize, reconcile and inspect synthetic receipts. | complete |
| 2.3 | Reconcile interruptions and failed continuations. | Prove blocked or obsolete steps are not saved and older authoritative data remains recoverable. | writer after 2.2 with isolated worker fixture. | Keep combat and recovery intact. | After 2.2, 3–7. | Exercise negative cases, hand off proof. | complete |
| 3.1 | Adapt the offline phone-size game probe to hold a real save for 1,000 ms and tap immediately. | Record hold times, tap dispatch, rendered positions and frame timestamps. Fail marker-only movement. | timing with disposable prior fixtures. | Reproduce the original problem. | Start now, 3–7. | Instrument storage and frame observation outside product. | complete |
| 3.2 | Compare the first eligible frame and arrival against the measured route. | Require visible displacement on frame one while saving, completion at intended cell, normal continued travel and same cold resume. Inspect 320 and 390 views. | timing after 3.1 and 1, 2. | Prove next-frame play before release. | After joins, 4–10. | Capture actual game and bind to candidate. | complete |
| 3.3 | Validate and publish one reviewed build using the release runner. | Require matched candidate and signing receipt, delivery status and distinct publish meter or documented counter gap. | Chat 1 using runner after 3.2 and 1, 2. | Deliver the verified change and quantify the cost. | After 3.2, 3–7 plus signing waits. | Verify candidate, inspect both decisions, publish then report. | complete |

## Integration

| ID | Children and acceptance method | Owner and schedule |
|---|---|---|
| 1 | Join 1.1–1.3. Inspect live map motion, session ownership, interruption safety and retained camera. | Chat 1 after UI work, 2 minutes. |
| 2 | Join 2.1–2.3. Verify ordered durable writes against the continuation API, including Stop and old save support. | Chat 1 after worker changes, 2 minutes. |
| 3 | Join 3.1–3.3. Compare timestamped traces, images, candidate digests, Android decision and receipt. | Chat 1 following delivery check, 2 minutes. |
| root | Combine 1–3. Record release, observed timing, measured token scope and combined automation. | Chat 1 after all three, 2 minutes. |

## Continuation

Start with 0.161 installed. Work outside the queue under the existing release owner procedure. This plan does not authorize changing real player progress.

Motion, writer and timing are separate Astra Low assignments. Chat 1 owns acceptance of all integrations. Treat the publish-only observations as a subset of the release and the whole task. Take signed approval, delivery and immediate report as dedicated consecutive calls.

## Integration notes

1 and 2 joined. Live UI continuation reuses the same actor and route. The worker derives an offer only from a verified landing and seals reached prefixes in order. A shortened redirect that ends on a compact receipt now projects the full landing first. Controller and worker fixtures cover dwell, Stop, companions, stale targets, encounters, delayed writes and recovery of the first committed leg when the next write fails. Prior four authority routes including stair return passed. The timing fixture delays a real disposable primary write. Production files are never instrumented for release.

3 and root complete through publication. The approved assets match private/release162/view/final/check.json and summary.json. First new position on the frame directly following landing in the immediate pointer tests at 320 and 390. Input release to first movement measured 12.9 and 11.3 ms, respectively. Trusted browser touchscreen input moved on its first eligible frame in 15.9 and 16.5 ms. Four isolated primary writes took 1000.3–1000.8 ms to commit. Ordinary, doorway and stair reroutes preserved the motion clock without dropping Stop. All seven cold resumes matched. Inspected both widths. Free camera can leave an edge destination partly behind the grid button. These runs measure Chromium with phone viewports. Physical Android timings remain unknown.

0.162 PUBLISHED via ZeroTier. SHA-256 32a9272d64aafccaca4ffc2fec8bda6f5badf873f225f161fa9b2ff2e9ce1620. Previous build, reader and pre-release recovery manifest retained. Three Astra Low roles. One additional check requested from the writer to cover shortened redirects. See private/release162/automation.md and implementation-usage.json for the combined automation report and provisional whole-task counters. The separate automated publish measurement covers one observed model call between signed approval and the matching receipt, with 911 uncached input, 122,817 cached input and 188 output tokens. The shell interval had no separate counter reading. Receipt to report excluded. See ./release report 162 for the full comparison.
