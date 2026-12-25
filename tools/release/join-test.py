"""Join the offline proof, Python packager and independent JS decision check.

Run against a disposable proof fixture emitted by proofs/test.cjs. Never
write a release, stage a reader, enroll a decision or contact a device.
"""
import importlib.util
import json
import subprocess
import sys
from contextlib import chdir
from pathlib import Path
from unittest.mock import patch


TOOLS = Path(__file__).resolve().parent
PROOF = TOOLS.parents[1] / 'private/release-v2/proof'
spec = importlib.util.spec_from_file_location('release_runner', TOOLS / 'runner.py')
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)

VERIFY = r"""
const assert = require('node:assert/strict'), fs = require('node:fs');
const policy = require(process.argv[1]);
const read = file => fs.readFileSync(file);
const {automaticBuild} = policy.context({read});
const {plan, delta, journey} = JSON.parse(read(0));
const draft = {html:delta.artifacts['ANDND-Play.html'], worker:delta.artifacts['house-worker.js']};
const verify = packet => automaticBuild({draft, plan, delta, journey:packet});
verify(journey);
assert.throws(() => verify({...journey, summary:'substituted'}));
const proofs = {...journey.proofs};
const image = Object.keys(proofs).find(file => file.endsWith('-cold.png'));
assert(image);
delete proofs[image];
assert.throws(() => verify({...journey, proofs}));
console.log('Collector → runner → independent review passed. Changed summary and omitted screenshot rejected.');
"""


def check(directory):
    root = Path(directory).resolve(strict=True)
    if root.parent != PROOF or not root.name.startswith('joint-'):
        raise ValueError('Expected isolated proof fixture')
    with chdir(root):
        fixture = r.read(Path('fixture.json'))
        assert fixture['syntheticPrior']
        folder = Path('private/release165')
        plan, delta = [r.read(folder / name) for name in ('plan.json', 'delta.json')]
        assert (folder / 'auto/report.json').is_file()
        state = {}
        original = r.run

        def run(*cmd, audit=False):
            assert cmd == ('node', 'tools/release/collect.cjs', '165') and audit
            return original('node', str(TOOLS / 'collect.cjs'), '165', audit=True)

        # The integration record is the sole write, confined to the fixture.
        def save(file, obj):
            if file == r.STATE:
                assert obj is state
                return
            assert file == folder / 'integration.json'
            r_save(file, obj)

        r_save = r.save
        with patch.object(r, 'save', save), patch.object(r, 'run', run):
            r.collect(folder, 165, delta['artifacts'], fixture['result']['movement'], state)
        assert state['collection']['routine'] is True
        assert state['collection']['pin'] == r.pin(folder / 'integration.json')
        note = r.review_note(folder, delta)
        assert all(key in note for key in ('320', '390', 'Game evidence'))
        packet = dict(plan=plan, delta=delta, journey=r.read(folder / 'integration.json'))
        policy = TOOLS.parent / 'architecture_audit/guidance/release.cjs'
        subprocess.run(['node', '-e', VERIFY, str(policy)], check=True,
                       input=json.dumps(packet), text=True)


if __name__ == '__main__':
    check(sys.argv[1])
