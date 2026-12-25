"""Compare the approved overnight checklists and staged desktop. No deployment."""
import argparse
import json
import re
from pathlib import Path
from hashlib import sha256

ROOT = Path(__file__).resolve().parents[1]
EVIDENCE = ROOT / 'evidence/production/spells/overnight'


def proof(units):
    """Verify evidence-only reviews without opting out of patch checks."""
    for unit in units:
        if not re.fullmatch(r'[a-z0-9-]+(?:/[a-z0-9-]+)?', unit):
            raise ValueError('Expected an overnight unit')
        work = EVIDENCE / unit
        if not work.resolve().is_relative_to(EVIDENCE.resolve()) or (work / 'integration.patch').exists():
            raise ValueError('Expected an evidence-only unit')
        meta = json.loads((work / 'hashes.json').read_text())
        if meta['patch'] is not None or not meta['inputs'] or not meta['checks']:
            raise ValueError('Missing evidence-only pins')
        for base, pins in ((ROOT, meta['inputs']), (work, meta['checks'])):
            for name, digest in pins.items():
                path = Path(name)
                if path.is_absolute() or '..' in path.parts or not path.parts:
                    raise ValueError('Expected relative path')
                if base == ROOT and path.parts[0] not in {'campaign', 'game', 'tests', 'tools'}:
                    raise ValueError('Expected public inputs')
                boundary = base / path.parts[0] if base == ROOT else base
                file = base / path
                if not file.resolve().is_relative_to(boundary.resolve()) or sha256(file.read_bytes()).hexdigest() != digest:
                    raise ValueError('Changed proof input ' + name)
        print(unit, len(meta['inputs']), 'public inputs and', len(meta['checks']), 'checks verified')


def inputs(phase, units):
    """Check exact public file pins in handoff order. Never apply a patch."""
    changes = {}
    for unit in units:
        if not re.fullmatch(r'[a-z0-9-]+(?:/[a-z0-9-]+)?', unit):
            raise ValueError('Expected an overnight unit')
        work = EVIDENCE / unit
        if not work.resolve().is_relative_to(EVIDENCE.resolve()):
            raise ValueError('Unexpected evidence location')
        patch = (work / 'integration.patch').read_bytes()
        digest = sha256(patch).hexdigest()
        path = work / 'paths.json'
        if path.exists():
            pins = json.loads(path.read_text())
            if digest not in (work / 'receipt.md').read_text():
                raise ValueError('Review patch digest for ' + unit)
        else:
            meta = json.loads((work / 'hashes.json').read_text())
            if digest != meta['patch']:
                raise ValueError('Changed patch for ' + unit)
            if 'files' in meta or 'changes' in meta:
                pins = meta['files'] if 'files' in meta else meta['changes']
            else:
                pins = {meta['name']: {'before': meta['before'], 'after': meta['after']}}
        names = re.findall(r'^\+\+\+ b/([^\t\n]+)', patch.decode(), re.M)
        if not names or sorted(names) != sorted(pins):
            raise ValueError('Changed file list for ' + unit)
        # A reviewed caption change can include its exact regression expectation.
        # Verify both preimages here. stage() still checks only shipped inputs.
        if not any(name.startswith(('campaign/', 'game/')) for name in names):
            raise ValueError('Expected a runtime change')
        for name in names:
            if not re.fullmatch(r'(?:(?:game|campaign)/[\w./-]+|tests/overnight-[a-z0-9-]+\.cjs)', name) or '..' in Path(name).parts:
                raise ValueError('Expected public runtime or overnight regression paths')
            first, last = pins[name]['before'], pins[name]['after']
            if name in changes:
                start, prior = changes[name]
                if prior != first:
                    raise ValueError('Review overlap for ' + name)
                first = start
            changes[name] = (first, last)
    mismatched = []
    for name, pair in changes.items():
        file = ROOT / name
        if not file.resolve().is_relative_to(ROOT / name.split('/')[0]):
            raise ValueError('Unexpected runtime location')
        actual = sha256(file.read_bytes()).hexdigest() if file.is_file() else None
        if actual != pair[phase == 'after']:
            mismatched.append(name)
    if mismatched:
        raise ValueError(f'Review {phase} changes in {mismatched}')
    print(len(changes), 'matched public inputs', phase, ', '.join(units))


