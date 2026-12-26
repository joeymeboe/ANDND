"""The complete CLI runs inside a synthetic counter directory with fake identifiers."""
import json,subprocess,sys
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID

script=Path(__file__).resolve().parents[1]/'tools/automation_checks/meter.py'
sys.path.insert(0,str(script.parent))
import meter, recent

with TemporaryDirectory() as tmp:
    root=Path(tmp)
    folder=root/'private/sample'
    folder.mkdir(parents=True)
    assert meter.summary(folder)=={} and not list(folder.iterdir())
    identity=str(UUID(int=1))
    file=root/'sessions/2000/01/01'/('test-'+identity+'.jsonl')
    file.parent.mkdir(parents=True)
    def record(n,delta):
        def usage(k):
            return dict(input_tokens=k*10,cached_input_tokens=k*6,output_tokens=k,total_tokens=k*11)
        with file.open('a') as stream:
            print('{"type":"response_item","text":"discard-me"}',file=stream)
            print(json.dumps(dict(type='event_msg',payload=dict(type='token_count',info=dict(
                total_token_usage=usage(n),last_token_usage=usage(delta))))),file=stream)
    def go(action, ok=True, who=identity, name='owner'):
        p=subprocess.run([sys.executable,'-B',script,action,'sample','--agent',name],cwd=tmp,
            env=dict(HOME=tmp,CODEX_HOME=tmp,CODEX_THREAD_ID=who),capture_output=True)
        assert (p.returncode==0)==ok,(action,p.stderr)
        assert b'discard-me' not in p.stdout+p.stderr
    record(1,1)
    go('start')
    missing=dict(status='unavailable',provisional=True)
    assert meter.summary(folder)==dict(owner=missing)
    go('start',False)
    go('finish',False)
    record(2,1)
    go('finish',False,str(UUID(int=2)))
    go('finish')
    go('start',name='gap')
    record(4,1)
    go('finish',False,name='gap')
    go('start',name='pending')
    counters=folder/'counters'
    good=json.loads((counters/'owner.finish.json').read_text())
    anchor=(counters/'owner.start.json').read_bytes()
    # Valid-looking totals cannot erase a recorded gap, a withheld reading or a bad start.
    cases={
        'withheld':dict(good,status='unavailable'),
        'incomplete':{k:v for k,v in good.items() if k!='cached'},
        'noGapFlag':{k:v for k,v in good.items() if k!='gaps'},
        'missingStart':good,
        'badStart':good,
        'discontinuous':dict(good,gaps=2),
        'bool':dict(good,cached=True),
        'zero':dict(good,out=0,fresh=0,cached=0),
        'invalid':[],
        'partial':None,
    }
    for name, row in cases.items():
        if name!='missingStart':
            (counters/(name+'.start.json')).write_bytes(b'{}' if name=='badStart' else anchor)
        (counters/(name+'.finish.json')).write_text(json.dumps(row) if row is not None else '{')
    originals={p:p.read_bytes() for p in counters.iterdir()}
    readings=meter.summary(folder)
    assert readings['owner']==good and readings['gap']==readings['pending']==missing
    for name in cases:
        assert readings[name]==(dict(missing,gaps=2) if name=='discontinuous' else missing)
    assert not (folder/'implementation-usage.json').exists()
    assert originals=={p:p.read_bytes() for p in counters.iterdir()}
    assert recent.collect(root,10,30,['sample'])['trees']['sample']['usage']==readings
    assert not (folder/'implementation-usage.json').exists()
    go('collect')
    data=json.loads((folder/'implementation-usage.json').read_text())
    assert data==readings
    assert data['owner']==dict(out=1,cached=6,fresh=4,calls=1,gaps=0,provisional=True)
    assert data['gap']==dict(status='unavailable',provisional=True)
    assert all('discard-me' not in p.read_text() and identity not in p.read_text() for p in folder.rglob('*.json'))
    audit=recent.collect(root,10,30,['sample'])
    assert audit['trees']['sample']['usage']==data
    report='\n'.join(recent.report(audit))
    assert 'owner · 1 call · 4 uncached input · 6 cached input · 1 output · provisional' in report
    assert report.count('usage unavailable')==len(data)-1 and '0 calls' not in report
    assert 'discard-me' not in report and identity not in json.dumps(audit)
    go('collect',False)
    assert json.loads((folder/'implementation-usage.json').read_text())==readings
    (counters/'unsafe.finish.json').symlink_to(counters/'owner.finish.json')
    try:
        meter.summary(folder)
    except ValueError as exc:
        assert 'Linked counter' in str(exc)
    else:
        raise AssertionError('Linked counter was followed')
print('PASS read-only meter, CLI collection through audit display, gaps, malformed records and isolation')
