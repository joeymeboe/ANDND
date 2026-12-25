# ANDND for Android

The Android app packages the playable project file `ANDND-Play.html` in a fullscreen WebView. It needs Android 8.0 or newer, an up-to-date Android System WebView, and a device with OpenGL ES 3 and working WebGL. The app targets API 35. It requests permission to invoke the Android package installer for local updates. Version 0.50 also requests INTERNET for the native [ZeroTier connection](../campaign/zero44.md). WebView network loads and cleartext traffic remain blocked. No broad storage permission is requested.

## Campaign storage

The current client opens the [paired campaign](../campaign/session40.md) directly. It keeps random bookmark IDs under `andnd.campaign.bookmarks.1` and display settings under `andnd.display.1`. Existing compatible character drafts are read only. The desktop owns the campaign and its backups. The Android host retains its previous offline origin and storage locations. The 0.50 page never opens or overwrites the standalone adventure or Bell Lane save files.

## Build locally

The native client requires the configured desktop endpoint and certificate. The build generates ZeroTarget.java with the public address, port and certificate digest. Preserve the desktop identity across upgrades. See [host administration](../campaign/zero44.md).

Use Bash, JDK 21, the Android 35 platform, Android Build Tools 35.0.0, Python 3, the standard Unix tools, zip and unzip. Gradle and network access are unnecessary once those tools are installed. The generated icon PNGs are included.

Local packaging is held during the [architecture audit](../design/production/architecture-audit.md). Preserve the configured SDK and existing signing identity.

The script signs the versioned APK, currently `ANDND-0.50.apk`, checks the signature and alignment, and compares the embedded HTML byte for byte with the original. Intermediate builds go in `private/android/`. If you change the launcher art, run `node android/icon.cjs` with Sharp available and `views/hero.png` in the project before building.

**Keep the signing files private.** The first build generates a local signing key and random password in `private/signing/`. Preserve both files together in a secure backup. Reuse that key and raise the version code in `AndroidManifest.xml` for updates. An independent rebuild with a new key cannot update an existing installation signed by the original key.

## Deliver a test release

The original package ID `io.joey.briarwick`, WebView origin, storage keys and signing certificate preserve the 0.1 installation. The launcher name is **ANDND**. Each release must increase both version fields in the Android manifest.

1. Keep the game host running. After architecture approval, verify the matching reader before releasing as described in [host administration](../campaign/zero44.md). The 0.50 host preserves the 0.46 class rules and the frozen 0.45 reader for earlier campaigns. [Ask the DM](../campaign/chatgpt47.md) uses the same enrolled ZeroTier connection. Only the desktop contacts ChatGPT.
2. Only after the [architecture review](../design/production/architecture-audit.md) authorizes a release, increment both Android versions and run `bash android/release.sh`. It builds, verifies the signing identity and package, and publishes the signed file and metadata atomically for the enrolled device. `--dry-run` skips publication and delivery. Only 0.45 had a final KDE transfer.
3. Check `python3 -B android/publish.py --status`. PUBLISHED means waiting for the device, VERIFIED means the APK passed checks and was staged, and INSTALLED means the phone reported the same code and SHA-256 for its installed application. An offline device can catch up later. Do not rebuild or resend to check.
4. The app checks at launch, on resume and about 90 seconds after each check while in the foreground. **Updates → Check now** runs a manual check. Only a newer build is downloaded. **Select one APK** remains available for local recovery.

The native worker verifies size, SHA-256, package, signer and version before committing a read-only file in private storage. An interrupted download leaves the previous staged update intact. Tap **Update** and approve Android installation. **Disconnect folder** releases a previous directory grant. Neither gameplay nor updates needs that grant.

The focused transport test `node tests/zero-updates45.cjs` requires JAVA_HOME and OpenSSL. It checks the real TLS handler and Java stream reader with temporary enrollment and local fixture data.