def catalog(version, units, write):
    """Freeze a whole reviewed creator bundle, never approve arbitrary input drift."""
    directory = ROOT / 'campaign/character-build/classes'
    if version < 20:
        raise ValueError('Legacy catalogs are immutable')
    def pins(n):
        rows = (directory / f'reader{n}.sha256').read_text().splitlines()
        return {name: digest for digest, name in (line.split() for line in rows)}
    original = {**pins(19), **pins(18)}
    previous = original if version == 20 else pins(version-1)
    if len(original) != 14 or previous.keys() != original.keys():
        raise ValueError('Unexpected creator input set')
    changed = set()
    for unit in units:
        if not re.fullmatch('[a-z0-9-]+', unit):
            raise ValueError('Expected overnight unit')
        patch = (EVIDENCE / unit / 'integration.patch').read_text()
        changed.update(re.findall(r'^\+\+\+ b/([\w./-]+)', patch, re.M))
    current = {name: sha256((ROOT / name).read_bytes()).hexdigest() for name in original}
    moved = {name for name, value in current.items() if previous[name] != value}
    if not moved or moved != changed.intersection(original):
        raise ValueError(f'Check catalog changes {sorted(moved)} against {sorted(changed.intersection(original))}')
    path = directory / f'reader{version}.sha256'
    data = ''.join(f'{value}  {name}\n' for name, value in current.items())
    if path.exists():
        if path.read_text() != data:
            raise ValueError('Never replace an existing reader catalog')
    elif write:
        with path.open('x') as handle:
            handle.write(data)
    print(path.name, '14 inputs, changed', ', '.join(sorted(moved)))
    print('Review manifest', sha256(data.encode()).hexdigest())


def dependencies(write=False):
    """Keep partial evidence while deferring integration until the prerequisites pass."""
    for plan, count in [('spells', 73), ('mystic', 43)]:
        path = ROOT / f'design/production/{plan}.md'
        original = path.read_text()
        lines = original.splitlines(keepends=True)
        entries = {}
        for i, line in enumerate(lines):
            if not line.startswith('| ') or not re.search(r'\| W\d+ \|', line):
                continue
            fields = line.split(' | ')
            key = fields[0][2:]
            if len(fields) != 9 or key in entries:
                raise ValueError(f'Check {plan} {key}')
            entries[key] = (i, fields)
        if len(entries) != count:
            raise ValueError(f'Check {plan} row count')
        for key, (i, fields) in entries.items():
            if fields[7] in ('planned', 'blocked'):
                continue
            waits = [k for k in fields[4].split() if k != '—' and entries[k][1][7] != 'complete']
            if waits:
                if fields[7] not in ('ready', 'in_progress'):
                    raise ValueError(f'Review {plan} {key} after {waits}')
                print(plan, key, 'integration awaits', ', '.join(waits))
                fields[7] = 'planned'
                lines[i] = ' | '.join(fields)
        updated = ''.join(lines)
        if original != updated:
            if not write:
                raise ValueError(f'Reconcile {plan} dependencies before signing off')
            if path.read_text() != original:
                raise ValueError('Concurrent update')
            path.write_text(updated)


