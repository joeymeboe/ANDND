# Enrolled Android releases

**#74 is development only.** Keep its package, signing, storage and replica separate. Do not invoke this pipeline for a development build. The [fresh save baseline](../../design/production/universal-effects.md#supported-campaigns) applies only to isolated work. Keep all serving recovery and release safeguards in force.

Use the repository root and an authorized release window. The enrolled channel, signing identity, source baseline, old APKs, desktop trees, installed receipts and previous independent approvals must be intact. The runner detects the existing desktop SDK, JDK and Node modules, respecting environment overrides. Keep diagnostic mode unset. Chat 1 starts authorized deliveries and owns any independent manual decisions. Use the actual candidate author. The CLI relies on that role agreement on the shared account. Keep the evidence private.

## Normal run · Publishing Engine V2

Use the known published version code for P, for example 165. If unknown, read `./release status` once. This command authorizes only P + 1.

```sh
./release ship --after P --author AUTHOR
```

* The runner checks the predecessor, takes a recovery snapshot, versions the candidate, selects checks, collects offline game evidence, applies independent build and package review, signs, activates the desktop reader, checks its process identity, publishes once and summarizes the receipt and usage. Repeat the same command with the original P and author after an interruption. An already completed request returns its receipt. An unresolved submission blocks another send.
* `--wait SECONDS` optionally observes installation. The default returns the latest receipt immediately. To check later use `./release watch N --wait SECONDS` for version N. PUBLISHED awaits pickup, VERIFIED confirms staging and INSTALLED confirms the matching installed APK. A timeout only ends observation.
* The collector binds 320 and 390 phone captures and cold restores to the actual HTML and worker, using local Chromium and disposable data. Use CHROME for an explicit local browser path. Movement requires the interrupted replay and the long 3× replay with first-frame and timing checks. Other changes record timing for diagnosis. A failed required replay stops the release. Preserve the failure and investigate.
* The separate release-v2 reviewer can approve version-only repackaging and bounded diagnostic delivery timing or retention changes with matching source and proof. Unfamiliar behavior or visuals require Chat 1 to review the change and the actual game. Native changes require reassessment of the pinned native baseline. Signed approval still checks the exact package, identity and approved inputs independently.

App diagnostics builds check the surface inventory. Relevant changes also run the input, report and loopback fixtures. Finish fixture edits before starting a timed collection. The collector pins their inputs and results in the review.

### When the command requests review

Inspect the listed changes, captures and draft. If the feature needs additional evidence, use the evidence command below with the complete set of required proofs and use the resulting draft. Only after independent acceptance, resume with the exact pending digest and findings.

```sh
./release ship --after P --author AUTHOR --accept-build SHA --reason 'Independent findings'
```

If signed review needs a manual decision, inspect the signed draft and package before using `./release approve-signed N SHA 'Independent findings'`. Resume with the original ship command. Never change author, override a failed check or approve a stale digest to continue.

## Manual fallback

Use the current published code for P and its successor for N. Replace the uppercase placeholders. Stop to review the evidence at each decision. Run each command only after its predecessor succeeds.

```sh
./release status
./release next --after P --author AUTHOR
./release evidence N --widths 320 390 --verified --restored --summary 'OBSERVATIONS' FILE...
./release approve-build N BUILD_DRAFT_SHA 'BUILD REVIEW REASON'
./release next
./release approve-signed N SIGNED_DRAFT_SHA 'SIGNED REVIEW REASON'
./release publish N
./release report N
```

* Status reads the latest published bytes and receipt. Selecting a new version requires an exact predecessor, so replaying an old start cannot bump again. Preparation captures or verifies an independent backup, increments both manifest fields atomically and runs offline delta, reader, save and package checks. It lists changed paths. Check `private/releaseN/delta.json` for scope and hashes.
* Run the necessary feature-specific checks against that candidate. Supply repository-relative files in `private/releaseN/`, `evidence/` or `tests/`. Include phone screenshots for both asserted widths, feature results and restore evidence. For movement changes add `--movement --zero-delay` with evidence of direct and interrupted journeys, camera stability, timing and cold resume. The runner also pins the journey and restore test sources. The flags attest to real observations. Paths and hashes alone cannot verify gameplay.
* Evidence writes `integration.json` with the candidate digests, claims, summary and file hashes. Inspect all proof including the feature scope and both widths before using the displayed SHA of `review/build.draft.json`. Next stages the reader without activation and prepares the signed APK once. It can inspect a preexisting APK for that active plan. Inspect `review/signed.draft.json` and the package checks before using its separate SHA. Never put secrets in reasons or summaries.
* In manual mode `publish N` activates the approved reader and submits. It checks the service and running reader, dry-runs the publisher, journals intent and checks the actual matching feed receipt. PUBLISHED awaits the phone, VERIFIED means staged and INSTALLED means matching installed bytes. Use `status` for later updates. Usage collection failures are visible and do not block delivery.

## Optional isolated publish measurement

For a dedicated manual measurement only, run signed approval, `./release publish N` and `./release report N` as **three separate consecutive coordinator tool calls** in the same thread. Keep each call dedicated to that command. Signed approval arms the publish meter. The publish call marks the action before activation and a matching receipt closes it, including on recovery. Run the report immediately afterward so the meter can distinguish the next completed counter. The publish reading overlaps the full release window and must be reported separately, never added to it. Missing or ambiguous readings are gaps. See [release usage](USAGE.md) for scope and recovery.

## Recovery

Repeat the original ship command to resume V2. For a manual run use `./release next`. The runner serializes mutations and keeps a private checkpoint under `private/release-pipeline/runner/`. Prior clients, backups, staged readers and APKs stay available. An old root HTML file is archived in `private/releaseN/review/prior/` only after comparing the signed decision and APK asset. Resolve foreign files, incomplete backups or mismatched stages independently. Never overwrite an APK.

Before approval, `./release refresh N` archives previous diagnostic receipts and the draft in a new `superseded-*` directory and reruns diagnostics against corrected inputs under the same version. Resupply feature evidence. After approval, stop on drift and reconcile separately. To finish a decision interrupted during its trust update, repeat that exact approval with identical digest and reason.

After a publication interruption, check `./release status` and resume the same request to reconcile. A matching receipt closes usage tracking. An unresolved intent blocks submission even if the feed still shows the predecessor. Preserve the checkpoint and reconcile the channel with the coordinator before any further action. Never resend to test delivery.

Run `python3 -I -B tools/release/runner-test.py` for a disposable rehearsal. It replaces the subprocess boundary and cannot exercise a real device or service.
