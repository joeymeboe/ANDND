"""Generate original digital tiles, a native key and an independent ledger."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from reportlab.pdfgen.canvas import Canvas


def key(kind,*args):
    payload=json.dumps(args,separators=(',',':')).encode()
    return kind+'-'+sha256(payload).hexdigest()[:16]


def make(path):
    path.mkdir(parents=True,exist_ok=False)
    c=Canvas(str(path/'map.pdf'),pagesize=(320,240),invariant=True)
    c.setFillColorRGB(.05,.05,.05)
    c.rect(0,0,320,240,fill=True,stroke=False)
    cells=set()
    for r in range(4,11):
        for col in range(3,12):
            if (r,col) in [(4,3),(4,11),(10,11),(10,3),(9,10),(6,7)]:
                continue
            cells.add((1,r,15-col))
            c.setFillColorRGB(.75,.55+(r%2)/20,.35+(col%2)/20)
            c.rect(20*col,240-20*(r+1),20,20,fill=True,stroke=False)
    c.setFont('Helvetica',8)
    c.setFillColorRGB(.98,.98,.98)
    c.drawString(8,225,'Floor 1     Elevation 0 ft     North up     1 square = 5 ft')
    c.setFont('Helvetica',5)
    c.drawString(82,240-20*6+6,'Start')
    c.drawString(188,240-20*9+6,'A1')
    c.save()
    (path/'notes.md').write_text('Floor s1p1\nRoom A1: A rug. Take the rug.\n')
    addr=lambda p: ','.join(map(str,p))
    edges=[addr(a)+'/'+addr(b)+'@5#' for a in sorted(cells) for b in sorted(cells)
           if abs(a[1]-b[1])+abs(a[2]-b[2])==1]
    line=key('line','s2',1,None,1)
    rug=key('rug',key('claim',line,0),0)
    take=key('act',key('claim',line,1))
    empty=dict(visible=[],markers=[])
    states={'entry':dict(visible=[rug],markers=[]),'approach-'+take:dict(visible=[rug],markers=[take]),
            'after-'+take:empty,'reload-'+take:empty,'return':empty}
    reference=dict(cells=sorted(map(addr,cells)),edges=edges,props=['s1p1/A1/rug/'+rug],
                   actions=[take+'/'+rug],encounters=[],states=states)
    (path/'reference.json').write_text(json.dumps(reference))
    jobs=[dict(id='digital',files=['map.pdf','notes.md'],reference='reference.json',disposable=True)]
    (path/'batch.json').write_text(json.dumps(dict(version=1,jobs=jobs)))


if __name__=='__main__':
    make(Path(sys.argv[1]))
