"""Reopen row results with independent printed intervals and cell token checks."""
from pathlib import Path
from collections import Counter
import sys,re,json
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_results as R
from atlas_results import g,L,require
totals=Counter()
def deny(fn,*args):
    try:fn(*args)
    except ValueError:totals['refusals']+=1;return
    raise AssertionError

def check():
    book=R.read()
    require(book==R.build() and not book['permissions'])
    rev=book['revision']
    deny(R.Reader,'map',rev);deny(R.Reader,'editor','wrong')
    view=R.Reader('editor',rev)
    deny(view.reference,'absent',1)
    units,_,path=L.inputs()
    with L.pdf.PdfDocument(path) as doc:
        for s in R.trusted('atlas-tables',R.TABLES)['sections']:
            for d in s['dice']:
                if d['state']!='intervals':continue
                key=g.checksum([s['unit'],d])
                entry=book['tables'][key]
                totals['tables']+=1
                page=doc[units[s['unit']]['pdf']-1];tx=page.get_textpage()
                try:
                    def words(a,b):return ''.join(tx.get_text_range(i,1) for i in range(a,b))
                    seq=[]
                    for row,cell in zip(d['rows'],entry['rows'],strict=True):
                        require(cell['interval']==g.checksum(row))
                        ns=[int(v) for v in re.split('[-–]',words(row['locator'],row['end']))]
                        seq.extend([cell]*int(ns[-1]-ns[0]+1))
                        if cell['problems']:
                            require(not cell['result'] and not cell['count'] and not cell['spans'])
                            totals['heldRows']+=1;continue
                        pieces=[]
                        for a,b,p,refs in cell['spans']:
                            surface=words(a,b)
                            require(R.pin(surface)==p)
                            pieces.append(surface)
                        surface=' '.join(pieces).strip()
                        require(cell['result']==R.pin(surface))
                        if cell['optical']:totals['opticalRows']+=1
                        totals['matchedRows']+=1
                        if cell['count']:
                            require(cell['optical'] and cell['confirmation']['score']>=80 and cell['confirmation']['agrees'])
                            first,*rest=surface.split()
                            dice=list(map(int,first.split('d')))
                            require(dice+[int(rest[1]) if rest[0]=='+' else 0]==cell['count'])
                            totals['quantities']+=1
                    require(len(seq)==d['faces'])
                    for face,c in enumerate(seq,1):
                        if not c['result']:
                            deny(view.reference,key,face);totals['heldFaces']+=1;continue
                        ticket=view.reference(key,face)
                        require(ticket['reference']==c['result'] and not ticket['permissions'])
                        totals['matchedFaces']+=1
                        if c['count']:
                            n,s,bonus=c['count']
                            for f in range(1,s+1):
                                got=view.quantity(ticket,[f]*n)
                                require(got['comparison']==n*f+bonus and not got['permissions'])
                                totals['evaluations']+=1
                            for bad in [[],[1]*(n+1),[True]*n,[0]*n,[s+1]*n,[1.0]*n]:
                                deny(view.quantity,ticket,bad)
                            for part in [dict(face=face+1),dict(quantity=1),dict(receipt=''),dict(permissions=['act'])]:
                                deny(view.quantity,{**ticket,**part},[1]*n)
                        else:deny(view.quantity,ticket,[1])
                    for f in [False,1.0,0,len(seq)+1]:deny(view.reference,key,f)
                finally:tx.close();page.close()
    require(totals['matchedRows']==31 and totals['heldRows']==9 and totals['quantities']==3)
    require(totals['matchedFaces']+totals['heldFaces']==126)
    for bad in ['2d6 + 3 or less','1d6-2','2d6 each','3d6 / 2','1d6 + 1d4','d6 flame','1d6 + 7 + 9','1d6 x 4']:
        require(R.formula(bad) is None)
    require(R.formula('2d6 + 3 bells')==[2,6,3])
    print('PASS independent table result comparison',json.dumps(totals,sort_keys=True))
    print('No narrative, spawn, roll, movement or reveal permissions. Numeric intervals alone remain insufficient.')
if __name__=='__main__':
    try:check()
    except Exception as e:
        print('Private result check failed',type(e).__name__)
        sys.exit(1)
