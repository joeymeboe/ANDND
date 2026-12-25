"""Artificial cross-sheet registration controls."""
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.mapmaking.atlas63.register import align


def sheet(name, rows, rotation=None, **marks):
    return dict(id=name, rows=rows, rotation=rotation, marks=marks, height=None)


def check():
    source = ['....###', '..#####', '..#..##', '.....##', '##...##', '##.####']
    # Clockwise copy with a row of padding above and two columns to the left.
    copy = ['########'] + ['##'+''.join(col) for col in zip(*source[::-1])]
    a = sheet('a', source, stairs=[1, 1])
    b = sheet('b', copy, stairs=[1, 1])
    result = align([a, b])
    json.dumps(result, allow_nan=False)
    assert not result['holds'] and result['rotations'] == {'a': 0, 'b': 270}, result
    assert result['evidence']['relativeOnly']
    key, = result['marks']['a']
    r, c = result['marks']['a'][key]
    assert result['marks']['b'][key] == [1+c, 2+len(source)-1-r]
    assert 'stairs' in a['marks']
    square = ['....']*4
    sym = sheet('s', square)
    other = sheet('t', square)
    assert align([sym, other])['holds']
    assert align([a, sheet('c', ['####']*4)])['holds']
    assert align([a, sym])['holds']
    s = sheet('s', square, 90, post=[0, 0], oak=[0, 1])
    t = sheet('t', square, post=[0, 3], oak=[1, 3])
    u = sheet('u', ['..'], 0, oak=[0, 0])
    chain = align([u, t, s])
    assert not chain['holds'] and chain['rotations'] == {'s': 90, 't': 0, 'u': 0}, chain
    assert all(e['method'] == 'marks' for e in chain['evidence']['links'])
    t['marks']['oak'] = [3, 3]
    assert align([s, t])['holds']
    print('rotated and padded footprint, original witnesses, named chain and 4 holds passed')


if __name__ == '__main__':
    check()
