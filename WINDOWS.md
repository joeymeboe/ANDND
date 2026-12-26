# Run ANDND Debug on Windows

1. Install Git for Windows, Node.js 22 on PATH, and Android Studio with support for [Android Gradle Plugin 8.9.2](https://developer.android.com/build/releases/agp-8-9-0-release-notes). Use a JDK 21 Gradle JVM. The bundled JetBrains Runtime works if it is version 21. Restart Studio after changing PATH.
2. In SDK Manager install Android SDK Platform 35, Build-Tools 35.0.0 (select **Show Package Details**) and Platform-Tools. For an emulator, install Android Emulator and create an API 35 virtual phone with OpenGL ES 3.0 graphics.
3. Clone the private repository into a short local folder. Open the checkout root containing `settings.gradle` in Android Studio. Let Studio select the local SDK and sync using the Gradle wrapper. Keep the first sync and build online to download dependencies. No separate Gradle installation or npm install is needed.
4. Select **app**, choose the emulator and click **Run**. Look for **ANDND Debug**. Check that the local game loads, then close and reopen the app offline. Use disposable saves and files. The Linux publisher, desktop pairing and update installer are outside this workflow.

## Clone from GitHub

Sign in to Git for Windows as `joeymeboe`. In PowerShell, choose an unused destination and run

```powershell
git clone --branch main https://github.com/joeymeboe/ANDND.git C:\src\ANDND
cd C:\src\ANDND
git status
```

Open `C:\src\ANDND` in Android Studio. The repository includes the shared game source. Private campaign packs and the Bazzite publisher's local configuration stay on the original computer.

## Edit a character model or outfit

Follow the [character asset guide](tools/character-assets/README.md). After editing the library, run `node tools/character-assets/build.cjs` from the project root before pressing **Run**. The debug build reads the generated `game/hero-assets.js`. Use `node tools/character-assets/build.cjs --check` to spot an outdated catalog. Keep the edited source and the generated registry together.

## First clone from a local bundle

If the private GitHub repository is unavailable, copy `ANDND-Windows.bundle` to your Windows computer through a trusted channel. It contains the reviewed Git history. Keep the bundle private. From the folder containing it, run

```powershell
git clone -b main .\ANDND-Windows.bundle C:\src\ANDND
cd C:\src\ANDND
git status
```

The original bundle is the older 0.170 snapshot. In a checkout made from that bundle, preserve any edits on a branch, then update a clean `main` using

```powershell
git remote set-url origin https://github.com/joeymeboe/ANDND.git
git fetch origin
git switch main
git merge --ff-only origin/main
```

## PowerShell build

In a new PowerShell window at the checkout root, point JAVA_HOME to your JDK 21 and ANDROID_HOME to the SDK Manager location. For the default installation paths, use

```powershell
$env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
node --version
.\gradlew.bat --version
.\gradlew.bat :app:assembleDebug
```

The output is `app\build\outputs\apk\debug\app-debug.apk`. With only the test emulator connected, `.\gradlew.bat :app:installDebug` installs it. After dependencies are cached, add `--offline` to build without a network. If Studio cannot find Node, check `where.exe node` and restart Studio from a session that sees Node 22.

## Shared source and isolation

Edit the original `android/src`, `android/res`, `game/` and `campaign/` files in the Project view. Files under `app/build/` are regenerated. Gradle runs `tools/studio/assets.cjs` for the local page and worker. Preserve line endings from the repository. If a build recipe pin fails, compare the changed recipe and generated files against a reviewed APK before changing the pin.

Only the debug variant is enabled. It uses the local Android debug key, package `io.joey.briarwick.debug` and provider `io.joey.briarwick.debug.updates`. The launcher uses the shared MainActivity. Studio substitutes an inert desktop target and update panel, omits the update receiver and requests neither Internet nor package installation permission. The game page carries the shared content version. The Android package version is independently labeled `studio`. Do not put signing files, credentials, player saves or private desktop configuration into this checkout.

The wrapper uses Gradle 8.14.8. The distribution SHA-256 is pinned in `gradle/wrapper/gradle-wrapper.properties`. Verify the JAR with `Get-FileHash .\gradle\wrapper\gradle-wrapper.jar -Algorithm SHA256` against [Gradle’s published wrapper checksum](https://services.gradle.org/distributions/gradle-8.14.8-wrapper.jar.sha256).

## Contribute a change from Windows

Keep the [assignment and review](tools/repository/submissions.md) on Bazzite. Record the approved full `main` commit, owner and exact files before editing. Use one short-lived `windows/<task>` branch per change. Start the task name with an ASCII letter or digit. Subsequent characters can also include underscores and hyphens. Only Bazzite integrates into `main`. Keep the scanner in a separate trusted copy of the accepted source. Use Python 3.10 or later and GitHub CLI signed in as `joeymeboe` for an authorized online check.

For example, from a clean checkout where `origin/main` matches the agreed base, set up a documentation change in PowerShell. Substitute your approved task and paths.

```powershell
$Base = git rev-parse refs/remotes/origin/main
$Tool = 'C:\src\ANDND-trusted\tools\repository\windows.py'
git switch -c windows/docs $Base
# Edit WINDOWS.md, then inspect the staged change before committing.
git add -- WINDOWS.md
git diff --cached
git commit -m "Clarify the Windows build"
py -3 -I -B $Tool check --base $Base --path WINDOWS.md
```

Repeat `--path` for each assigned file, including both paths of a rename. The offline check scans the complete outgoing history, including withdrawn edits. A rejected change stays local. Preserve the draft and correct it in a fresh branch from approved main. Keep secrets, personal records and private assets out of every commit and patch.

**Before the first upload**, obtain transfer authority for the reviewed tip. Run the same check with `--online` immediately before sending. It verifies the private `joeymeboe/ANDND` destination, account, current main and branch. Only `available` returns a sendable refspec. Send exactly that full commit ID to the new branch, for example `<checked-tip>:refs/heads/windows/docs`, using the [approved transport](tools/repository/README.md). Never push a moving branch name, other refs, tags or a forced update. If the reply is lost, reconcile the ref first. `already-present` means the tip is there. A mismatch requires review. A pull request is optional for discussion. It grants no merge or delivery authority.

**Private alternative.** If the Windows checker is unavailable, keep GitHub untouched. Export only the assigned text changes. Git writes the bytes directly, avoiding PowerShell text conversion.

```powershell
$Patch = Join-Path $env:TEMP 'andnd-docs.patch'
git diff --no-ext-diff --no-textconv --no-renames --full-index "--output=$Patch" $Base HEAD -- WINDOWS.md
Get-FileHash $Patch -Algorithm SHA256
```

Inspect the patch privately. Return it through a trusted private channel with its digest and original base. On Bazzite, the owner compares both to the assignment, chooses an unused private review directory outside the source checkout and runs from the trusted project root with the agreed values.

```sh
python3 -I -B tools/repository/windows.py review --base "$BASE" --path WINDOWS.md --patch "$PATCH" --sha256 "$DIGEST" --output "$REVIEW_DIR"
git -C "$REVIEW_DIR" diff --cached --no-ext-diff --no-textconv
```

Inspect the cached diff only after `awaiting-review`. The command checks the patch against the pinned base and stages it only in the separate review index. Reconcile changed inputs and obtain the normal review before integration. Preserve the source, patch and any refused review folder. A local rehearsal verified CRLF handling and case-insensitive Git settings on Linux. Native Windows confirmation remains open.
