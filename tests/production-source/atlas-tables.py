"""Cross-check candidate interval lookup against the second text view."""
from pathlib import Path
import re,sys,json
from collections import Counter
from hashlib import sha256
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_tables as t
from atlas import g,L,require,publish

def verify():
    data=t.build()
    allowed,layout,path=L.inputs()
    total=Counter()
    expected={(k,m.start()) for k,u in allowed.items()
              for m in re.finditer(r'(?<!\w)DC\s?[0-9]{1,2}(?!\w)',u['text'])}
    seen=set()
    with L.pdf.PdfDocument(path) as book:
        for s in data['sections']:
            k=s['unit']; u=allowed[k]
            page=book[u['pdf']-1]
            text=page.get_textpage()
            try:
                def word(i,j):
                    return ''.join(text.get_text_range(n,1) for n in range(i,j))
                for level in s['difficulties']:
                    expected.remove((k,level['offset']))
                    old=u['text'][level['offset']:level['end']]
                    require(int(old[2:].strip())==level['dc'])
                    key='cited' if level['reference'] else 'extra'
                    if level['indices']:
                        actual=''.join(text.get_text_range(i,1) for i in level['indices'])
                        require(actual==''.join(old.split()))
                    else:
                        require(key=='extra')
                    total[key]+=1
                for d in s['dice']:
                    if d['state']=='withheld':
                        total['withheldDiceMentions']+=1
                        try:t.values(d,1)
                        except ValueError:total['refusals']+=1
                        else:raise AssertionError
                        continue
                    total['tables']+=1
                    require(d['separate'] and d['start'] and d['unique'])
                    n=d['faces']
                    require(word(d['index'],d['index']+1+len(str(n))).lower()=='d'+str(n))
                    sequence=[]
                    for r in d['rows']:
                        i,j=r['locator'],r['end']
                        require((k,i) not in seen)
                        seen.add((k,i))
                        digits=[int(x) for x in re.split('[-–]',word(i,j))]
                        require(len(digits) in (1,2))
                        require((digits[0],digits[-1])==(r['first'],r['last']))
                        require(r['contrast']>=10 and j>i>d['index'])
                        sequence.extend([i]*(digits[-1]-digits[0]+1))
                        total['ranges']+=1
                    require(len(sequence)==n)
                    for roll,locator in enumerate(sequence,1):
                        require(t.values(d,roll)==locator)
                        total['faces']+=1
                    for roll in [-1,0,n+1,True,1.0,'1',None]:
                        try:t.values(d,roll)
                        except ValueError:total['refusals']+=1
                        else:raise AssertionError
            finally:
                text.close()
                page.close()
    require(not expected and total['tables']==7 and total['extra']==33 and total['cited']==150)
    require(total['tables']+total['withheldDiceMentions']==48)
    require(not data['permissions'])
    publish('atlas-tables',data)
    print('PASS',json.dumps(total,sort_keys=True),'No outcomes, rolls or approvals.')
if __name__=='__main__':
    try:verify()
    except Exception as exc:
        import traceback
        print('STOP',type(exc).__name__,[(f.name,f.lineno) for f in traceback.extract_tb(exc.__traceback__)])
        sys.exit(1)
