# Run ANDND Debug on Windows

1. Install Git for Windows, Node.js 22 on PATH, and Android Studio with support for [Android Gradle Plugin 8.9.2](https://developer.android.com/build/releases/agp-8-9-0-release-notes). Use a JDK 21 Gradle JVM. The bundled JetBrains Runtime works if it is version 21. Restart Studio after changing PATH.
2. In SDK Manager install Android SDK Platform 35, Build-Tools 35.0.0 (select **Show Package Details**) and Platform-Tools. For an emulator, install Android Emulator and create an API 35 virtual phone with OpenGL ES 3.0 graphics.
3. Clone the private repository into a short local folder. Open the checkout root containing `settings.gradle` in Android Studio. Let Studio select the local SDK and sync using the Gradle wrapper. Keep the first sync and build online to download dependencies. No separate Gradle installation or npm install is needed.
4. Select **app**, choose the emulator and click **Run**. Look for **ANDND Debug**. Check that the local game loads, then close and reopen the app offline. Use disposable saves and files. The Linux publisher, desktop pairing and update installer are outside this workflow.

## First clone from a local bundle

If the private GitHub repository is unavailable, copy `ANDND-Windows.bundle` to your Windows computer through a trusted channel. It contains the reviewed Git history. Keep the bundle private. From the folder containing it, run

```powershell
git clone -b main .\ANDND-Windows.bundle C:\src\ANDND
cd C:\src\ANDND
git status
```

Open that folder in Android Studio. When the private repository is ready, replace the bundle remote using `git remote set-url origin <private HTTPS clone URL>` with the actual URL, then run `git fetch origin`. The source snapshot and the hosted repository share history. Keep your changes on a branch.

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
