# Release usage

## Automatic release

Use `./release ship --after P --author AUTHOR` for authorized updates. The runner counts active ship invocations, captures the available coordinator counters and includes a compact summary. The count measures commands reaching the active plan, including resumes. It does not represent model calls or token cost. Reading the compact summary leaves the detailed follow-up boundary open.

A single invocation can prepare, approve and publish between two model readings. If the counters cannot separate those steps, the corresponding usage is unavailable. Never report zero or add the overlapping publish interval to the total. Use `./release report N` only for a requested comparison or an investigation. Keep the release window dedicated and register any additional release-only workers as described below.

## Detailed measurement

Keep the coordinator thread dedicated to release work from the initial ship or manual next command through the matching publication receipt. Prepare features separately. The runner starts the meter after saving the plan and closes it when it observes the matching feed. Run `./release report N` for release code N. The first report after publication records the follow-up boundary. Subsequent reports are read-only and work without the original thread.

The meter reads completed local Codex token counters starting **after** the last counter at start, through the last counter available at finish. This excludes earlier preparation, any still-unreported call and the final reply. If the runner recovers a receipt later, the window extends to that observation. Keep unrelated work out of this interval, including while waiting for recovery. The meter cannot classify mixed work. If work was mixed, discard the comparison.

For each separate release-only worker, run the following commands in that worker's own thread inside the coordinator window. Use one contiguous interval per thread. Finish before publication. Feature workers stay outside this measurement.

```sh
python3 -B tools/release/usage.py worker-start N
python3 -B tools/release/usage.py worker-finish N
```

The private record at `private/release-pipeline/meter/N.json` contains counter anchors, hashed thread identifiers and results. No dialogue or account percentages are saved. Each distinct cumulative increment must agree with the last request counts. Repeated identical events are ignored. Missing data, changed sessions, resets, unmatched increments and unclosed registered workers prevent a complete total. Unregistered threads are invisible. Counts are tokens and observed calls, with cached input counted once. Releases 160 and 161 show only the completed release157 worker as a proxy. Their coordinator records include feature work. For complete readings the report shows current minus reference, with signed percentages relative to each nonzero reference. It also compares the preceding release when a complete meter record exists. Differences cannot establish savings.

## Manual publish-only investigation

Use three consecutive, separate Codex tool calls in the same coordinator thread. After independent signed approval with `./release approve-signed …`, issue the authorized `./release publish N` alone, then read its receipt and run `./release report N` immediately in the next call. Avoid batching commands or doing other work between them.

The runner records the last available counters at successful signed approval, immediately before publish effects and at the matching feed receipt. The first report after that receipt freezes a fourth boundary. These observations live in `private/release-pipeline/meter/N.publish.json` and leave the release-wide record intact.

* **Publish window through receipt** measures coordinator activity after approval through the matching receipt. It includes the interval issuing publish and the interval covering activation, submission and verification of the feed. Both components are shown. This is a subset of release work. Do not add it to the release total.
* **Receipt → first report** is separate. It can include reading the receipt and issuing the report. It excludes the final answer and any later phone check.
* The counters show completed model requests. They cannot price shell execution or associate delayed events with a specific action. An unchanged interval has no independently measurable cost. If another interval advanced continuously, the combined endpoint difference remains measurable. If neither advanced or a boundary is missing or invalid, the publish cost is unavailable. Never infer zero or move a later counter into an earlier interval.
* Retries preserve the original markers. If recovery, intervening work or delayed reporting widened an interval, describe it as such. Discard mixed intervals for action-specific comparisons. Never repeat a publish to improve telemetry.

## Recovery

If the runner was interrupted before recording a boundary, run `python3 -B tools/release/usage.py start N` immediately before continuing release work, or `python3 -B tools/release/usage.py finish N` after verifying the matching publication receipt. Use the original release thread. A late boundary measures only the available interval. Label it as such. Repeated commands preserve existing boundaries, including unavailable readings. Never republish or replace a record for accounting. If the original counters are unavailable, retain the gap.

Run `python3 -I -B tools/release/usage-test.py` for offline fixture checks in an isolated temporary home and checkout.
