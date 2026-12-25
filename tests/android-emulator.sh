#!/usr/bin/env bash
# Use two increasing builds signed by the same TEST certificate.
# JAVA_HOME, ANDROID_HOME and ANDND_TEST_CERT_SHA256 (hex) must be set.
#   bash tests/android-emulator.sh --check OLD.apk NEW.apk
#   bash tests/android-emulator.sh --disposable emulator-5554 OLD.apk NEW.apk
# The second command requires a fresh, unlocked API 35 AVD named ANDND_TEST_*
# in airplane mode, with an English UI. Discard that AVD after this test.
set -euo pipefail
fail() { echo "FAIL $*" >&2; exit 1; }
case "${1-}" in
  --check) [[ $# == 3 ]] || fail 'Provide two APK paths.'; serial=''; shift ;;
  --disposable)
    [[ $# == 4 && $2 =~ ^emulator-[0-9]{4,5}$ ]] || fail 'Specify a disposable emulator serial and two APKs.'
    serial=$2; shift 2 ;;
  *) fail 'Use --check OLD.apk NEW.apk or --disposable emulator-N OLD.apk NEW.apk.' ;;
esac
export PATH="${JAVA_HOME:?}/bin:$PATH"
tools="${ANDROID_HOME:?}/build-tools/35.0.0"
pkg=io.joey.briarwick
cert=${ANDND_TEST_CERT_SHA256:?}
[[ $cert =~ ^[a-fA-F0-9]{64}$ ]] || fail 'Invalid test certificate fingerprint.'
# Pin the public release fingerprint solely to exclude it from test runs.
[[ ${cert,,} != df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26 ]] ||
  fail 'Use a dedicated test signer.'
version() {
  local apk=$1 fingerprint info
  [[ -f $apk ]] || fail 'APK not found.'
  fingerprint=$("$tools/apksigner" verify --print-certs "$apk" |
      sed -n 's/^Signer #[0-9]* certificate SHA-256 digest: //p')
  [[ $fingerprint == "${cert,,}" ]] || fail 'Unexpected signer.'
  info=$("$tools/aapt2" dump badging "$apk")
  [[ $info == "package: name='$pkg' "* && $info == *"launchable-activity: name='$pkg.MainActivity'"* ]] ||
    fail 'Unexpected game package.'
  [[ $info != *"name='android.permission.INTERNET'"* ]] || fail 'Expected offline package.'
  sed -n "s/^package: .*versionCode='\\([0-9]*\\)'.*/\\1/p" <<<"$info"
}
old=$(version "$1"); new=$(version "$2")
[[ $old =~ ^[0-9]+$ && $new =~ ^[0-9]+$ && $new -gt $old ]] || fail 'Expected a version increase.'
echo "PASS offline package checks ($old to $new)"
[[ -n $serial ]] || exit 0

# No default device, enumeration, uninstall or app-data reset. Reject any provisioned app.
adb_target() { "$ANDROID_HOME/platform-tools/adb" -s "$serial" "$@"; }
remote() { adb_target shell "$@" | tr -d '\r'; }
[[ $(remote getprop ro.kernel.qemu) == 1 ]] || fail 'Requires QEMU.'
[[ $(adb_target emu avd name | tr -d '\r' | sed -n '1p') == ANDND_TEST_* ]] || fail 'Wrong AVD.'
[[ $(remote getprop ro.build.version.sdk) == 35 ]] || fail 'Requires API 35.'
[[ $(remote settings get global airplane_mode_on) == 1 ]] || fail 'Enable airplane mode first.'
installed=$(remote pm list packages -u "$pkg")
[[ -z $installed ]] || fail 'Use a fresh test AVD without ANDND.'

# Read only visible labels from the test app. Avoid hard-coded display coordinates.
control() {
  local xy
  for ((i=0;i<12;i++)); do
    if xy=$(adb_target exec-out uiautomator dump /dev/tty | python3 -c '
import sys, re, xml.etree.ElementTree as ET
xml=sys.stdin.read().partition("</hierarchy>")
if not xml[1]: sys.exit(1)
tree=ET.fromstring(xml[0]+xml[1])
if any(n.get("text")=="Viewing full screen" for n in tree.iter("node")):
    for n in tree.iter("node"):
        if n.get("package")=="android" and n.get("text")=="Got it" and n.get("resource-id")=="android:id/ok":
            x,y,a,b=map(int,re.findall(r"-?\d+",n.get("bounds","")))
            print("intro",(x+a)//2,(y+b)//2)
            sys.exit()
for n in tree.iter("node"):
    if n.get("package")!=sys.argv[1]: continue
    if sys.argv[2].casefold() not in (n.get(k,"").casefold() for k in ("text","content-desc")): continue
    x,y,a,b=map(int,re.findall(r"-?\d+",n.get("bounds","")))
    print((x+a)//2,(y+b)//2)
    break
else: sys.exit(1)
' "$pkg" "$1"); then
      if [[ $xy == intro\ * ]]; then
        xy=${xy#* }
        remote input tap "${xy% *}" "${xy#* }"
        continue
      fi
      if [[ ${2-} == tap ]]; then remote input tap "${xy% *}" "${xy#* }"; fi
      return
    fi
    sleep 1
  done
  fail "Missing control $1"
}
launch() { remote am start -W -n "$pkg/.MainActivity" >/dev/null; control 'Bell Lane'; }
check_version() {
  local version
  version=$(remote dumpsys package "$pkg" | sed -n 's/^ *versionCode=\([0-9]*\).*/\1/p')
  [[ $version == "$1" ]] || fail 'Installed version mismatch.'
}
adb_target install "$1"
check_version "$old"
launch
control Stick tap
control Tap
remote wm user-rotation lock 1
control Tap
remote input keyevent BACK
control Resume tap
control Tap
remote wm user-rotation lock 0
remote am force-stop "$pkg"
launch
control Tap
echo 'PASS offline launch, rotation, Back and preference after force-stop'

# Exercise Android PackageManager cancellation, then a signed in-place update.
# The in-app document picker, confirmation dialog and file cleanup are separate tests.
size=$(wc -c < "$2")
session=$(remote pm install-create -r -S "$size" | sed -n 's/^Success:.*\[\([0-9]*\)\].*/\1/p')
[[ $session =~ ^[0-9]+$ ]] || fail 'Cannot create install session.'
adb_target shell -T pm install-write -S "$size" "$session" base.apk - < "$2" | grep 'Success'
remote pm install-abandon "$session" | grep 'Success'
check_version "$old"
control Tap
adb_target install -r "$2"
check_version "$new"
launch
control Tap
echo 'PASS cancelled installation, signed upgrade and preference continuity'
