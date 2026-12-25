"""Public fixtures, no private panels."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from campaign.room_tiles import register, spans
from campaign.source_geometry import Frame

for n in range(3, 513):
    chunks = list(spans(n))
    assert all(3 <= b-a <= 16 for a,b in chunks)
    assert [i for a,b in chunks for i in range(a,b)] == list(range(n))

size = (37, 19)
w,h = size
frame = Frame('deck', (1200, 650), [5+32*i for i in range(w+1)], [7+32*j for j in range(h+1)], 'left', 5, 2)
refs = [(128,20),(96,15)]
first = register(frame,refs,size,'deck')
assert not first['surveyed'] and not first['seams']
assert len(first['parts']) == 6
rows = [''.join('#' if (x,y) in {(15,15),(30,16)} else '~' if x==16 else 'l' if x==32 and y%2 else '.'
                 for x in range(w)) for y in range(h)]
r = register(frame,refs,size,'deck',rows)
lookup = {}
for tile in r['parts']:
    x,y=tile['first']
    assert frame.grid(*tile['source_origin'])==(x,y)
    for j,line in enumerate(tile['rows']):
        for i,terrain in enumerate(line):
            p=x+i,y+j
            assert p not in lookup and rows[p[1]][p[0]]==terrain
            lookup[p]=tile['tile']
assert len(lookup)==w*h

def open_cell(p):
    return p in lookup and rows[p[1]][p[0]] in '.~'

expected=set()
for q,row in lookup:
    a=(q,row)
    for dx in (-1,0,1):
        for dy in (-1,0,1):
            b=(q+dx,row+dy)
            if all(map(open_cell,[a,b,(q,b[1]),(b[0],row)])) and lookup[a]!=lookup[b]:
                expected.add((a,b,10 if rows[b[1]][b[0]]=='~' else 5))
actual={(tuple(x['start']),tuple(x['end']),x['baseFeet']) for x in r['seams']}
assert expected==actual and len(actual)==len(r['seams'])
for ref,terrain in [([(128,20),(84,15)],rows),(refs,rows[:2])]:
    try:
        register(frame,ref,size,'deck',terrain)
    except ValueError:
        pass
    else:
        raise AssertionError('unsafe geometry accepted')
print('PASS all side lengths 3–512, 37×19 split into six disjoint windows,', len(actual), 'directed seams, rough terrain and blocked corner costs')
print('PASS unsurveyed tile register has no implied traversal. Bad scale and incomplete occupancy rejected.')
