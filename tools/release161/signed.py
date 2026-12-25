"""Offline inspection only. Never sign, select, publish or record a decision."""
import hashlib
import json
import os
from pathlib import Path
import runpy

os.umask(0o077)
audit = runpy.run_path('tests/release-audit.py')
require = audit['require']
review = Path('private/release161/review')
build = (review / 'build.json').read_bytes()
plan = json.loads(build)
pin = hashlib.sha256(build).hexdigest()
trusted = json.loads(Path('tools/architecture_audit/guidance/trust.json').read_text())
require(plan['approved'] is True and pin == trusted['enrolled'], 'Missing build review')
tools = Path(os.environ['ANDROID_HOME']) / 'build-tools/35.0.0'
current = Path('ANDND-0.161.apk')
prior = Path('ANDND-0.160.apk')
require(audit['sha'](prior.read_bytes()) == plan['predecessor'], 'Changed predecessor')
apk = audit['sha'](current.read_bytes())
audit['version_check']((161, '0.161'), audit['inspect'](prior, tools), audit['inspect'](current, tools))
audit['FILES'].add('assets/house-worker.js')
old, new = map(audit['payload'], [prior, current])
installed = Path('ANDND-0.159.apk')
require(audit['sha'](installed.read_bytes()) == '67f5e12af4119b915bd3bb74a16cfd79b38549b20dc5d76f2cb133ef2b2a757f', 'Changed 159 APK')
require(audit['inspect'](installed, tools) == (159, '0.159'), 'Different 159 identity')
skipped = audit['payload'](installed)
for member in audit['RES'] | {audit['DEX']}:
    require(skipped[member] == old[member] == new[member], 'Changed native member ' + member)
for member, key in [('assets/house-worker.js', 'worker'), (audit['HTML'], 'html')]:
    require(audit['sha'](new[member]) == plan[key], 'Changed asset ' + key)
require(apk == audit['sha'](current.read_bytes()), 'Changed package')
desktop = json.loads((review.parent / 'desktop/candidate.json').read_text())['artifacts']['desktop']
draft = dict(scope='enrolled-161', author='release157', approved=False, reason=None, reviewer=None,
             build=pin, html=plan['html'], worker=plan['worker'], desktop=desktop,
             previous=plan['predecessor'], apk=apk, dex=audit['sha'](new[audit['DEX']]))
out = review / 'signed.draft.json'
out.write_text(json.dumps(draft, indent=2) + '\n')
print(out, apk)
