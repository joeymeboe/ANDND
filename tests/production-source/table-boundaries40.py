from pathlib import Path
import sys,traceback,re
from collections import Counter
sys.path[:0]=[str(Path(__file__).resolve().parents[2]/'campaign/production-source')]
import table_boundaries40 as X
from atlas import require,L,g
def run():
    d=X.verified()
    require(X.build()==d)
    roster=X.tables();prev=X.C.verified()
    units,l,path=L.inputs()
    book=X.Reader(l['revision']);editor=X.K.Editor(l['revision'])
    groups={k:int(i) for i,r in X.C.E.B.verified()['groups'].items() for k in r['units']}
    results=set();counts=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:counts['refused']+=1;return
        raise AssertionError
    # Independently recover each replacement's interval and ensure the
    # repeated number is inside the earlier result, never a new label.
    with L.pdf.PdfDocument(path)as doc:
        for key,row in d['rows'].items():
            uid,t=roster[row['table']];p=doc[units[uid]['pdf']-1];tx=p.get_textpage()
            try:
                original=t['rows'][row['index']]
                a=row['locator'];b=row['lines'][0]['offsets'][1]
                s=''.join(chr(L.raw.FPDFText_GetUnicode(tx,i))for i in range(a,b))
                m=re.match(r'(\d+)(?:[-–](\d+))?',s)
                require(int(m[1])==original['first'] and int(m[2]or m[1])==original['last'])
                if a!=original['locator']:
                    earlier,=[z for z in d['rows'].values()if z['after']==a and z['table']==row['table']]
                    require(earlier['supersedes'] and s[m.end()]==':' and earlier['bounds'][-1]+1==int(m[1]))
                    require(earlier['lines'][1]['offsets'][0]==original['locator'] and len(earlier['lines'])==3)
                    require(tx.get_charbox(original['locator'])[0]>tx.get_charbox(a)[0]+5)
                    counts['corrected']+=1
                counts['replaced'if key in prev['rows']else 'added']+=1
            finally:tx.close();p.close()
    for table,(uid,t) in roster.items():
        group=groups[uid];counts['rows']+=len(t['rows']);counts['faces']+=t['faces']
        for role in ('source','rule'):
            raw=editor.export(role,group)
            cite,accept=book.bind(role,group,raw)
            for face in range(1,t['faces']+1):
                expected=cite(table,face);accept(table,face,expected)
                require(expected['proof']not in results and expected['writer'] is expected['quantity'] is expected['effect'] is None)
                results.add(expected['proof'])
                deny(accept,table,face,dict(expected,permissions=['read']))
                if face>1:deny(accept,table,face,cite(table,face-1))
            for bad in [0,True,1.0,t['faces']+1]:deny(cite,table,bad)
            deny(book.bind,role,group,raw+b' ')
            deny(book.bind,'story',group,raw)
            for key,r in d['rows'].items():
                if r['table']!=table or not r['supersedes']:continue
                token=g.checksum([X.C.E.B.BUNDLE,l['revision'],role,group,key])
                deny(accept,table,r['bounds'][0],editor.cell(raw,role,group,token,r['bounds'][0]))
    require(len(results)==252 and counts['added']==4 and counts['replaced']==counts['corrected']==1)
    print('PASS',X.DIGEST,dict(counts),'seven tables, both roles. No random draw, quantity grants, disclosure or result activation.')
if __name__=='__main__':
    try:run()
    except Exception as err:
        print('FAIL',type(err).__name__,[(s.name,s.lineno)for s in traceback.extract_tb(err.__traceback__)])
        sys.exit(1)
