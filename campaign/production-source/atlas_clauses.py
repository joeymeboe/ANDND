"""Source review workbench. Select exact clause spans for comparison, never gameplay."""
from collections import defaultdict
import re
from atlas import g,require,get,trusted,L,pin
CLAIMS='285972d937fe1ea55583ae4af0838eb8cc49c92898a90c87755f7692d658c6a0'
OPERATOR={'positive':'if','exception':'unless','termination':'until','necessary':'only when'}
INTERIOR=re.compile(r'\b(?:otherwise|if|until|unless|provided|except|only when|however|instead|but)\b',re.I)
END=re.compile(r'\b(?:ending|ends?|conclusion|epilogue|finale|escape|triumph|defeat|survive|victory|death|dies?|destroyed|permanent(?:ly)?|returns?|recovered|revived|restored)\b',re.I)

def split(text,start,marker,stop):
    left=marker['offset']-start
    right=marker['end']-start
    mode=marker['mode']
    if mode not in OPERATOR:return None,'missing-antecedent'
    if not (text.endswith('.') and 12<len(text)<=390):return None,'boundaries'
    if not text[0].isupper() or re.search(r'[\[\]{};\ufffd]|\b[A-Z]{4,}\b|[0-9]\.$',text):
        return None,'layout'
    if INTERIOR.search(text[:left]) or INTERIOR.search(text[right:]):return None,'compound'
    if left==0:
        if text.count(',')!=1:return None,'separator'
        i=text.index(',')
        parts=[(right,i),(i+1,len(text)-1)]
    else:
        if ',' in text[:left].strip().rstrip(',') or ',' in text[right:]:
            return None,'separator'
        parts=[(right,len(text)-1),(0,left)]
    segments=[]
    for a,b in parts:
        while a<b and text[a].isspace():a+=1
        while b>a and text[b-1] in ', ':b-=1
        component=text[a:b]
        if len(component.split())<2 or component.count('(')!=component.count(')'):
            return None,'incomplete'
        if len(re.findall(r'\b(?:and|or)\b',component,re.I))>0:
            return None,'compound'
        require(start<=start+a<start+b<=stop)
        segments.append([start+a,start+b])
    return segments,None

def assemble():
    units,layout,path=L.inputs()
    claims=trusted('atlas-claims',CLAIMS)
    markers=defaultdict(list)
    for m in claims['markers']:markers[m['unit']].append(m)
    branches=[];exceptions=[];terminals=[]
    pages={r['unit']:r for r in layout['units']}
    with L.pdf.PdfDocument(path) as doc:
        for k,u in units.items():
            body=u['text']; meta=pages[k]
            candidates=[]
            for m in markers[k]:
                if m['kind']!='condition':continue
                start,stop=m['span']; sentence=body[start:stop]
                require(m['location'] and m['sentence']==pin(sentence))
                spans,reason=split(sentence,start,m,stop)
                if reason:
                    exceptions.append(dict(marker=m['id'],reason=reason))
                else:candidates.append((m,spans))
            if candidates:
                page=doc[u['pdf']-1];text=page.get_textpage()
                try:
                    bounded=text.get_text_bounded()
                    require(pin(bounded)==meta['comparison'])
                    glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
                    locate=L.correspondence(body,bounded,glyphs,meta['disagreements'])
                    for m,spans in candidates:
                        boxes=[]
                        for left,right in spans:
                            ids=locate(left,right)
                            area=L.boxes(page,text,ids)
                            if not area or len(area)>12:break
                            # Reject discontinuities that can combine columns.
                            if any(not -3<=n[1]-p[1]<=22 or abs(p[0]-n[0])>237 for p,n in zip(area,area[1:])):break
                            boxes.append(dict(span=[left,right],lines=area,hash=pin(body[left:right])))
                        if len(boxes)!=2:
                            exceptions.append(dict(marker=m['id'],reason='alignment'))
                            continue
                        key=m['id']
                        a,b=m['span']
                        involved=[x['id'] for x in markers[k] if a<=x['offset']<b and x!=m]
                        branches.append(dict(marker=key,unit=k,operator=OPERATOR[m['mode']],when=boxes[0],
                                             consequence=boxes[1],neighbors=involved,tests=m['related'],
                                             permission='compare-only'))
                finally:
                    text.close()
                    page.close()
            # A word suggesting an end can occur inside a recoverable scene.
            # Track whole candidate sentences independently of the marker list.
            if 'story.ending' in u['flags']:
                for s in re.finditer(r'[^.!?]+[.!?]|[^.!?]+$',body):
                    cues=list(END.finditer(s[0]))
                    if not cues:continue
                    terminals.append(dict(unit=k,span=[s.start(),s.end()],hash=pin(s[0]),
                        offsets=[s.start()+c.start() for c in cues],markers=[m['id'] for m in markers[k]
                        if s.start()<=m['offset']<s.end()],state='review-outcome-scope',permission='withheld'))
    return dict(revision=claims['revision'],parent=CLAIMS,authority='authoring-only',permissions=[],
                branches=branches,exceptions=exceptions,terminals=terminals)

def compare(branch,condition):
    # Only a query for a human author comparing the two sides of an explicit
    # source construction. Never apply the effect or presume a missing value.
    require(branch['permission']=='compare-only')
    require(condition is None or type(condition) is bool)
    op=branch['operator']
    require(op in OPERATOR.values())
    if condition is None:return 'pending'
    if op=='if':return 'inspect-result' if condition else 'inspect-absence'
    if op=='unless':return 'inspect-exception' if condition else 'inspect-result'
    if op=='until':return 'inspect-expiry' if condition else 'inspect-continuation'
    return 'inspect-additional-requirements' if condition else 'inspect-exclusion'
