"""Public synthetic checks for a bounded strategic sample, never a playable map."""
from copy import deepcopy
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.room_strips37 import survey


def main():
    xs=list(range(20,141,20))
    ys=[18,40,60,80,100,120,142]
    fixture=dict(level='sample',dimensions=[160,160],cols=xs,rows=ys,
                 north='right',feet=20,controls=[[40,120,80],[40,120,80]])
    before=deepcopy(fixture)
    result=survey(**fixture)
    assert result['summary']['trials']==100
    assert result['summary']['maximal']==1 and result['selected']['cut']==[1,5,1,5]
    assert result['summary']['assigned']==16 and not result['whole']
    assert all(w['passes'] for w in result['selected']['witnesses'])
    assert not any(result[k] for k in ('seams','permissions','surveyed','elevation'))
    assert fixture==before
    # A local endpoint estimate can pass while neither neighbor is supported.
    spoiled=survey(**dict(fixture,rows=[12,40,60,80,100,120,148]))
    assert spoiled['summary']['passing'] and not spoiled['summary']['supported']
    assert spoiled['selected'] is None
    none=survey(**dict(fixture,controls=[[40,120,80],[40,120,160]]))
    assert not none['summary']['passing'] and none['selected'] is None
    # A room-sized claim, newly fitting whole, edited marks and absent or
    # unbracketed controls cannot be passed as a strategic-only supplement.
    bad=[dict(feet=5),dict(feet=10),dict(rows=xs),dict(north=None),dict(dimensions=[150,120]),
         dict(cols=xs[:4]),dict(cols=xs[:-1]+[110]),dict(cols=xs[:-1]+[140.]),
         dict(controls=[[40,120,80]]),dict(controls=[[10,90,80],[40,120,80]]),
         dict(controls=[[40,120,80],[120,40,80]])]
    for patch in bad:
        try:
            survey(**dict(fixture,**patch))
        except ValueError:
            continue
        raise AssertionError('invalid strategic comparison accepted')
    print('PASS all 100 synthetic rectangles, supported and failed holdouts, unchanged inputs and',len(bad),'refusals')


if __name__=='__main__':
    main()