def progress(write=False):
    todo = ROOT / 'TODO.md'
    original = text = todo.read_text()
    for plan, count, label in [('spells',73,''), ('mystic',43,' signed off')]:
        records = {}
        for line in (ROOT / f'design/production/{plan}.md').read_text().splitlines():
            if not line.startswith('| ') or not re.search(r'\| W\d+ \|', line):
                continue
            parts = line.split(' | ')
            key = parts[0][2:]
            if key in records or len(parts) != 9:
                raise ValueError(f'Check {plan} {key}')
            records[key] = parts[7]
        if len(records) != count:
            raise ValueError(f'Check {plan} row count')
        done = sum(value == 'complete' for value in records.values())
        ratio = f'**{done/count:.1%}**{label} · {done}/{count}'
        suffix = ' · Dedicated Brain Tree · [' + plan.capitalize() + '](design/production/' + plan + '.md#'
        text, matches = re.subn(r'(?m)^  \*\*[\d.]+%\*\*(?: signed off)? · \d+/\d+(?=' + re.escape(suffix) + ')',
                                '  ' + ratio, text)
        if matches != 1:
            raise ValueError(f'Missing or duplicate TODO line for {plan}')
        print(plan, ratio)
    if original != text:
        if not write:
            raise ValueError('Checklist totals differ, use progress --write to reconcile')
        if todo.read_text() != original:
            raise ValueError('Concurrent update')
        todo.write_text(text)


def stage(release, units):
    if not re.fullmatch(r'release[0-9]+[a-z]*', release):
        raise ValueError('Expected release name')
    work = ROOT / 'private/zerotier44' / release
    files = set()
    for unit in units:
        if not re.fullmatch('[a-z0-9-]+', unit):
            raise ValueError('Expected overnight unit')
        diff = (EVIDENCE / unit / 'integration.patch').read_text()
        paths = set(re.findall(r'^\+\+\+ b/((?:campaign|game)/[\w./-]+)', diff, re.M))
        if not paths or any('..' in Path(p).parts for p in paths):
            raise ValueError(f'Check affected files for {unit}')
        files.update(paths)
    missing = []
    checked = 0
    for name in sorted(files):
        # Inventory and isolated world-transfer fixtures never go into the House client.
        if name in ('campaign/magic-spells-readers.cjs','campaign/spell-world/transition.cjs',
                    'campaign/mystic/index.cjs','campaign/mystic/n117-placement.cjs',
                    'campaign/mystic/n117-observation.cjs','campaign/mystic/n149-perception.cjs',
                    'campaign/mystic/n101-bridge.cjs','campaign/mystic/n147-footprint.cjs',
                    'campaign/mystic/n206-knock.cjs'):
            print('offline', name)
            continue
        actual = work / name
        source = (ROOT / name).read_bytes()
        if name in ('campaign/session-desktop40.cjs','campaign/session-zero44.cjs','campaign/dm-house-sources43.cjs'):
            source = source.replace(b"path.resolve(__dirname,'../private",b"path.resolve(__dirname,'../../..")
        if not actual.is_file() or source != actual.read_bytes():
            missing.append(name)
        else:
            print(sha256(source).hexdigest(), name)
            checked += 1
    if missing or not checked:
        raise ValueError('Unmatched release inputs ' + repr(missing))
    print(release, checked, 'staged inputs matched')


def ready(release, pid):
    """Wait briefly for the approved host to bind. Never restart or publish."""
    import subprocess
    import time

    if not re.fullmatch(r'release[0-9]+[a-z]*', release) or pid <= 1:
        raise ValueError('Expected staged release and original service PID')
    service = 'andnd-zerotier.service'

    def read(*command):
        return subprocess.check_output(command, text=True, timeout=4)

    deadline = time.monotonic() + 15
    while True:
        status = read('systemctl', '--user', 'show', service, '-p', 'MainPID',
                      '-p', 'SubState', '-p', 'NRestarts', '-p', 'ExecStart')
        fields = dict(row.split('=', 1) for row in status.splitlines() if '=' in row)
        if (fields.get('MainPID') != str(pid) or fields.get('NRestarts') != '0' or
                fields.get('SubState') != 'running' or
                f'private/zerotier44/{release}/campaign/session-zero44.cjs' not in fields.get('ExecStart', '')):
            raise ValueError('Review desktop identity before continuing')
        sockets = read('ss', '-Hltn', 'sport = :38744').splitlines()
        if len(sockets) == 1:
            log = read('journalctl', '--user', '-u', service, '-n', '9',
                       '--no-pager', '-o', 'cat', '_PID=' + str(pid))
            if 'ANDND ready on ZeroTier' in log:
                print(release, 'ready with original PID and one listener')
                return
        if len(sockets) > 1 or time.monotonic() >= deadline:
            raise ValueError('Check the listener before publishing')
        time.sleep(0.5)


