"""Coordinator for the enrolled Android channel. Run from the project root."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import zipfile

PIPE = Path('private/release-pipeline/runner')
STATE = PIPE / 'current.json'
MANIFEST = Path('android/AndroidManifest.xml')
CHANNEL = Path('private/zerotier44')
FEED = CHANNEL / 'updates'
UNIT = 'andnd-zerotier.service'
TRUST = Path('tools/architecture_audit/guidance/trust.json')


class Stop(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Stop(reason)


def read(path):
    return json.loads(path.read_bytes())


def pin(path):
    require(path.is_file() and path.resolve() == path.absolute(), 'Missing or aliased release input')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path, data):
    raw = data if isinstance(data, bytes) else (json.dumps(data, indent=2) + '\n').encode()
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        tmp = Path(out.name)
        out.write(raw)
        if path == MANIFEST:
            os.fchmod(out.fileno(), path.stat().st_mode & 0o777)
        out.flush()
        os.fsync(out.fileno())
    tmp.replace(path)
    fd = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def run(*cmd, audit=False):
    env = os.environ.copy()
    if audit:
        env['ANDND_AUDIT_53'] = '1'
    result = subprocess.run(cmd, env=env, capture_output=True, stdin=subprocess.DEVNULL)
    # Commands can process confidential material. Never echo their output on failure.
    label = next((arg for arg in cmd if arg.endswith(('.py', '.cjs', '.sh'))), cmd[0])
    if label == 'tools/release/review.cjs':
        label += ' ' + cmd[3]
    if label == 'android/release.sh':
        label += ' ' + (cmd[2] if len(cmd) > 2 else 'publish')
    if result.returncode and label == 'tools/release/collect.cjs':
        # Forward only a known assertion location, never a browser log.
        site = re.search(rb'check ((?:collect|check|replay|outbox)\.cjs:\d+)\.\s*$', result.stderr)
        where = ' at ' + site[1].decode('ascii') if site else ''
        raise Stop(f'Offline checks failed{where}. Inspect private/release{int(cmd[2])}/auto/ before resuming.')
    require(not result.returncode, f'{label} failed (exit {result.returncode}). Inspect the release checkpoint.')
    return result.stdout.decode().strip()


def usage(action, n, quiet=False):
    try:
        result = run('python3', '-B', 'tools/release/usage.py', action, str(n))
        if action in ('report', 'brief'):
            print(result)
        return True
    except (Stop, OSError):
        if not quiet:
            print(f'Usage {action} unavailable for {n}', file=sys.stderr)
        return False


def selected():
    return run('node', '-p', "require('./campaign/mapmaking/v2/release/manage.cjs').liveName()")


def fingerprint():
    return run('node', '-p', "require('./tools/architecture_audit/guidance/gate.cjs').current()")


def receipt(show=True):
    meta = read(FEED / 'latest.json')
    n, sha = meta['code'], meta['sha256']
    require(type(n) is int and meta['version'] == f'0.{n}' and re.fullmatch('[0-9a-f]{64}', sha),
            'Invalid feed identity')
    require(pin(FEED / (sha + '.apk')) == sha, 'Feed bytes mismatch')
    status = run('python3', '-I', '-B', 'android/publish.py', '--status')
    label = status.split()[0]
    require(label in ('INSTALLED', 'VERIFIED', 'PUBLISHED') and status.endswith(sha)
            and f'ANDND-0.{n}.apk ' in status, 'Feed changed during status check')
    if show:
        print(f'0.{n} {label} {sha}')
    return n, sha, label


def watch(n, seconds, digest=None):
    deadline = time.monotonic() + seconds
    while True:
        code, sha, label = receipt(False)
        require(code == n and digest in (None, sha), 'Feed changed. Check ./release status. No resend.')
        digest = sha
        remaining = deadline - time.monotonic()
        if label == 'INSTALLED' or remaining <= 0:
            print(f'0.{n} {label} {sha}')
            return
        time.sleep(min(2, remaining))


def manifest(code, raw):
    require(raw.count(b'android:versionCode=') == raw.count(b'android:versionName=') == 1
            and f'android:versionCode="{code}"'.encode() in raw
            and f'android:versionName="0.{code}"'.encode() in raw
            and b'package="io.joey.briarwick"' in raw, 'Check Android version and identity')


def baseline(prior, sha, author):
    n = prior + 1
    require(re.fullmatch('[A-Za-z0-9_.-]+', author) and author.lower() not in ('chat1', 'release-v2'),
            'Specify the independent candidate author')
    require(selected() == f'release{prior}a', 'Prior desktop mismatch')
    require(not os.path.lexists(f'ANDND-0.{n}.apk') and not (CHANNEL / f'release{n}a').exists(),
            'Unowned APK or desktop exists. Reconcile before proceeding.')
    prior_dir = Path(f'private/release{prior}/review')
    signed = prior_dir / 'signed.json'
    trust = read(TRUST)
    decision = read(signed)
    require(pin(signed) == trust['enrolledSigned'] and decision['approved'] is True
            and decision['build'] == trust['enrolled'] == pin(prior_dir / 'build.json')
            and decision['apk'] == sha == pin(Path(f'ANDND-0.{prior}.apk')), 'Prior trust mismatch')
    installed = []
    for file in FEED.glob('*.installed'):
        row = read(file)
        if row == dict(code=row['code'], sha256=file.stem) and type(row['code']) is int:
            installed.append((row['code'], file.stem))
    require(installed, 'Installed version unknown')
    code, digest = max(installed)
    require(0 < code <= prior and sum(i == code for i, _ in installed) == 1
            and pin(Path(f'ANDND-0.{code}.apk')) == digest, 'Installed APK mismatch')
    raw = MANIFEST.read_bytes()
    manifest(prior, raw)
    return dict(prior=prior, code=n, version=f'0.{n}', predecessor=sha, priorSigned=pin(signed),
                installed=code, installedSha=digest, author=author, to=f'release{n}a',
                backup=f'private/recovery-146/barovia{n}pre/manifest.json',
                **{'from': f'release{prior}a'})


def activate(plan):
    target = plan['to']
    if selected() == plan['from']:
        run('node', 'campaign/offline/release/unit.cjs', plan['from'], target, '--write')
    require(selected() == target, 'Unexpected reader selection')
    ctl = ('systemctl', '--user')

    def running():
        pid = run(*ctl, 'show', UNIT, '-p', 'MainPID', '--value')
        if not pid.isdigit() or pid == '0':
            return False
        try:
            argv = Path(f'/proc/{pid}/cmdline').read_bytes().split(b'\0')
        except FileNotFoundError:
            return False
        script = f'private/zerotier44/{target}/campaign/session-zero44.cjs'.encode()
        return argv[0].split(b'/')[-1] == b'node' and argv[1:] == [script, b'']

    if not running():
        run(*ctl, 'daemon-reload')
        run(*ctl, 'restart', UNIT)
    for delay in (0, .1, .2, .4, .8, 1, 1, 1, 1, 1):
        time.sleep(delay)
        try:
            run(*ctl, 'is-active', UNIT)
            if running():
                return
        except Stop:
            continue
    raise Stop('Active reader mismatch. Inspect the selected service before resuming.')


def archive_client(plan, folder):
    html = Path('ANDND-Play.html')
    if not os.path.lexists(html):
        return
    digest = pin(html)
    require(html.stat().st_nlink == 1, 'Linked release HTML')
    if digest == read(folder / 'review/build.json')['html']:
        return
    prior = plan['prior']
    signed = Path(f'private/release{prior}/review/signed.json')
    apk = Path(f'ANDND-0.{prior}.apk')
    require(pin(signed) == plan['priorSigned'] and pin(apk) == plan['predecessor']
            and digest == read(signed)['html'], 'Different prior HTML. Preserve for independent review.')
    with zipfile.ZipFile(apk) as package:
        require(package.read('assets/ANDND-Play.html') == html.read_bytes(), 'Prior APK HTML mismatch')
    dest = folder / 'review/prior' / html
    dest.parent.mkdir(exist_ok=True, mode=0o700)
    with dest.open('xb') as out:
        out.write(html.read_bytes())
        out.flush()
        os.fsync(out.fileno())
    require(pin(dest) == digest == pin(html), 'Prior HTML changed')
    html.unlink()


def diagnostics(folder, n):
    run('node', 'tests/quest-bundle.cjs', '--candidate', audit=True)
    for name in ('delta', 'desktop', 'save'):
        run('node', f'tools/release/{name}.cjs', str(n), audit=True)
    raw = run('node', 'tests/movement-ownership.cjs', '--package', audit=True)
    json.loads(raw)
    save(folder / 'package.json', (raw + '\n').encode())
    files = ('delta.json', 'desktop/check.json', 'desktop/candidate.json', 'save/proof.json', 'package.json')
    return {name: pin(folder / name) for name in files}


def evidence(args, folder, artifacts, movement):
    require(args.summary.strip() and (not movement or args.movement and args.zero_delay),
            'Supply the verified summary and required movement attestations')
    proofs = {}
    require(set(args.widths) == {320, 390}, 'Both phone widths require verification')
    if movement:
        args.files += ['tests/open-world-journey.cjs', 'tests/open-world-restore.cjs']
    for name in args.files:
        file = Path(name)
        require(not file.is_absolute() and '..' not in file.parts and
                file.parts[0] in ('tests', 'evidence', str(folder.parts[0])) and
                (file.parts[0] != 'private' or file.is_relative_to(folder)),
                'Use release-specific evidence, tests or public evidence')
        proofs[str(file)] = pin(file)
    save(folder / 'integration.json', dict(html=artifacts['ANDND-Play.html'], worker=artifacts['house-worker.js'],
        widths=sorted(args.widths), summary=args.summary, verified=args.verified, restored=args.restored,
        movement=args.movement, zeroDelay=args.zero_delay, proofs=proofs))


def finish_usage(state, n, quiet=False):
    # A lost reply can resolve on a later invocation. Preserve each boundary
    # independently and leave pre-meter releases alone.
    if 'publishStarted' in state and not state.get('publishFinished'):
        state['publishFinished'] = usage('publish-finish', n, quiet)
        save(STATE, state)
    if not state.get('finished'):
        state['finished'] = usage('finish', n, quiet)
        save(STATE, state)


def collect(folder, n, artifacts, movement, state):
    row = json.loads(run('node', 'tools/release/collect.cjs', str(n), audit=True))
    require(isinstance(row, dict) and row.get('movement') is movement
            and type(row.get('routine')) is bool and isinstance(row.get('reason'), str)
            and isinstance(row.get('summary'), str) and isinstance(row.get('files'), list)
            and str(folder / 'auto/report.json') in row['files'], 'Check collector policy and report')
    evidence(argparse.Namespace(files=row['files'], widths=[320, 390], summary=row['summary'],
             movement=movement, zero_delay=movement, verified=True, restored=True), folder, artifacts, movement)
    state['collection'] = dict(pin=pin(folder / 'integration.json'), routine=row['routine'],
                               reason=row['reason'])
    save(STATE, state)


def review_note(folder, delta):
    """Point the reviewer straight to the relevant proofs, without replaying them."""
    names = sorted({p for p in delta.get('files', {}) if
                    re.fullmatch(r'(?:campaign|game)/[A-Za-z0-9._/-]{1,100}', p)})
    lines = []
    if names:
        more = f' (+{len(names)-4} more)' if len(names) > 4 else ''
        lines.append('Changed ' + ', '.join(names[:4]) + more)
    path = folder / 'auto/report.json'
    journey = read(folder / 'integration.json')
    if str(path) in journey['proofs'] and journey['proofs'][str(path)] == pin(path):
        report = read(path)
        if isinstance(report, dict) and re.fullmatch(r'run-[A-Za-z0-9]{6}', report.get('run', '')):
            lines.append('Game evidence ' + str(path.parent / report['run']))
            for row in report.get('results', [])[:2]:
                if re.fullmatch(r'\d+x[13]x(?:320|390)-(?:sticky|free)-150', row.get('kind', '')):
                    lines.append(f"{row['kind']} · restored · frame gap {float(row['gap']):g} ms"
                                 f" · first frame {'yes' if row['firstFrame'] else 'no'}")
    return ''.join(line + '\n' for line in lines)


def advance(args):
    ship = args.command == 'ship'
    prepare = ship or args.command == 'next'
    prior, sha, _ = receipt(not ship)
    state = read(STATE) if STATE.exists() else {}
    accepting = ship and args.accept_build is not None
    if accepting:
        pending = state.get('plan', {})
        folder = Path(f'private/release{prior + 1}')
        review = folder / 'review'
        require(pending.get('code') == prior + 1 and pending.get('prior') == args.after == prior
                and pending.get('author') == args.author and pending.get('predecessor') == sha
                and not state.get('submission') and state.get('checks') and pending.get('inputs')
                and read(folder / 'plan.json') == pending and (folder / 'integration.json').is_file()
                and not any(os.path.lexists(review / name) for name in ('build.json', 'signed.json'))
                and pin(review / 'build.draft.json') == args.accept_build,
                'No matching pending build draft. Inspect ./release status and the current review.')
    if state and state['plan']['code'] == prior:
        require(state.get('submission') == sha, 'Reconcile unexpected publication')
        if ship and args.after != prior:
            require(args.after == state['plan']['prior'] == prior - 1 and args.author == state['plan']['author'],
                    'Different completed release. Check ./release status.')
            finish_usage(state, prior, quiet=True)
            return prior, sha
        finish_usage(state, prior)
        if not prepare or args.after != prior:
            require(args.command == 'next' or args.command == 'publish' and args.code == prior,
                    'No active release for this command')
            return
        state = {}
    if not state:
        require(prepare and args.author and args.after == prior,
                f'Start with ./release next --after {prior} --author NAME')
        plan = baseline(prior, sha, args.author)
        folder = Path(f"private/release{plan['code']}")
        require(not any((folder / name).exists() for name in ('plan.json', 'review', 'integration.json')),
                'Existing plan or decision requires reconciliation')
        folder.mkdir(exist_ok=True, mode=0o700)
        save(folder / 'manifest.before', MANIFEST.read_bytes())
        state = dict(plan=plan, original=pin(MANIFEST))
        save(STATE, state)
        state['metered'] = usage('start', plan['code'])
        save(STATE, state)

    plan = state['plan']
    n = plan['code']
    folder = Path(f'private/release{n}')
    apk = Path(f'ANDND-0.{n}.apk')
    review = folder / 'review'
    verify = ('node', 'tools/release/review.cjs', str(n))
    require((prior, sha) == (plan['prior'], plan['predecessor']) and n == prior + 1, 'Feed changed')
    require(not state.get('submission'), 'Publication outcome unknown. Inspect feed and recover manually. No resend.')
    if prepare:
        require(args.after in (None, prior) and args.author in (None, plan['author']), 'Different active release')
    else:
        require(args.code == n, 'Wrong active version')
    if ship:
        usage('auto', n)
    else:
        print(f'Preparing 0.{n}')
    backup = Path(plan['backup'])
    run('python3', '-I', '-B', 'campaign/offline/release/rescue.py', backup.parent.name,
        'verify' if backup.parent.exists() else 'capture')
    if args.command == 'refresh':
        require(selected() == plan['from'] and not os.path.lexists(apk)
                and not (CHANNEL / plan['to']).exists()
                and not any(os.path.lexists(review / name) for name in ('build.json', 'signed.json')),
                'Refresh only before approval and staging')
        archive = Path(tempfile.mkdtemp(prefix='superseded-', dir=folder))
        for name in ('plan.json', 'delta.json', 'desktop/check.json', 'desktop/candidate.json',
                     'package.json', 'save/proof.json', 'integration.json', 'auto', 'review/build.draft.json'):
            src = folder / name
            if src.exists():
                dest = archive / name
                dest.parent.mkdir(exist_ok=True, parents=True)
                src.rename(dest)
        state.pop('checks', None)
        state.pop('collection', None)
        plan.pop('inputs', None)
        save(STATE, state)
    if 'inputs' not in plan:
        require(pin(folder / 'manifest.before') == state['original'], 'Manifest checkpoint mismatch')
        old = (folder / 'manifest.before').read_bytes()
        raw = old.replace(f'versionCode="{prior}"'.encode(), f'versionCode="{n}"'.encode()).replace(
            f'versionName="0.{prior}"'.encode(), f'versionName="0.{n}"'.encode())
        if pin(MANIFEST) == state['original']:
            save(MANIFEST, raw)
        require(MANIFEST.read_bytes() == raw, 'Manifest changed outside runner')
        plan['inputs'] = fingerprint()
        save(folder / 'plan.json', plan)
        save(STATE, state)
    manifest(n, MANIFEST.read_bytes())
    require(read(folder / 'plan.json') == plan, 'Plan changed')
    if selected() == plan['from']:
        require(fingerprint() == plan['inputs'], 'Inputs changed. Reconcile release evidence.')
    else:
        require(selected() == plan['to'] and (review / 'signed.json').exists(), 'Unexpected reader')
    if 'checks' not in state:
        state['checks'] = diagnostics(folder, n)
        save(STATE, state)
    for filename, digest in state['checks'].items():
        require(pin(folder / filename) == digest, 'Diagnostic evidence changed')
    delta = read(folder / 'delta.json')
    flag = run(*verify, 'movement')
    require(flag in ('true', 'false'), 'Movement policy unavailable')
    movement = flag == 'true'
    if args.command == 'evidence':
        require(not (review / 'build.json').exists(), 'Build already approved')
        evidence(args, folder, delta['artifacts'], movement)
    if ship and not (folder / 'integration.json').exists():
        require(not (review / 'build.json').exists(), 'Restore missing approved integration evidence')
        collect(folder, n, delta['artifacts'], movement, state)
    if not (folder / 'integration.json').exists():
        print('Changed:', *sorted(set(delta['files']) | set(delta['changes'])), *delta['assetChanges'])
        print(f'Awaiting ./release evidence {n} (320/390, restore' + (', movement and zero delay)' if movement else ')'))
        return

    def decision(stage):
        path = review / (stage + '.json')
        draft = review / (stage + '.draft.json')
        if accepting and stage == 'build':
            require(not os.path.lexists(path) and pin(draft) == args.accept_build, 'Pending build changed')
            run(*verify, 'approve-build', args.accept_build, args.reason)
        elif not path.exists():
            if stage == 'build':
                run(*verify, 'build')
            else:
                run('python3', '-I', '-B', 'tools/release/signed.py', str(n))
            digest = pin(draft)
            if ship:
                record = state.get('collection', {})
                reason = 'Inspect evidence and policy before approval'
                eligible = True
                if stage == 'build':
                    eligible = record.get('pin') == pin(folder / 'integration.json') and record.get('routine') is True
                    if record.get('pin') == pin(folder / 'integration.json'):
                        reason = ''.join(c for c in record['reason'] if c.isprintable())[:150] or reason
                if eligible:
                    try:
                        run(*verify, 'auto-' + stage, digest)
                    except Stop:
                        require(not path.exists(), f'Interrupted {stage} decision. Repeat the same ship command.')
                        reason = 'Automatic review failed. Inspect policy and evidence'
                    else:
                        run(*verify, 'verify-' + stage)
                        return True
                if stage == 'build':
                    note = review_note(folder, delta)
                    raise Stop(f'{note}{reason.rstrip(".")}. Review {draft}, then if accepted run ./release ship '
                               f'--after {prior} --author {plan["author"]} --accept-build {digest} '
                               "--reason 'review findings'")
                raise Stop(f'{reason}. Review {draft}, then if accepted run ./release approve-{stage} '
                           f'{n} {digest} REASON and repeat the same ship command.')
            if args.command != 'approve-' + stage:
                require(args.command in ('next', 'evidence'), 'Wrong approval phase')
                print(f'Awaiting independent review of {draft} SHA-256 {digest}')
                return False
            require(args.sha == digest, 'Draft changed')
            run(*verify, args.command, digest, args.reason)
        elif args.command == 'approve-' + stage:
            run(*verify, args.command, args.sha, args.reason)
        elif ship:
            # A crash between writing a decision and enrolling its digest leaves
            # the original approval in place. Only its exact reviewer can retry.
            field = 'enrolled' if stage == 'build' else 'enrolledSigned'
            if read(TRUST)[field] != pin(path):
                require(read(path).get('reviewer') == 'release-v2',
                        f'Check {stage} trust. Only the original reviewer can repeat the decision.')
                run(*verify, 'auto-' + stage, pin(draft))
        run(*verify, 'verify-' + stage)
        return True

    if not decision('build'):
        return
    if args.command in ('approve-build', 'evidence'):
        print('Build approved. Run ./release next to stage and prepare.')
        return
    desktop = ('node', 'tools/release/desktop.cjs', str(n))
    if not (CHANNEL / plan['to']).exists():
        require(prepare, 'Run ./release next to stage before signing.')
        run(*desktop, '--stage')
    run(*desktop, '--check')
    if not os.path.lexists(apk):
        require(prepare and not (review / 'signed.json').exists(), 'Missing APK. Check before signing.')
        archive_client(plan, folder)
        run('bash', 'android/release.sh', '--prepare')
    pin(apk)
    if not decision('signed'):
        return
    if (ship or args.command == 'approve-signed') and 'publishArmed' not in state:
        state['publishArmed'] = usage('publish-arm', n)
        save(STATE, state)
    if not ship and args.command != 'publish':
        print(f'Approved. Awaiting authorized ./release publish {n}')
        return
    if 'publishStarted' not in state:
        state['publishStarted'] = usage('publish-start', n)
        save(STATE, state)
    activate(plan)
    run('bash', 'android/release.sh', '--dry-run')
    require(receipt(not ship)[:2] == (prior, sha), 'Feed changed before submission')
    digest = pin(apk)
    require(read(review / 'signed.json')['apk'] == digest, 'APK changed')
    require(not (FEED / (digest + '.apk')).exists(), 'Partial publication requires reconciliation')
    state['submission'] = digest
    save(STATE, state)
    try:
        run('bash', 'android/release.sh')
    except (OSError, Stop):
        print('Submission command interrupted. Checking the feed.', file=sys.stderr)
    finally:
        if receipt(not ship)[:2] == (n, digest):
            finish_usage(state, n, quiet=ship)
        else:
            raise Stop('No matching receipt. Inspect publication before recovery. No resend.')
    return n, digest


def main():
    os.umask(0o077)
    cli = argparse.ArgumentParser()
    commands = cli.add_subparsers(dest='command', required=True)
    commands.add_parser('status')
    ship = commands.add_parser('ship', allow_abbrev=False)
    ship.add_argument('--after', type=int, required=True)
    ship.add_argument('--author', required=True)
    ship.add_argument('--accept-build', metavar='SHA', help='Approve this pending draft as Chat 1 and continue')
    ship.add_argument('--reason', help='Independent findings for --accept-build')
    observer = commands.add_parser('watch')
    observer.add_argument('code', type=int)
    for sub in (ship, observer):
        sub.add_argument('--wait', type=int, default=0, help='Seconds to wait for installation, reporting the latest receipt on timeout')
    start = commands.add_parser('next')
    start.add_argument('--after', type=int)
    start.add_argument('--author')
    for name in ('refresh', 'report', 'evidence', 'approve-build', 'approve-signed', 'publish'):
        sub = commands.add_parser(name)
        sub.add_argument('code', type=int)
        if name.startswith('approve'):
            sub.add_argument('sha')
            sub.add_argument('reason')
        if name == 'evidence':
            sub.add_argument('--widths', type=int, nargs=2, required=True,
                             help='Attest that the supplied evidence verifies both phone widths 320 390')
            sub.add_argument('--summary', required=True)
            sub.add_argument('--verified', required=True, action='store_true')
            sub.add_argument('--restored', required=True, action='store_true')
            sub.add_argument('--movement', action='store_true')
            sub.add_argument('--zero-delay', action='store_true')
            sub.add_argument('files', nargs='+')
    args = cli.parse_args()
    if args.command == 'ship' and (args.accept_build is not None or args.reason is not None):
        require(re.fullmatch('[0-9a-f]{64}', args.accept_build or '') and (args.reason or '').strip(),
                'Supply both --accept-build SHA and --reason with independent review findings.')
    if getattr(args, 'wait', 0) < 0:
        cli.error('--wait must be nonnegative')
    if args.command == 'watch':
        watch(args.code, args.wait)
        return
    if args.command == 'status':
        receipt()
        return
    if args.command == 'report':
        require(usage('report', args.code), 'No usage report')
        return
    require('ANDND_AUDIT_53' not in os.environ, 'Unset diagnostic mode')
    dev = Path.home() / 'Documents/Infinite Money/.android-dev'
    for key, path in [('JAVA_HOME', dev / 'jdk-21.0.13.1+2'), ('ANDROID_HOME', dev / 'sdk'),
                      ('NODE_PATH', Path.home() / '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules')]:
        if path.is_dir():
            os.environ.setdefault(key, str(path))
    PIPE.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (PIPE / 'lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise Stop('Another release command is active. Check ./release status before resuming.')
        result = advance(args)
    if args.command == 'ship':
        code, digest = result
        watch(code, args.wait, digest)
        usage('brief', code)


if __name__ == '__main__':
    try:
        main()
    except Stop as e:
        sys.exit(str(e))
    except (OSError, ValueError, KeyError, IndexError, TypeError, zipfile.BadZipFile) as e:
        sys.exit(f'Release stopped ({type(e).__name__}). Check checkpoint and private inputs.')