[Android file access](https://developer.android.com/training/data-storage/shared/documents-files) · [Android installer approval](https://developer.android.com/reference/android/content/pm/PackageManager#canRequestPackageInstalls()) · [App replacement event](https://developer.android.com/reference/android/content/Intent#ACTION_MY_PACKAGE_REPLACED)

## Runtime checks

The [0.18 lifecycle test](../tests/android-linked.cjs) uses two **disposable test-signed** builds on an isolated Android 35 emulator. It restores a 0.17 map, upgrades, plays both encounters through the touch controls and force-stops at a targeted spell, item pickup, pending ending and completed play. Compare the [test receipt](../evidence/linked-campaign/android.log) with the [signed audit](../evidence/linked-campaign/signed.log). Only the standard release script signs and shares a finished release.

For 0.17, [the grid test](../tests/android-grid-017.cjs) uses isolated 0.16 and 0.17 debug fixtures signed by the same disposable key. Start with the older fixture installed on a new offline API 35 test profile. Run `node tests/android-grid-017.cjs "$SERIAL" "$OLD" "$NEW"` with the test signer fingerprint set as described below. The test waits for the old grid preference to survive a restart before upgrading and compares the restored board and map projection.

For the [0.15 reader](../tests/android-area-play.cjs) and [0.16 DM update](../tests/android-area-dm.cjs), use disposable signed fixtures with the same tested game digest and separate app profiles. Keep the real phone and signing files out of lifecycle tests. The [release audit](../tests/release-audit.py) checks two independent public assemblies, APK membership, the expected signer and package, the WebView origin, permissions, storage names and bytecode. Use the frozen HTML and emulator DEX digests as inputs. It never sends an installer.

[0.15 lifecycle evidence](../evidence/campaign-loading/android.log) · [0.16 lifecycle evidence](../evidence/release/android-0.16.log)


The automated lifecycle checks use a fresh English API 35 emulator named `ANDND_TEST_*` with airplane mode enabled. Build the old and new test packages in a temporary checkout with a disposable signing identity shared by the pair. Never supply a production APK. Set `JAVA_HOME`, `ANDROID_HOME` and `ANDND_TEST_CERT_SHA256` from the test certificate. Use the serial of that isolated emulator in place of the example below.

For the [0.14 street party checks](../tests/android-follow.cjs), start with disposable 0.13 installed on the clean profile. The test recruits a companion, upgrades to disposable 0.14 and checks both save slots, the 3D models, walking, waiting, rejoining and door travel. Compare the [upgrade log](../evidence/street-party/android.log) and the [cold start](../evidence/street-party/android-probe-launch.png).

```sh
node tests/android-follow.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
```

For the [0.13 interaction checks](../tests/android-transitions.cjs), start with disposable 0.12 installed on the clean profile. The test prepares an old menu entry, installs the disposable 0.13 update, verifies the same two save generations and touches the rendered objects. See [the upgrade log](../evidence/transitions/android.log).

```sh
node tests/android-transitions.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
```

For the [movement checks](../tests/android-controls.cjs), start one isolated profile with disposable 0.11 installed and a second empty profile with disposable 0.12 installed. The first command upgrades the first profile in place. Compare [the recorded run](../evidence/controls/android.log).

```sh
node tests/android-controls.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
node tests/android-controls.cjs "$FRESH_AVD" "$OLD" "$NEW" --fresh
```

For [stage 4](../tests/android-exploration.cjs) use the same isolated setup with disposable builds of 0.10 and 0.11. Use a clean second profile for the new install. If the installer already completed the upgrade after the first command, append `--installed` to the second. See [the lifecycle results](../evidence/exploration/android.log).

```sh
node tests/android-exploration.cjs "$UPGRADE_AVD" "$OLD"
node tests/android-exploration.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
node tests/android-exploration.cjs "$FRESH_AVD" "$OLD" "$NEW" --fresh
```

For [stage 3](../tests/android-tactics.cjs), use disposable debuggable 0.9 and 0.10 packages with the exact game HTML. Start with a disposable emulator on 0.9, plus an independent clean test install of 0.10. The first command prepares a pending reaction. The second can also accept `--installed` if the native installer test already performed the upgrade.

```sh
node tests/android-tactics.cjs "$UPGRADE_AVD" "$OLD"
node tests/android-tactics.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
node tests/android-tactics.cjs "$FRESH_AVD" "$OLD" "$NEW" --fresh
```

For [stage 2](../tests/android-characters.cjs), prepare disposable, debuggable builds of 0.8 and 0.9 with the matching game HTML. Use a fresh test emulator with 0.8 installed and a separate one with 0.9 installed. The first command creates a pending decision. The second upgrades the same test profile. The third checks the empty profile.

```sh
node tests/android-characters.cjs "$UPGRADE_AVD" "$OLD"
node tests/android-characters.cjs "$UPGRADE_AVD" "$OLD" "$NEW"
node tests/android-characters.cjs "$FRESH_AVD" "$OLD" "$NEW" --fresh
```

For [0.8 update recovery](../tests/android-inbox.py), start with a freshly installed and running disposable 0.7 fixture, a 0.8 candidate and three higher versions built from the 0.8 sources. All five must be debuggable, share a disposable signer and use the original game content. Keep the emulator unlocked and offline. Set `BELL_QA_SHOTS` to save screenshots.

```sh
python3 -B tests/android-inbox.py emulator-5584 "$OLD" "$CANDIDATE" "$MANUAL" "$AUTO" "$FUTURE"
```

For the 0.6 to 0.7 upgrade, use debuggable test builds containing the original release HTML. Install the 0.6 fixture on a fresh test emulator first. The [upgrade test](../tests/android-quest-only.cjs) checks the live Shield prompt, withdrawal, old saves and local updates. Set `BELL_QA_SHOTS` to save screenshots.

```sh
node tests/android-quest-only.cjs emulator-5584 "$OLD" "$NEW"
```

The following historical checks require fixtures with the practice screens still present.

```sh
bash tests/android-emulator.sh --check "$OLD" "$NEW"
bash tests/android-emulator.sh --disposable emulator-5584 "$OLD" "$NEW"
python3 -B tests/android-trials.py --disposable emulator-5584 "$OLD" "$NEW"
```

The first command inspects the APKs locally. The second installs the older build, exercises rotation and Back, interrupts an installation and upgrades in place. The third checks that the installed APK matches the candidate, grants the app access to its fresh test folder, checks cleanup and restarts mid-fight. Use an empty test profile. The Android installer confirmation screen and physical transfer are separate from the package-manager tests.

* Enable airplane mode before launch. The app intercepts its local HTML request, uses a stable WebView origin for browser storage and blocks network loads and direct file access. Its native bridge handles the two quest save slots described below.
* Rotate during play. The existing WebView should resize without reloading. Dark margins keep the game outside camera cutouts and mandatory system gestures.
* Press Android Back. A synchronous `window.briarBack()` result of `true` handles the event in the game. Otherwise Android offers **Keep playing** and **Exit**.
* Restart and check a saved preference. The app’s local data is separate from your regular browser. Clearing app storage or uninstalling removes local saves.

## Campaign save verification

The bundled page can read and replace only two quest files through [BellDisk](src/io/joey/briarwick/BellDisk.java). Each change verifies the prior pair of tokens, syncs an atomic replacement and compares the saved bytes. This avoids losing a just-accepted turn when Android kills a WebView before its local storage reaches disk. The original controls and practice preferences keep their WebView keys.

For the original 0.6 [Bell Lane lifecycle tests](../tests/android-bell.cjs), use an isolated offline API 35 emulator and three disposable debuggable APKs with the same test certificate. Supply a legacy build, a quest build and a higher version carrying the same quest HTML. The harness compares state and the restored board around process stops and package replacement. Set `BELL_QA_SHOTS` for screenshots. The release manifest and app omit test debugging.

```sh
node tests/android-bell.cjs emulator-5584 "$LEGACY" "$QUEST" "$LATER"
```

With the temporary folder granted by the cleanup stage of `tests/android-trials.py`, use a fourth, higher disposable version to check the native installer. Run `python3 -B tests/android-bell-install.py emulator-5584 "$LATER" "$NEXT"` to verify cancellation, accepted replacement, quest retention and installer cleanup.
