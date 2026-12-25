"""Use the independent private timing reader to check actual writer projections."""
from pathlib import Path
import json
import subprocess
import sys

here=Path(__file__).resolve()
root=here.parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import outcome_time_review as t
from outcome_timeline import measurement


def run():
    def read(path):
        t.private(path.parent,True)
        t.private(path)
        return path.read_text()
    parts=dict(base=read(t.BASE/'outcome-sources.json'),extension=read(t.FOLDER/'timing.json'),
               comparison=read(t.BASE/'outcome-time-review.json'),program=read(t.BASE/'outcome-program.json'),
               actors=read(t.BASE/'actor-cast-v1.json'),reading=t.encode(measurement()).decode())
    current=json.loads(parts['comparison'])
    earlier=json.loads(parts['extension'])['approved']
    idx=t.Comparisons(parts['comparison'].encode(),current['revision'])
    selection=[]
    expected=[]
    for row in json.loads(parts['base'])['times']:
        k=row['id']
        v=current['rows'].get(k,{})
        if v.get('kind') in ('held','alias'):
            continue
        item=dict(id=k,unit=row['unit'],region=row['region'])
        if v.get('kind')=='anchor':
            expected.append(dict(unit='anchor',ticks=None))
        elif v:
            if 'dice' in v:
                item['faces']=[v['sides']]*v['dice']
            faces=tuple(item.get('faces',[]))
            ticks=(v.get('value',sum(faces)+v.get('plus',0)))*v['scale']
            for d in [-1,0,1]:
                ref=idx.compare(k,row['region'],row['unit'],v['clock'],ticks+d,faces)
                assert ref['position']==d and not ref['permissions']
            expected.append(dict(unit=v['clock'],ticks=ticks))
        elif row['amount']:
            expected.append(dict(unit=row['amount']['clock'],ticks=row['amount']['ticks']))
        else:
            m=earlier[k]['measure']
            if 'number' in m:
                item['faces']=[m['sides']]*m['number']
            expected.append(dict(unit=m['clock'],ticks=m.get('constant',sum(item.get('faces',[])))*m['scale']))
        selection.append(item)
    assert len(expected)==len(selection)==129
    scope=dict(rows=selection,revision=current['revision'])
    test=here.with_name('outcome-clock-writers.cjs')
    trial=subprocess.run(['node',str(test)],input=t.encode(dict(parts=parts,scope=scope,expected=expected)),
                         capture_output=True,timeout=110)
    if trial.returncode:
        import re
        raise RuntimeError(re.findall(r'outcome-clock-writers.cjs:\d+',trial.stderr.decode())[:6])
    assert not trial.stderr
    stats=json.loads(trial.stdout)
    names={'traceChecks','refusals','contrasts','oneShotComparisons','tieChecks','calendarHolds',
           'numeric','symbolic','writers','legacyTicks','durations','permissions','liveCalls','journeyComparisons'}
    assert set(stats)==names and all(type(v) is int for v in stats.values())
    assert stats['durations']==102 and stats['symbolic']==27 and stats['numeric']==99
    assert stats['calendarHolds']==30 and stats['permissions']==stats['liveCalls']==0
    print(json.dumps(stats,sort_keys=True))


if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Assertions required')
    try:run()
    except Exception as e:
        tb=e.__traceback__
        while tb.tb_next:tb=tb.tb_next
        print(type(e).__name__,tb.tb_lineno,e.args[0] if type(e) is RuntimeError and type(e.args[0]) is list else '',file=sys.stderr)
        raise SystemExit(1) from None