def cutoff(previous, current):
    """Compare independent inventory snapshots to the growth reader's release bands."""
    def snapshot(number):
        result = json.loads((EVIDENCE / f'access{number}' / 'results.json').read_text())
        summary = result['summary']
        ids = {r['id'] for r in result['registry'] if r['listed']}
        if summary['appVersion'] != number or summary['inventory'] != len(ids) or summary['holds']:
            raise ValueError(f'Check access snapshot {number}')
        return ids, result['byReader']

    old, prior = snapshot(previous)
    new, readers = snapshot(current)
    if current <= previous or not old <= new:
        raise ValueError('Review release order and removed routes')
    added = new - old
    # Several releases can share a spell list. A cutoff begins at the first
    # release on that list, even when the last evidence is a later snapshot.
    bands = sorted((int(k[4:]), k) for k in readers if re.fullmatch(r'from\d+', k))
    if added:
        candidates = [k for n, k in bands if n <= previous]
        if not candidates or set(readers[candidates[-1]]['withheld']) != added or readers[candidates[-1]]['leaks']:
            raise ValueError('Previous reader holds disagree with the route changes')
    for name, info in prior.items():
        if name == 'current':
            continue
        if set(readers[name]['withheld']) != set(info['withheld']) | added or readers[name]['leaks']:
            raise ValueError(f'Check prior reader {name}')
    if readers['current']['withheld'] or readers['current'].get('classHolds'):
        raise ValueError('Unexpected current reader restriction')
    # Some new class paths share a spell with an older class. They must
    # remain closed on earlier readers without hiding the other class.
    for flag, start, key in [('ceremony-paladin', 95, 'ceremony/paladin/2')]:
        if not any(flag in info.get('classHolds', []) for info in readers.values()):
            if any(flag in info.get('classHolds', []) for info in prior.values()):
                raise ValueError('Class cutoff disappeared for ' + flag)
            continue
        if current < start or 'from'+str(start-1) not in readers:
            raise ValueError('Missing class boundary for ' + flag)
        for band, info in readers.items():
            expected = band != 'current' and (not band.startswith('from') or int(band[4:]) < start)
            if (flag in info.get('classHolds', [])) != expected or (key in info['disabledGrowth']) != expected or info['leaks']:
                raise ValueError(f'Check class gate {flag} on {band}')
    print(f'{len(old)} to {len(new)} routes. Prior bands preserved. Added', *sorted(added))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    tasks = parser.add_subparsers(dest='action',required=True)
    host = tasks.add_parser('ready')
    host.add_argument('release')
    host.add_argument('pid', type=int)
    check = tasks.add_parser('cutoff')
    check.add_argument('previous', type=int)
    check.add_argument('current', type=int)
    tasks.add_parser('progress').add_argument('--write', action='store_true')
    tasks.add_parser('dependencies').add_argument('--write', action='store_true')
    tasks.add_parser('proof').add_argument('units', nargs='+')
    handoff = tasks.add_parser('inputs')
    handoff.add_argument('phase', choices=['before','after'])
    handoff.add_argument('units', nargs='+')
    snapshot = tasks.add_parser('catalog')
    snapshot.add_argument('version', type=int)
    snapshot.add_argument('units', nargs='+')
    snapshot.add_argument('--write', action='store_true')
    check = tasks.add_parser('stage')
    check.add_argument('release')
    check.add_argument('units', nargs='+')
    args = parser.parse_args()
    if args.action == 'ready':
        ready(args.release, args.pid)
    elif args.action == 'cutoff':
        cutoff(args.previous, args.current)
    elif args.action == 'progress':
        progress(args.write)
    elif args.action == 'dependencies':
        dependencies(args.write)
    elif args.action == 'proof':
        proof(args.units)
    elif args.action == 'inputs':
        inputs(args.phase, args.units)
    elif args.action == 'catalog':
        catalog(args.version, args.units, args.write)
    else:
        stage(args.release, args.units)
