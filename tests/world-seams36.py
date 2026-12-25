"""Small authoring-only cut examples for the cross-register join."""
from copy import deepcopy
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from campaign.room_seams36 import review


def strip(x,y,w=3):
    return dict(cut=[x,x+w,y,y+3],frame=dict(level='sample',feet=5,north='up',
                extent=[w,3],residual=0,tolerance=3,pixelSize=[16,16],origin=[16*x,16*y]),
                parts=None,positions=None,absolute=False)


def main():
    sections=[strip(0,0,17),strip(17,0),strip(20,3),strip(0,4)]
    trial=review(sections)
    assert trial['summary']==dict(windows=5,positions=78,pairs=2,sides=6,betweenFits=3)
    assert not any(trial[k] for k in ('seams','permissions','landings','surveyed'))
    assert len({tuple(r) for r in trial['comparisons']})==6
    sections[1]['frame']['origin'][0]+=3
    assert review(sections)['maxSpread']==3
    inherited=strip(0,0)
    inherited['frame'].update(tolerance=4,residual=2.)
    assert review([inherited])['summary']['positions']==9
    invalid=[
      lambda s:s[0]['frame'].update(tolerance=4),
      lambda s:s.append(strip(0,0)), lambda s:s[1]['frame'].update(north='left'),
      lambda s:s[1]['frame'].update(level='unrelated'), lambda s:s[1]['frame'].update(residual=3.1),
      lambda s:s[1]['frame']['origin'].__setitem__(0,276), lambda s:s[1].update(parts=[]),
      lambda s:s[1].update(cut=[16,20,0,3]), lambda s:s[1].update(permissions=['move']),
      lambda s:s[1].update(positions=[]),lambda s:s[1]['frame'].update(feet=10)]
    for mutate in invalid:
        bad=deepcopy(sections)
        mutate(bad)
        try:
            review(bad)
        except ValueError:
            continue
        raise AssertionError('accepted an invalid map review')
    print('PASS oversized, adjacent, diagonal-only and gap cases, exact tolerance and',len(invalid),'refusals')


if __name__=='__main__':
    main()
