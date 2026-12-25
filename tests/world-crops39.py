"""Independent small examples for the desktop terrain review register."""
import sys
import json
from copy import deepcopy
from functools import lru_cache
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.room_seams36 import review as register
from campaign.room_crops39 import review, border_views


def section(x, y, w=3, h=3):
    return dict(cut=[x,x+w,y,y+h],frame=dict(level='sample', feet=5, north='up',
                extent=[w,h],residual=0,tolerance=3,pixelSize=[16,16],origin=[16*x,16*y]),
                parts=None,positions=None,absolute=False)


@lru_cache(maxsize=None)
def by_cell(cells):
    # Tiny masks allow independent brute-force search over subsets of the
    # original pieces. Count all east/south pairs broken by each split.
    if not cells:
        return (0, 0)
    ordered = sorted(cells)
    candidates = []
    for bits in range(1, 1 << len(cells), 2):
        block = {p for i,p in enumerate(ordered) if bits & (1 << i)}
        xs, ys = zip(*block)
        if (max(xs)-min(xs)+1)*(max(ys)-min(ys)+1) != len(block):
            continue
        rest = cells.difference(block)
        n, split = by_cell(rest)
        cuts = sum(abs(x-u)+abs(y-v) == 1 for x,y in block for u,v in rest)
        candidates.append((1+n, split+3*cuts))
    return min(candidates)


def verify(source):
    plan = review(source)
    owners = {}
    for i,crop in enumerate(plan['crops']):
        x,y = crop['first']
        w,h = crop['extent']
        for q in range(x,x+w):
            for r in range(y,y+h):
                assert (q,r) not in owners
                owners[q,r] = i
        for j in crop['windows']:
            tile = source['windows'][j]
            u,v = tile['first']
            a,b = tile['extent']
            assert all(owners[p,t] == i for p in range(u,u+a) for t in range(v,v+b))
    assert len(owners) == source['summary']['positions']
    assert not plan['permissions'] and all(plan[k] is None for k in ('terrain','chart','movement','arrival'))
    return plan


def sample():
    source = register([section(1,1,9),section(10,1),section(1,4,9)])
    plan = verify(source)
    borders = border_views(source,plan)
    assert not borders['held'] and len(borders['views'])==1
    assert borders['views'][0]['first']==[8,1] and borders['views'][0]['extent']==[4,3]
    return dict(register=source,plan=plan,borders=borders)


def main():
    if sys.argv[1:] == ['--sample']:
        print(json.dumps(sample()))
        return
    for mask in range(1,512):
        cells = frozenset((i%3, i//3) for i in range(9) if mask & (1<<i))
        source = register([section(3*x,3*y) for x,y in sorted(cells)])
        plan = verify(source)
        assert (len(plan['crops']), len(plan['separateSides'])) == by_cell(cells)
        assert not border_views(source,plan)['held']
        if mask == 495:
            assert plan['components'][0]['omitted'] == 9
    wide = verify(register([section(0,0,49)]))
    assert len(wide['crops']) == 1 and len(wide['crops'][0]['windows']) == 4
    # The two rectangular options for this L have different boundary lengths.
    source = register([section(1,1,9),section(10,1),section(1,4,9)])
    plan = verify(source)
    assert len(plan['crops']) == 2 and len(plan['separateSides']) == 3
    assert plan['components'][0]['omitted'] == 9
    short = register([section(0,0),section(2,3)])
    narrow = border_views(short,verify(short))
    assert len(narrow['held']) == 1 and not narrow['views']
    shifted = deepcopy(plan)
    shifted['crops'][0]['first'][0] += 1
    try:
        border_views(source,shifted)
    except ValueError:
        pass
    else:
        raise AssertionError('accepted a stale border')
    invalid = [lambda s:s['comparisons'].pop(), lambda s:s['comparisons'].append(s['comparisons'][0]),
               lambda s:s['comparisons'].__setitem__(0, s['comparisons'][0][3:]+s['comparisons'][0][:3]), lambda s:s.update(surveyed=True),
               lambda s:s.update(permissions=['move']), lambda s:s.update(seams=['bridge']),
               lambda s:s.update(landings=['exit']), lambda s:s['summary'].update(positions=0),
               lambda s:s['windows'][0].update(first=[10,1]), lambda s:s['windows'][1].update(extent=[3,True]),
               lambda s:s['sections'][1]['frame'].update(level='another'), lambda s:s.update(maxSpread=3.1)]
    for case,mutate in enumerate(invalid):
        bad = deepcopy(source)
        mutate(bad)
        try:
            review(bad)
        except ValueError:
            continue
        raise AssertionError('accepted a malformed scope ' + str(case))
    print('PASS 511 nonempty masks including holes, gaps and corners. Independent counts and boundary costs.')
    print('PASS sub-minimum contact held, altered border refused, all full-width shared sides identified.')
    print('PASS unequal L, four-window strip, unchanged indices and', len(invalid), 'refusals.')


if __name__ == '__main__':
    main()
