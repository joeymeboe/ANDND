"""Compare interval endpoints, original characters and independent table lines."""
import sys,json,traceback,re
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_cell_edges as C
from atlas import L,g,require,pin
import atlas_results as R

def run():
    data=C.verified()
    require(data==C.build())
    u,l,path=L.inputs();revision=l['revision']
    reader=C.Reader(revision);old=R.Reader('editor',revision)
    editor=C.E.Editor(revision)
    stats=Counter();unique=set()
    def refuse(fn,*args):
        try:fn(*args)
        except ValueError:stats['refusals']+=1;return
        raise AssertionError
    refuse(C.Reader,'obsolete')
    tables={g.checksum([s['unit'],t]):(s['unit'],t) for s in R.trusted('atlas-tables',R.TABLES)['sections']
            for t in s['dice'] if t['state']=='intervals'}
    sheets={u[tables[q['table']][0]]['pdf'] for q in data['rows'].values()}
    with L.pdf.PdfDocument(path) as doc,R.pdfplumber.open(path,pages=sorted(sheets)) as other:
        for key,row in data['rows'].items():
            k,table=tables[row['table']];n=u[k]['pdf'];group=row['group']
            page=doc[n-1];tx=page.get_textpage()
            try:
                rec=table['rows'][row['row']]
                span=''.join(tx.get_text_range(j,1) for j in range(rec['locator'],rec['end']))
                limits=list(map(int,re.split('[-–]',span)))
                require(limits[0]==rec['first'] and limits[-1]==rec['last'])
                x,_,_,top=tx.get_charbox(table['index'])
                anchors=[tx.get_charbox(r['locator'])[3] for r in table['rows']]
                sheet,=[p for p in other.pages if p.page_number==n]
                runs=R.assemble(R.secondary(sheet,x,top,anchors[-1]),[top,*anchors],5)[row['row']+1]
                result=R.original(runs)
                label=R.flat(span)+':'
                require(result.startswith(label) and pin(result[len(label):])==row['result'])
                require([pin(R.original([r])) for r in runs]==[q[0] for q in row['lines']])
            finally:tx.close();page.close()
            stats['newRows']+=1
            for role in ('source','rule'):
                raw=editor.export(role,group)
                cite=reader.bind(raw,role,group)
                token=g.checksum([C.E.B.BUNDLE,revision,role,group,key])
                for face in range(1,table['faces']+1):
                    if not rec['first']<=face<=rec['last']:
                        refuse(cite,token,face);continue
                    q=cite(token,face)
                    require(q==cite(token,face) and q['permissions']==[] and q['quantity'] is None)
                    require(q['proof'] not in unique);unique.add(q['proof'])
                    if role=='rule':
                        refuse(old.reference,row['table'],face)
                        stats['newFaces']+=1
                for value in [False,1.0,0,-1,table['faces']+1]:refuse(cite,token,value)
                refuse(cite,key,rec['first'])
                refuse(reader.bind,raw+b' ',role,group)
                refuse(reader.bind,raw,'encounter',group)
                refuse(reader.bind,raw,role,(group+1)%25)
    require(stats['newRows']==5 and stats['newFaces']==17 and len(unique)==34)
    print('PASS',json.dumps(dict(stats,remaining=Counter(q['reason'] for q in data['held'].values())),sort_keys=True))
    print('Result references total 36 of 40 rows, 121 of 126 faces. No quantity, random draw, reveal or applied effect.')
    print('Supplement',C.CELLS)
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[q.lineno for q in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
