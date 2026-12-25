#!/usr/bin/env bash
# Build from the project root or the Android source folder. No Gradle or network required.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
[[ $# -le 1 ]] || exit 2
case "${1:-}" in
  --fixture) export ANDND_AUDIT_53=1 ;;
  --dry-run|--prepare|"")
    [[ ${ANDND_AUDIT_53:-} != 1 ]] || exit 2
    node tools/architecture_audit/guidance/gate.cjs package ;;
  *) exit 2 ;;
esac

: "${JAVA_HOME:?Set JAVA_HOME to a local JDK 21}"
: "${ANDROID_HOME:?Set ANDROID_HOME to an SDK with platform 35 and Build Tools 35.0.0}"
export PATH="$JAVA_HOME/bin:$PATH"
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
version="$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' android/AndroidManifest.xml)"
[[ "$version" =~ ^[0-9]+(\.[0-9]+){1,3}$ ]] || exit 2
output="ANDND-$version.apk"
if [[ ${1:-} != --fixture && ( -e "$output" || -L "$output" ) ]]; then
  echo "Existing APK preserved. Review it before proceeding." >&2; exit 1
fi
test -f "$platform" && test -x "$tools/aapt2" || exit 1
work="$(mktemp -d /tmp/andnd-android.XXXXXXXX)"
trap 'rm -rf -- "$work"' EXIT
mkdir "$work"/{assets,classes,dex}
asset="$work/assets/ANDND-Play.html"
node - "$work" "${1:-}" <<'NODE'
const fs=require('node:fs'),assert=require('node:assert/strict');
const {html,worker,receipt}=require('./campaign/offline/release/candidate.cjs').assemble();
if(process.argv[3]==='--fixture'){
 const expected=require('./private/architecture-audit/5.4/inventory/candidate.json');
 assert.deepEqual(receipt.artifacts,expected.artifacts);
 fs.writeFileSync(process.argv[2]+'/assets/ANDND-DIAGNOSTIC','Unsigned offline test only');
}else{
 const reviewed=require('./'+require('./tools/architecture_audit/guidance/gate.cjs').requireGate('package').catalog);
 assert.deepEqual(receipt.artifacts,reviewed.artifacts);
 assert.equal(fs.readFileSync('ANDND-Play.html','utf8'),html);
}
for(const [name,body] of [['ANDND-Play.html',html],['house-worker.js',worker]])
 fs.writeFileSync(process.argv[2]+'/assets/'+name,body,{flag:'wx'});
NODE

"$tools/aapt2" compile --dir android/res -o "$work/resources.zip"
"$tools/aapt2" link -o "$work/game.apk" -I "$platform" \
  --manifest android/AndroidManifest.xml -A "$work/assets" "$work/resources.zip"
# Compile only the public address, port and certificate digest into the native client.
if [[ ${1:-} == --fixture ]]; then
  printf '%s\n' 'package io.joey.briarwick; final class ZeroTarget { static final String ADDRESS="192.0.2.1", PIN="disabled"; static final int PORT=0; }' > "$work/ZeroTarget.java"
else
  python3 -I -B campaign/zero-setup44.py --java "$work/ZeroTarget.java"
fi
javac --release 11 -encoding UTF-8 -classpath "$platform" \
  -d "$work/classes" "$work/ZeroTarget.java" android/src/io/joey/briarwick/*.java >&2
jar cf "$work/host.jar" -C "$work/classes" . >&2
"$tools/d8" --min-api 26 --lib "$platform" --output "$work/dex" "$work/host.jar" >&2
zip -q -j "$work/game.apk" "$work/dex/classes.dex"
"$tools/zipalign" -f 4 "$work/game.apk" "$work/aligned.apk"

"$tools/zipalign" -c 4 "$work/aligned.apk"
for name in ANDND-Play.html house-worker.js; do
  unzip -p "$work/aligned.apk" "assets/$name" | cmp - "$work/assets/$name"
done
if [[ ${1:-} == --fixture ]]; then
  python3 -I -B android/check-artifact.py --fixture "$work/aligned.apk"
  exit 0
fi
python3 -I -B android/check-artifact.py --release "$work/aligned.apk"
node tools/architecture_audit/guidance/gate.cjs package
keys=private/signing
# This local key must stay private and be reused for updates that preserve saved games.
key="$keys/briarwick.p12"
pass="$keys/briarwick.pass"
[[ -s "$key" && -s "$pass" ]] || { echo "Original signing identity unavailable" >&2; exit 1; }
"$tools/apksigner" sign --ks "$key" --ks-pass "file:$pass" --ks-key-alias briarwick \
  --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$work/signed.apk"
"$tools/zipalign" -c 4 "$work/signed.apk"
unzip -p "$work/signed.apk" assets/ANDND-Play.html | cmp - "$asset"
unzip -p "$work/signed.apk" assets/house-worker.js | cmp - "$work/assets/house-worker.js"
if [[ ${1:-} == --prepare ]]; then
  # Compare the new phone build with the staged, reviewed reader.
  reader="$(node -p "require('./tools/architecture_audit/guidance/gate.cjs').requireGate('package').to")"
  node tests/movement-ownership.cjs --apk "$work/signed.apk" --desktop "private/zerotier44/$reader"
fi
python3 -I -B - "$work/signed.apk" "$tools" <<'PYTHON'
import runpy, sys
from pathlib import Path
audit = runpy.run_path('tests/release-audit.py')
audit['signer'](audit['command'](Path(sys.argv[2]) / 'apksigner', 'verify', '--verbose', '--print-certs', sys.argv[1]))
PYTHON
mv -nT "$work/signed.apk" "$output"
[[ ! -e "$work/signed.apk" ]] || exit 1
printf 'Built %s\n' "$output"
if [[ ${1:-} == --dry-run ]]; then
  python3 -I -B android/publish.py --publish "$output" --dry-run
fi
