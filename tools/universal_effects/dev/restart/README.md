# Android process restart checks for #74

Use a newly approved test run in this directory. The target is the independent development APK. This runner has no option for a serial number, existing emulator, player directory, published app, phone or desktop service.

## Input and independent verification

1. Check the project holds and weekly reserve. Select a locally built development package with its independent acceptance under `evidence/production/universal-effects/dev74/nativeN`. Never point this at a production APK.
2. Give the test a new numbered tag. Prepare the immutable proposal with `python3 -I -S -B tools/universal_effects/dev/restart/run.py propose coldN cold nativeN`. For the extended journey use `journeyandroidN journey nativeN`. The environment-only profile takes `bootN boot none`.
3. Chat 4 checks the exact files and plan. Only an affirmative source review of the proposal with no open gaps permits `python3 -I -S -B tools/universal_effects/dev/restart/run.py run TAG`. Keep a failed proposal and its result. Change the tag and get a new review before running changed inputs. A result needs its own independent verification.
4. Review `result.json` in the evidence folder and the frames under `private/universal-effects-dev74/TAG`. Compare frame hashes, separate process IDs and the complete stored record before and after each interruption. No frame or runtime output belongs in the next package.

## Test boundaries

For interruptions around acknowledgement, the outbox read intentionally prevents deletion. Never poll a replica store once the acknowledgement transaction may be waiting on the outbox. This can itself stall the probe. Allow a bounded window and require a live barrier at process death. On the next cold start, before reconnecting, prove that the same payment is both queued and independently accepted. Fail if the exact receipt, sequence or head is missing. After retry only delivery bookkeeping may change. See [the two-role check](../../../../evidence/production/universal-effects/dev74/walkpay3/acceptance.json).

A new namespace exposes loopback and KVM only. The SDK, system image and selected inputs are read-only. The only persistent write area in that sandbox is the new private run folder. The host launcher records the outer receipt and checks the stop markers. The Android home, signing key, app copy, AVD and private adb server are temporary. No USB, device selection or outbound route is available. Android and its debugging daemon can restart while booting. Wait for readiness before making a single transport binding. Check identity and reject a populated device before installing.

Android instrumentation requires a matching certificate. The original development key was discarded. A fresh key signs a copy of the independently accepted APK and a separate test controller. Compare every non-signature entry including the manifest, DEX and all ten assets, then verify the installed files. The result applies to these contents and test signing, not a production signature, update or physical phone.

The controller starts the actual Android activity, invokes ordinary UI controls and reads the disposable WebView's IndexedDB. It never writes a save or calls the resolver. The app's own worker performs all changes. A bounded read transaction on the outbox can deliberately hold up a write. This tests killing a process while a save is waiting to commit. It does not simulate storage hardware failure. Between launches the host checks the live process ID, captures a frame, force-stops that app, verifies disappearance and requires a new process ID.

The extended journey covers both party slots and widths, combat, return and offline delivery. The replica is local. Holding deletion of the first queued message after acceptance tests the lost acknowledgement case. Production synchronization, historical conversion and physical devices remain separate work.
