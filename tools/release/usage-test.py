"""Disposable CLI checks, with both home and working tree isolated."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from uuid import UUID

SCRIPT = Path(__file__).resolve().with_name('usage.py')
A, B = [str(UUID(int=i)) for i in (1,2)]


def check(root):
    def run(action, thread=A, ok=True, code=162):
        result = subprocess.run([sys.executable, '-I', '-B', SCRIPT, action, str(code)],
                                cwd=root, env=dict(HOME=str(root), CODEX_HOME=str(root),
                                                   CODEX_THREAD_ID=thread),
                                text=True, capture_output=True)
        assert result.returncode == int(not ok), (action, result.stderr)
        return result.stdout

    def emit(count, thread=A, step=1):
        def tokens(k):
            return dict(zip(('input_tokens','cached_input_tokens','output_tokens','total_tokens'),
                            (10*k, 7*k, 2*k, 12*k)))
        path = root/f'sessions/a/b/c/file-{thread}.jsonl'
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open('a') as out:
            print(json.dumps(dict(type='response_item', text='private fixture')), file=out)
            info = dict(total_token_usage=tokens(count), last_token_usage=tokens(step))
            print(json.dumps(dict(type='event_msg', payload=dict(type='token_count',info=info))),file=out)

    row = dict(completed=True, discontinuities=0, uncached_input=11, cached_input=4,
               output=2, total=17, calls=1)
    path = root/'private/release160/usage.json'
    path.parent.mkdir(parents=True)
    path.write_text(json.dumps(dict(release157=row, coordinator=dict(row, calls=999))))
    assert 'no start' in run('report')
    run('start', code=163, ok=False)
    emit(12)
    emit(9, B)
    run('start')
    run('worker-start', B)
    emit(13)
    run('start')
    emit(13)
    emit(14)
    emit(10, B)
    run('worker-finish', B)
    run('finish')
    emit(15)
    run('finish')
    result = run('report')
    assert 'Measured window  9 / 21 / 6 / 36 / 3' in result
    assert '11 / 4 / 2 / 17 / 1' in result and '999' not in result
    assert 'missing or incomplete baseline' in result
    assert '-2 (-18.2%) / +17 (+425.0%) / +4 (+200.0%)' in result
    run('start', code=170)
    emit(16)
    run('finish', code=170)
    run('start', code=171)
    emit(17)
    emit(18)
    run('finish', code=171)
    result = run('report', code=171)
    assert '170 measured window' in result and '+3 (+100.0%)' in result
    assert 'private fixture' not in (root/'private/release-pipeline/meter/162.json').read_text()
    for code, reason, count, thread in [(163,'missing or ambiguous session',15,A),
                                       (164,'unchanged counter',15,A),
                                       (165,'counter gap',17,A),
                                       (166,'counter reset',1,A),
                                       (167,'different or missing coordinator',2,B)]:
        if code != 163:
            run('start', code=code)
        emit(count)
        run('finish', thread, ok=False, code=code)
        result = run('report', code=code)
        assert '%' not in result and reason in result and 'Measured window unavailable' in result, result
    run('start', code=168)
    run('worker-start', B, code=168)
    emit(3)
    run('finish', code=168)
    assert 'missing finish' in run('report', code=168)


    # Issuing publish and reading the receipt are separate model calls.
    run('start', code=172)
    run('publish-arm', code=172)
    emit(4)
    run('publish-arm', code=172)
    run('publish-start', code=172)
    run('publish-finish', code=172)
    run('finish', code=172)
    emit(5)
    run('publish-start', code=172)
    run('publish-finish', code=172)
    result = run('report', code=172)
    assert 'Publish window through receipt  3 / 7 / 2 / 12 / 1' in result
    assert 'matching receipt  unavailable, unchanged counter' in result
    assert 'Receipt → first report (separate)  3 / 7 / 2 / 12 / 1' in result
    assert 'Measured window  3 / 7 / 2 / 12 / 1' in result
    emit(6)
    assert run('report', code=172) == result
    for code, count, thread, reason in [(173,6,A,'unchanged counter'),
                                        (174,7,B,'different or missing publish thread'),
                                        (175,9,A,'counter gap'),
                                        (176,1,A,'counter reset')]:
        run('publish-arm', code=code)
        run('publish-start', code=code)
        emit(count)
        run('publish-finish', thread, ok=(code==173), code=code)
        result = run('report', code=code)
        assert reason in result and 'Publish window through receipt unavailable' in result
    run('publish-start', code=177, ok=False)
    run('publish-finish', code=177, ok=False)
    assert 'missing prior publish boundary' in run('report', code=177)
    run('publish-arm', code=178)
    run('publish-start', code=178)
    emit(2)
    run('publish-finish', code=178)
    assert 'Publish window through receipt  3 / 7 / 2 / 12 / 1' in run('report', code=178)
    run('publish-arm', code=179)
    emit(3)
    run('publish-start', code=179)
    emit(4)
    run('publish-finish', code=179)
    assert 'Publish window through receipt  6 / 14 / 4 / 24 / 2' in run('report', code=179)
    run('publish-arm', code=180)
    run('publish-finish', code=180, ok=False)
    assert 'missing prior publish boundary' in run('report', code=180)

    # A complete automated release within one shell call has no isolated
    # token sample. Its summary must not consume the later report boundary.
    for action in ('start', 'auto', 'publish-arm', 'publish-start', 'publish-finish'):
        run(action, code=181)
    run('finish', code=181, ok=False)
    one = run('brief', code=181)
    assert 'ship invocations 1' in one and 'release unavailable · publish subset unavailable' in one
    emit(5)
    assert run('brief', code=181) == one
    assert 'Receipt → first report (separate)  3 / 7 / 2 / 12 / 1' in run('report', code=181)
    for action in ('start', 'auto', 'auto', 'publish-arm'):
        run(action, code=182)
    emit(6)
    for action in ('publish-start', 'publish-finish', 'finish'):
        run(action, code=182)
    retry = run('brief', code=182)
    assert 'ship invocations 2' in retry and 'release 3/7/2 · publish subset 3/7/2' in retry
    assert 'Automated ship invocations 2' in run('report', code=182)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as folder:
        check(Path(folder))
    print('Release counter fixtures passed')
