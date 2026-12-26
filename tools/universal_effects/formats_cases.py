"""Link public inert observations to #74 recovery requirements. No save input."""
from hashlib import sha256
from pathlib import Path
import json
import sys

root = Path(__file__).resolve().parents[2] / 'evidence/production'
folder = root / 'universal-effects/r1/1.3'
audit = root / 'architecture-audit'
links = {}
examples = []


def read(path):
    if path.resolve(strict=True) != path or not path.is_file() or path.stat().st_nlink != 1:
        raise ValueError('Unexpected evidence path')
    return path.read_bytes()


def public(name):
    body = read(audit / name / 'receipt.md')
    links[name] = sha256(body).hexdigest()
    return body.decode().splitlines()


doc = json.loads(read(folder / 'formats.json'))
pins = json.loads(read(folder / 'pins.json'))
formats = {row['id'] for row in doc['formats']}
holds = {row['id'] for row in doc['ambiguities']}
if sha256(read(folder / 'formats.json')).hexdigest() != pins['outputs']['formats.json']:
    raise ValueError('Changed inventory')


def example(name, source, phrases, nodes, result, links_to=''):
    evidence = public(source)
    lines = []
    for phrase in phrases:
        hits = [i for i, line in enumerate(evidence, 1) if phrase in line]
        if len(hits) != 1:
            raise ValueError('Review observation ' + name)
        lines += hits
    if not set(nodes.split()) <= formats or not set(links_to.split()) <= holds:
        raise ValueError('Unbound observation ' + name)
    examples.append(dict(id=name, source=source, lines=sorted(set(lines)), formats=nodes.split(),
                         observed=result, relatedHolds=links_to.split()))


p = doc['generations']
example('content-prefix', '5.3/inventory',
        [f"{p['prefixBytes']:,} bytes", f"{p['bytes']:,} bytes", f"{p['chunks']} chunks", 'byte 524,288'],
        'pack-base pack-full pack-progress preservation outbox',
        dict(prefix=p['prefixBytes'], total=p['bytes'], resumeOffset=524288, chunks=p['chunks'],
             preserved=['primary', 'mirror', 'previous', 'pre-upgrade', 'queue']))
example('receipt-prefix', '5.3/inventory',
        ['two original operations', 'five newer operations', 'revision six with an empty queue',
         'matching retry returned the same receipt', 'corrupt acknowledgment was rejected'],
        'row outbox backed',
        dict(first=2, later=5, terminalGameRevision=6, remaining=0, exactRetry=True, corruptAckRejected=True),
        'unsettled-intent')
example('no-world', '5.3/inventory', ['newer save held with a visible data-needed reason'],
        'journey pack-base pack-full', dict(expandedResume='held'), 'world-without-pack')
example('crossing-marker', '5.3/inventory', ['refused a caller-supplied marker'],
        'history journey', dict(callerMarker='refused'), 'ambiguous-history')
example('queue-interruption', '5.3', ['472-operation queue'],
        'outbox row', dict(recoveredOperations=472))
example('ability-reload', '5.3', ['revision 482', 'saved balance stayed at one'],
        'member history journey clocks', dict(revision=482, psiLeft=1))
example('confirm-vs-cancel', '5.4', ['Cancelling retained both slots', '12 to 15 and consumed one slot'],
        'pending ledger member clocks', dict(cancelSlotsLeft=2, confirmedSlotsSpent=1,
                                               armourBefore=12, armourAfter=15, restartMatched=True))
example('mirror', '5.4/inventory', ['damaged primary recovered from the mirror', 'Divergent valid heads'],
        'envelope preservation', dict(oneSurvivor='recovered', divergent='refused'), 'two-heads')
example('linked-original', '5.4/inventory', ['required explicit confirmation', 'rejected stale links'],
        'original-link checkpoint', dict(original='explicit-only', stale='refused', detached='held'),
        'link-stale link-suffix')
example('detached-mine', '5.4/inventory', ['two preserved Mine fixture shapes omit original sheets'],
        'mine-1', dict(anonymousOriginals=2, sheetsAbsent=True, playableRecovery='held'),
        'mine-no-sheet-a mine-no-sheet-b mine-sheet-only')
example('backup-lookup', '5.4/inventory', ['lost run ID without a marker'],
        'archive-page archive-marker', dict(peerOnly='unavailable'), 'run-lost marker-only')
for name, key in [('5.3', 'trip'), ('5.4', 'audit'), ('5.4/inventory', 'cases')]:
    if links[name] != pins['sources'][key]['sha256']:
        raise ValueError('Changed reference ' + key)
out = dict(task='1.3', version=1, staticOnly=True, approved=False,
           authority='Historical observations only. Independent fixtures, not a new execution or a shared history.',
           tool=sha256(read(Path(__file__).resolve())).hexdigest(), snapshot=doc['snapshot'],
           inventory=pins['outputs']['formats.json'], sources=links, examples=examples)
target = folder / 'witnesses.json'
data = (json.dumps(out, sort_keys=True, indent=2) + '\n').encode()
if sys.argv[1:] == ['--record']:
    with target.open('xb') as f:
        f.write(data)
elif sys.argv[1:] not in ([], ['--check']):
    raise ValueError('Use --check')
if read(target) != data:
    raise ValueError('Changed evidence, review affected links')
print(f'1.3 matched {len(examples)} inert observations from {len(links)} public receipts.')
