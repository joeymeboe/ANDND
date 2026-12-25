"""Isolated control-flow test. No child process, real channel or signing access."""
from contextlib import chdir, redirect_stdout, redirect_stderr
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import importlib.util
import sys

spec = importlib.util.spec_from_file_location('runner', Path(__file__).with_name('runner.py'))
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)


def scenario(lost, mode=None):
    calls = []
    plan = Path('private/release12')
    review = plan / 'review'
    prior = Path('private/release11/review')
    backup = Path('private/recovery-146/barovia12pre')
    apk = Path('ANDND-0.12.apk')
    for folder in (r.FEED, prior, r.MANIFEST.parent, r.TRUST.parent):
        folder.mkdir(parents=True)
    r.MANIFEST.write_bytes(b'package="io.joey.briarwick" android:versionCode="11" android:versionName="0.11"')
    Path('tests').mkdir()
    for label in ('journey', 'restore'):
        Path(f'tests/open-world-{label}.cjs').write_text('fixture')
    html = Path('ANDND-Play.html')
    html.write_text('prior')
    for i in (10,11):
        old = Path(f'ANDND-0.{i}.apk')
        with r.zipfile.ZipFile(old,'w') as z:
            z.writestr('assets/ANDND-Play.html',html.read_bytes())
            z.writestr('id',str(i))
        digest = r.pin(old)
        if i == 10:
            r.save(r.FEED / (digest + '.installed'), dict(code=i,sha256=digest))
    r.save(r.FEED / (digest + '.apk'), old.read_bytes())
    r.save(r.FEED / 'latest.json', dict(code=11, version='0.11', sha256=digest))
    r.save(prior / 'build.json', {})
    build = r.pin(prior / 'build.json')
    r.save(prior / 'signed.json', dict(approved=True, html=r.pin(html), apk=digest, build=build))
    r.save(r.TRUST, dict(enrolled=build, enrolledSigned=r.pin(prior / 'signed.json')))
    target = 'release11a'
    healthy = False
    probes = 0
    labels = []
    wrong = mode == 'wrong'
    ship = ('ship','--after','11','--author','builder','--wait','0')

    def mock(*cmd, audit=False):
        nonlocal target, healthy, probes
        calls.append(cmd)
        if cmd[-1] == '--status':
            m = r.read(r.FEED / 'latest.json')
            label = labels.pop(0) if labels and m['code'] == 12 else 'PUBLISHED'
            return f"{label} ANDND-{m['version']}.apk SHA-256 {m['sha256']}"
        if cmd[1] == '-p':
            return target if 'liveName' in cmd[2] else 'fingerprint'
        if 'tools/release/usage.py' in cmd:
            return 'meter'
        if 'campaign/offline/release/rescue.py' in cmd:
            if cmd[-1] == 'capture':
                backup.mkdir(parents=True)
                r.save(backup / 'manifest.json', {})
            assert (backup / 'manifest.json').exists()
        elif cmd[1].endswith('delta.cjs'):
            assert audit
            r.save(plan / 'delta.json', dict(files={},changes=['game/walk.js'],assetChanges=[],artifacts={
                'ANDND-Play.html':'client','house-worker.js':'worker'}))
        elif cmd[1].endswith('desktop.cjs'):
            if audit:
                (plan / 'desktop').mkdir(exist_ok=True)
                for name in ('candidate','check'):
                    r.save(plan / f'desktop/{name}.json', {})
            elif cmd[-1] == '--stage':
                (r.CHANNEL / 'release12a').mkdir()
            else:
                assert cmd[-1] == '--check' and (r.CHANNEL / 'release12a').exists()
        elif cmd[1].endswith('save.cjs'):
            (plan / 'save').mkdir(exist_ok=True)
            r.save(plan / 'save/proof.json', {})
        elif cmd[-1] == '--package':
            return '{}'
        elif cmd[1].endswith('collect.cjs'):
            assert audit
            report = plan / 'auto/report.json'
            report.parent.mkdir()
            r.save(report, {})
            return r.json.dumps(dict(files=[str(report)], summary='checked', movement=True,
                                     routine=mode not in ('unknown', 'accept'), reason='Inspect new visuals'))
        elif cmd[1].endswith('review.cjs'):
            if cmd[3] == 'movement':
                return 'true'
            if cmd[3] == 'build':
                review.mkdir(exist_ok=True)
                r.save(review / 'build.draft.json', {'html':'client'})
            elif cmd[3].startswith(('approve-', 'auto-')):
                phase = cmd[3].split('-')[1]
                if cmd[3].startswith('auto-'):
                    assert len(cmd) == 5 and cmd[4] == r.pin(review / (phase + '.draft.json'))
                    if mode == 'signed' and phase == 'signed':
                        raise r.Stop('signed automation unavailable')
                decision = review / (phase + '.json')
                retry = decision.exists()
                r.save(decision, dict(r.read(review / (phase + '.draft.json')),
                                      reviewer='release-v2' if cmd[3].startswith('auto-') else 'chat1'))
                if mode == 'enroll' and phase == 'build' and not retry:
                    raise r.Stop('simulated interrupted enrollment')
                pins = r.read(r.TRUST)
                pins['enrolled' if phase == 'build' else 'enrolledSigned'] = r.pin(decision)
                r.save(r.TRUST, pins)
            else:
                assert (review / (cmd[3].split('-')[1] + '.json')).exists()
        elif 'tools/release/signed.py' in cmd:
            r.save(review / 'signed.draft.json',dict(apk=r.pin(apk)))
        elif cmd[-1] == '--prepare':
            assert not apk.exists() and not html.exists()
            assert (review / 'prior/ANDND-Play.html').read_text() == 'prior'
            apk.write_bytes(b'fixture')
            if not mode or mode == 'interrupt':
                raise r.Stop('simulated interrupted signing')
        elif cmd[-1] == '--write':
            target = 'release12a'
        elif cmd[0] == 'systemctl':
            if cmd[2] == 'is-active':
                probes += 1
                if probes == 1:
                    raise r.Stop('still starting')
            if cmd[2] == 'show':
                return '555' if healthy else '0'
            if cmd[2] == 'restart':
                healthy = True
        elif cmd == ('bash','android/release.sh','--dry-run'):
            assert healthy
        elif cmd == ('bash','android/release.sh'):
            assert healthy
            if not lost:
                sha = r.pin(apk)
                r.save(r.FEED / (sha + '.apk'),apk.read_bytes())
                r.save(r.FEED / 'latest.json',dict(code=12,version='0.12',sha256=sha))
            raise r.Stop('simulated lost response')
        else:
            raise AssertionError(cmd)
        return ''

    def cli(*args, fails=False):
        try:
            with patch.object(sys, 'argv', ['release', *args]):
                r.main()
        except r.Stop as err:
            assert fails, str(err)
            return str(err)
        else:
            assert not fails

    original = Path.read_bytes
    def read_bytes(path):
        if path == Path('/proc/555/cmdline'):
            if wrong:
                return b'node\0other.js\0private/zerotier44/release12a/campaign/session-zero44.cjs\0'
            return b'node\0private/zerotier44/release12a/campaign/session-zero44.cjs\0'
        return original(path)

    with patch.object(r, 'run', mock), patch.object(Path, 'read_bytes', read_bytes):
        start = ('next','--after','11','--author','builder')
        cli('status')
        assert not r.STATE.exists()
        if mode:
            cli('ship','--after','10','--author','builder', fails=True)
            cli('ship','--after','11','--author','release-v2', fails=True)
            assert not r.STATE.exists()
            approval = ()
            if mode == 'accept':
                cli(*ship, '--accept-build', '0'*64, '--reason', 'checked', fails=True)
                assert not r.STATE.exists()
            if mode != 'routine':
                err = cli(*ship, fails=True)
                assert ('bash','android/release.sh') not in calls
                cli('ship','--after','11','--author','other', fails=True)
                if mode in ('unknown','signed','accept'):
                    phase = 'signed' if mode == 'signed' else 'build'
                    sha = r.pin(review / (phase + '.draft.json'))
                    if phase == 'build':
                        assert f'./release ship --after 11 --author builder --accept-build {sha} --reason' in err
                        assert 'Inspect new visuals' in err and not apk.exists()
                        assert not any('auto-build' in cmd for cmd in calls)
                    else:
                        assert f'approve-signed 12 {sha}' in err
                    if mode == 'accept':
                        approval = ('--accept-build', sha, '--reason', 'checked')
                        count = len(calls)
                        cli(*ship, '--accept-build', '0'*64, '--reason', 'checked', fails=True)
                        cli(*ship, '--accept-build', sha, fails=True)
                        cli(*ship, '--reason', 'checked', fails=True)
                        cli(*ship, '--accept-build', sha, '--reason', ' ', fails=True)
                        cli('ship','--after','10','--author','builder', *approval, fails=True)
                        cli('ship','--after','11','--author','other', *approval, fails=True)
                        assert all(cmd[-1] == '--status' for cmd in calls[count:])
                    else:
                        cli('approve-' + phase, '12', sha, 'accepted')
                elif mode == 'enroll':
                    assert 'Interrupted build decision' in err
                elif wrong:
                    assert 'reader mismatch' in err
                    wrong = False
                else:
                    assert 'interrupted signing' in err
            cli(*ship, *approval, fails=lost)
            if approval:
                assert calls.count(('node','tools/release/review.cjs','12','approve-build',sha,'checked')) == 1
                assert not any('auto-build' in cmd for cmd in calls)
                assert r.read(r.STATE)['submission'] == r.pin(apk)
                cli(*ship, *approval, fails=True)
                cli('ship','--after','12','--author','builder', *approval, fails=True)
            cli(*ship, fails=lost)
            if lost:
                sha = r.pin(apk)
                r.save(r.FEED / (sha + '.apk'),apk.read_bytes())
                r.save(r.FEED / 'latest.json',dict(code=12,version='0.12',sha256=sha))
            labels.extend(['PUBLISHED','PUBLISHED','VERIFIED','INSTALLED'])
            with redirect_stdout(StringIO()) as out:
                cli(*ship[:-1], '2')
            assert '0.12 INSTALLED' in out.getvalue()
            labels.append('VERIFIED')
            with redirect_stdout(StringIO()) as out:
                cli('watch', '12')
            assert '0.12 VERIFIED' in out.getvalue()
            labels.append('INSTALLED')
            before = r.pin(r.STATE)
            with redirect_stdout(StringIO()) as out:
                cli('watch', '12')
            assert '0.12 INSTALLED' in out.getvalue() and before == r.pin(r.STATE)
            cli('watch', '11', fails=True)
            old = r.read(r.FEED / 'latest.json')
            def replace_feed(_):
                r.save(r.FEED / 'latest.json', dict(old, code=13, version='0.13'))
            with patch.object(r.time, 'sleep', replace_feed):
                cli('watch', '12', '--wait', '2', fails=True)
            cli(*ship, fails=True)
            r.save(r.FEED / 'latest.json', old)
            cli('ship','--after','11','--author','other', fails=True)
            assert probes >= 2 and calls.count(('systemctl','--user','restart',r.UNIT)) == 1
            assert calls.count(('bash','android/release.sh')) == 1
            assert calls.count(('bash','android/release.sh','--prepare')) == 1
            assert calls.count(('node','tools/release/collect.cjs','12')) == 1
            hooks = [cmd[3] for cmd in calls if 'tools/release/usage.py' in cmd]
            assert hooks[:2] == ['start','auto'] and hooks[-1] == 'brief'
            assert [v for v in hooks if v not in ('auto','brief')] == [
                'start','publish-arm','publish-start','publish-finish','finish']
            assert r.read(plan / 'integration.json')['zeroDelay'] is True
            r.manifest(12, r.MANIFEST.read_bytes())
            return
        cli(*start)
        cli(*start)
        assert r.read(plan / 'plan.json')['installed'] == 10
        assert (backup / 'manifest.json').exists()
        r.manifest(12, r.MANIFEST.read_bytes())
        proof = plan / 'journey.md'
        proof.write_text('synthetic')
        evidence = ('evidence','12','--verified','--restored','--widths','320','390','--summary','fixture',str(proof))
        cli(*evidence, fails=True)
        cli(*evidence,'--movement','--zero-delay')
        assert not apk.exists()
        if lost:
            cli('refresh','12')
            assert len(list(plan.glob('superseded-*/integration.json'))) == 1
            cli(*evidence,'--movement','--zero-delay')
        cli('approve-build','12','stale','bad',fails=True)
        cli('approve-build','12',r.pin(review / 'build.draft.json'),'accepted')
        cli('refresh','12',fails=True)
        html.write_text('foreign')
        cli('next',fails=True)
        assert html.read_text() == 'foreign'
        html.write_text('prior')
        cli('next',fails=True)
        cli('next')
        cli('approve-signed','12',r.pin(review / 'signed.draft.json'),'accepted')
        def hooks():
            return [cmd[3] for cmd in calls if 'tools/release/usage.py' in cmd]
        assert target == 'release11a' and hooks() == ['start', 'publish-arm']
        cli('publish','12',fails=lost)
        cli('publish','12',fails=lost)
        cli(*start,fails=lost)
        assert calls.count(('bash','android/release.sh')) == 1
        assert calls.count(('bash','android/release.sh','--prepare')) == 1
        assert calls.count(('node','tools/release/delta.cjs','12')) == 1 + int(lost)
        opened = ['start', 'publish-arm', 'publish-start']
        closed = opened + ['publish-finish', 'finish']
        assert hooks() == (opened if lost else closed)
        if lost:
            sha = r.pin(apk)
            r.save(r.FEED / (sha + '.apk'),apk.read_bytes())
            r.save(r.FEED / 'latest.json',dict(code=12,version='0.12',sha256=sha))
            cli('next')
            cli('next')
        cli('report','12')
        assert hooks() == closed + ['report']
        assert calls.count(('bash','android/release.sh')) == 1
        r.manifest(12, r.MANIFEST.read_bytes())


if __name__ == '__main__':
    for uncertain, mode in [(True, None), (False, None), (True, 'routine'), (False, 'routine'),
                            (False, 'unknown'), (False, 'interrupt'), (False, 'signed'), (False, 'wrong'), (False, 'enroll'), (False, 'accept')]:
        with TemporaryDirectory() as temp, chdir(temp), redirect_stdout(StringIO()), \
                patch.object(r.time, 'sleep'), patch.object(r.subprocess, 'run', side_effect=AssertionError('Unexpected child process')):
            with redirect_stderr(StringIO()):
                scenario(uncertain, mode)
    print('Ship OK: routine, exact Chat 1 resume, rejected stale and completed approvals, manual build and signed fallback, delayed and wrong PID, watch and replay.')
    print('Runner OK: skipped upgrade, single bump, two approvals, signing recovery, receipt, separate publish metering and no resend.')
