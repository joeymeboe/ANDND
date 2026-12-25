#!/usr/bin/env bash
# Isolated API 35 fixture. Start boot in a separate terminal, then build and install.
set -euo pipefail
cd "$(dirname "$0")/.."
source private/phone/env.sh
base="$PWD/private/death-house-playthrough/r1/1.3/android"
name=ANDND_TEST_HOUSE41
pkg=io.joey.andndtest.house41
export ANDROID_ADB_SERVER_PORT=5141 ANDROID_SERIAL=emulator-5614
export HOME="$base/home" TMPDIR="$base/tmp" TMP="$base/tmp" TEMP="$base/tmp"
export XDG_CACHE_HOME="$HOME/cache" XDG_CONFIG_HOME="$HOME/config" XDG_DATA_HOME="$HOME/data" XDG_RUNTIME_DIR="$HOME/run"
export ANDROID_SDK_HOME="$HOME" ANDROID_USER_HOME="$HOME/.android" ANDROID_EMULATOR_HOME="$HOME/.android" ANDROID_AVD_HOME="$base/avd"
export JAVA_TOOL_OPTIONS="-Duser.home=$HOME -Djava.io.tmpdir=$TMPDIR"
mkdir -p "$ANDROID_AVD_HOME" "$ANDROID_USER_HOME" "$TMPDIR" "$XDG_RUNTIME_DIR"
target(){ adb -P "$ANDROID_ADB_SERVER_PORT" -s "$ANDROID_SERIAL" "$@"; }
guard(){
  [[ "$(target emu avd name | tr -d '\r' | sed -n '1p')" == "$name" ]]
  [[ "$(target shell getprop ro.kernel.qemu)" == 1 ]]
  [[ "$(target shell getprop ro.build.version.sdk)" == 35 ]]
}
case "${1:-}" in
  boot)
    if [[ ! -e "$ANDROID_AVD_HOME/$name.ini" ]]; then
      echo no | avdmanager create avd -n "$name" -k 'system-images;android-35;google_apis;x86_64' -d pixel_8 -p "$ANDROID_AVD_HOME/$name.avd"
      python3 -B - "$ANDROID_AVD_HOME/$name.avd/config.ini" <<'PY'
import pathlib,sys
path=pathlib.Path(sys.argv[1])
settings={'disk.dataPartition.size':'4G','hw.ramSize':'2304','hw.cpu.ncore':4,
 'hw.lcd.width':780,'hw.lcd.height':1688,'hw.lcd.density':320,'hw.gpu.enabled':'yes',
 'hw.gpu.mode':'host','hw.keyboard':'yes','showDeviceFrame':'no','hw.camera.back':'none',
 'hw.camera.front':'none','fastboot.forceColdBoot':'yes'}
lines=[x for x in path.read_text().splitlines() if x.partition('=')[0].strip() not in settings]
path.write_text('\n'.join(lines+[f'{k}={v}' for k,v in settings.items()])+'\n')
PY
    fi
    export ANDROID_EMULATOR_USE_SYSTEM_LIBS=0 LP_NUM_THREADS=3 LIBGL_ALWAYS_SOFTWARE=1
    adb -P "$ANDROID_ADB_SERVER_PORT" --one-device "$ANDROID_SERIAL" start-server
    exec emulator -avd "$name" -no-window -no-audio -no-boot-anim -no-snapshot -no-metrics -port 5614 -accel on \
      -cores 4 -gpu host -timezone America/Denver -camera-front none -camera-back none \
      -wifi-user-mode-options restrict=on -network-user-mode-options restrict=on > "$base/boot.log" 2>&1 ;;
  restart-test)
    guard
    [[ "$(target shell settings get global airplane_mode_on)" == 1 ]]
    target reboot
    sleep 4
    bash tests/house41-android.sh offline ;;
  offline)
    timeout 90 adb -P "$ANDROID_ADB_SERVER_PORT" -s "$ANDROID_SERIAL" wait-for-device
    guard
    for n in {1..90}; do
      [[ "$(target shell getprop sys.boot_completed)" == 1 ]] && break
      sleep 1
    done
    target shell cmd connectivity airplane-mode enable
    target shell svc wifi disable
    target shell svc data disable
    # Dismiss the one-time Android full-screen tutorial before measuring Back.
    target shell settings put secure immersive_mode_confirmations confirmed
    target shell settings put system screen_off_timeout 86400000
    target shell input keyevent KEYCODE_WAKEUP
    target shell wm dismiss-keyguard
    [[ "$(target shell settings get global airplane_mode_on)" == 1 ]]
    target shell cmd connectivity airplane-mode ;;
  build)
    tools="$(dirname "$JAVA_HOME")/sdk/build-tools/35.0.0"
    platform="$(dirname "$JAVA_HOME")/sdk/platforms/android-35/android.jar"
    work="$(mktemp -d "$base/build.XXXXXX")"
    mkdir "$work"/{assets,classes,dex}
    if [[ ${HOUSE42_WORKER:-} == 1 ]]; then node campaign/offline/build-worker.cjs "$work/assets/house-worker.js"
    elif [[ -n ${HOUSE42_WORKER:-} ]]; then cp "$HOUSE42_WORKER" "$work/assets/house-worker.js"; fi
    node -e 'const fs=require("node:fs");fs.writeFileSync(process.argv[1],process.env.HOUSE41_HTML?fs.readFileSync(process.env.HOUSE41_HTML):require("./game/build.cjs").assemble())' "$work/assets/ANDND-Play.html"
    # Use an isolated copy of the activity with both network clients removed.
    # Keep the exact bundled origin, native Back, insets, local storage and rendering.
    python3 -B - "$work" "$pkg" "${HOUSE42_BEFORE:-}" <<'PY'
import sys, pathlib, re
work=pathlib.Path(sys.argv[1])
pkg=sys.argv[2]
manifest=pathlib.Path('android/AndroidManifest.xml').read_text()
if sys.argv[3]=='1':
    version=re.search(r'versionCode="(\d+)" android:versionName="0\.\1"',manifest)
    assert version and int(version[1])>99
    manifest=manifest.replace(version[0],'versionCode="99" android:versionName="0.99-test"')
manifest=re.sub(r'^\s*<uses-permission[^>]+/>','',manifest,flags=re.M)
manifest=re.sub(r'\s*<provider .*?</receiver>','',manifest,flags=re.S)
manifest=manifest.replace('io.joey.briarwick',pkg).replace('<application ','<application android:debuggable="true" android:testOnly="true" ')
assert 'uses-permission' not in manifest and 'provider' not in manifest and 'receiver' not in manifest
(work/'AndroidManifest.xml').write_text(manifest)
for name in 'AreaDisk AreaDocuments BellDisk DMFolder MainActivity PortraitPicker PortraitRaster PortraitStore SceneFocus ShakeRoll'.split():
    code=pathlib.Path('android/src/io/joey/briarwick',name+'.java').read_text()
    if name=='MainActivity':
        code=re.sub(r'\s*if \(request.isForMainFrame\(\) && request.hasGesture\(\).*?updates.settings\(\);\s*\}', '',code, count=1, flags=re.S)
        code=code.replace('if (!dmFolder.result(code, result, data) && !documents.result(code, result, data))\n            updates.result(code, result, data);','if (!dmFolder.result(code, result, data)) documents.result(code, result, data);')
        code='\n'.join(line for line in code.splitlines() if not re.search(r'ZeroLink|zeroLink|UpdatePanel|updates[. =;]',line))
        code=code.replace('game = new WebView(this);','WebView.setWebContentsDebuggingEnabled(true);\n        game = new WebView(this);')
        assert 'setBlockNetworkLoads(true)' in code and 'handleBack()' in code and 'setWebContentsDebuggingEnabled(true)' in code
    (work/(name+'.java')).write_text(code.replace('io.joey.briarwick',pkg))
PY
    "$tools/aapt2" compile --dir android/res -o "$work/resources.zip"
    "$tools/aapt2" link -o "$work/game.apk" -I "$platform" --manifest "$work/AndroidManifest.xml" -A "$work/assets" "$work/resources.zip"
    javac --release 11 -encoding UTF-8 -classpath "$platform" -d "$work/classes" "$work"/*.java
    jar cf "$work/host.jar" -C "$work/classes" .
    "$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/host.jar"
    zip -q -j "$work/game.apk" "$work/dex/classes.dex"
    "$tools/zipalign" -f 4 "$work/game.apk" "$work/aligned.apk"
    # Self-contained throwaway test key, never valid for the released app.
    if [[ ! -e "$base/fixture.p12" ]]; then
      keytool -genkeypair -keystore "$base/fixture.p12" -storetype PKCS12 -storepass android -alias test41 \
        -keyalg RSA -keysize 2048 -validity 90 -dname 'CN=House41 Disposable'
    fi
    "$tools/apksigner" sign --ks "$base/fixture.p12" --ks-pass pass:android --ks-key-alias test41 \
        --v4-signing-enabled false --out "$work/fixture.apk" "$work/aligned.apk"
    "$tools/apksigner" verify --print-certs "$work/fixture.apk" | grep 'certificate SHA-256 digest'
    unzip -p "$work/fixture.apk" assets/ANDND-Play.html | cmp - "$work/assets/ANDND-Play.html"
    cp "$work/fixture.apk" "$base/fixture.apk"
    sha256sum "$base/fixture.apk" "$work/assets/ANDND-Play.html" ;;
  install)
    guard
    [[ "$(target shell settings get global airplane_mode_on)" == 1 ]]
    tools="$(dirname "$JAVA_HOME")/sdk/build-tools/35.0.0"
    "$tools/aapt2" dump badging "$base/fixture.apk" | grep -F "package: name='$pkg' "
    "$tools/aapt2" dump badging "$base/fixture.apk" | grep 'application-debuggable'
    keytool -exportcert -keystore "$base/fixture.p12" -storepass android -alias test41 -file "$base/test.der"
    cert="$(sha256sum "$base/test.der" | cut -c1-64)"
    "$tools/apksigner" verify --print-certs "$base/fixture.apk" | grep -F "Signer #1 certificate SHA-256 digest: $cert"
    target install -r -t "$base/fixture.apk"
    file="$(target shell pm path "$pkg" | sed -n 's/^package://p')"
    [[ "$file" == /data/app/*/base.apk ]]
    target exec-out cat "$file" | cmp - "$base/fixture.apk"
    echo 'PASS installed fixture matches signed bytes' ;;
  stop)
    guard
    target emu kill
    adb -P "$ANDROID_ADB_SERVER_PORT" kill-server ;;
  *) echo 'Usage: bash tests/house41-android.sh boot|offline|build|install|stop' >&2; exit 2 ;;
esac
