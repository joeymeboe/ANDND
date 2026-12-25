"""Printed saving-throw branches on the eight outstanding regional checks.
A local citation cannot activate a consequence or resolve a continuation.
"""
import re
from PIL import ImageOps
from atlas import require,g,L,pin,trusted
from atlas_rulebook import bound
import atlas_ocr as X
import atlas_verdict_views as R
from visual_review import raster,poppler
V=R.V
S=V.resolution
NAME='save-lines40'
INPUTS=[S.RESOLUTIONS,S.REGIONS,S.BRANCHBOOK,V.outcomes.SPECIAL,R.W.D.F.FAILURE,
        X.ENGINE,X.MODEL,X.LEPT,X.INVENTORY,S.LEXICON,S.REVIEW]
def pending():
    known={v['decision']for v in trusted('actor-specials-v1',V.outcomes.SPECIAL)['cases']}
    left=set(S.verified()['held'])-known-set(R.W.D.F.verified()['rows'])
    data=trusted('regions-v2',S.REGIONS)
    rows=[r for r in data['tests']if r['id'] in left]
    require(len(rows)==len(left)==8)
    return rows

def compare_line(api,items,line,image,scale,dx,dy):
    def rect(w):
        return [round((t/3+(dx if j%2==0 else dy))*scale)for j,t in enumerate(w[:4])]
    x,y,r,s=rect([min(w[0]for w in line),min(w[1]for w in line),max(w[2]for w in line),max(w[3]for w in line)])
    crop=[x-5,y-4,r+5,s+4]
    require(0<=x-5<r+5<=image.width and 0<=y-4<s+4<=image.height)
    patch=ImageOps.expand(image.crop(crop),border=18,fill=255)
    result=X.words(*api,patch,scale,7)
    require(not result.get('discarded'))
    # Check the indexed run at its own physical position. OCR may merge
    # neighboring tokens. Preserve every nonspace glyph in order.
    a,b,c,d=rect([min(w[0]for w in items),min(w[1]for w in items),max(w[2]for w in items),max(w[3]for w in items)])
    start=a-x+23;end=c-x+23
    hits=[w for w in result['words'] if 2*start<=w[0]+w[2]<=2*end]
    require(hits and all(w[0]<w[2]and 2*(b-y+22)<=w[1]+w[3]<=2*(d-y+22) for w in hits))
    require(abs(hits[0][0]-start)<=10 and abs(hits[-1][2]-end)<=10)
    actual=''.join(w[5] for w in hits).replace(' ','')
    require(actual==''.join(w[5]for w in items))
    return dict(render=g.checksum(result),crop=crop,proof=g.checksum(hits),confidence=min(w[4]for w in hits))

def quantify(raw):
    m=re.fullmatch(r'(?:(\d{1,2}) \(([1-9]\d?)d(4|6|8|10|12|20)\)|([1-9]\d?)d(4|6|8|10|12|20)) ([a-z]+) damage',raw)
    require(m and m[6] in S.E.TYPES)
    n,d=int(m[2] or m[4]),int(m[3] or m[5])
    require(n<=20 and (not m[1] or int(m[1])==n*(d+1)//2))
    return dict(number=n,sides=d,mean=int(m[1])if m[1]else None,category=m[6])

def branch(text,option,modified):
    m=re.match(r'must (succeed on a|make a) DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw',text)
    require(m and option==dict(kind='save',ability=m[3][:3].lower(),dc=int(m[2])))
    effect=text[m.end():]
    if modified:
        qualifier=re.match(r', with disadvantage if it is [\w ]+, taking ',effect)
        require(qualifier)
        condition=pin(qualifier[0])
        effect=', taking '+effect[qualifier.end():]
    else:condition=None
    if effect.startswith(', taking '):
        raw,tail=effect[9:].split(' on a failed save, or half ')
        require(tail in ('as much damage on a successful one.','damage on a successful one.'))
        return dict(mode='quantity',quantity=quantify(raw),divisors=[1,2],modifier=condition)
    require(not condition)
    if m[1]=='succeed on a' and effect.startswith(' or take '):
        raw,sep,after=effect[9:-1].partition(' from ')
        require(effect.endswith('.') and (not sep or re.fullmatch(r'the [a-z]+ [a-z]+',after)))
        return dict(mode='quantity',quantity=quantify(raw),divisors=[1,None],modifier=None)
    if re.fullmatch(r' or fall to the [a-z]+ of the [a-z]+, [1-9],\d{3} feet [a-z]+\.',effect):
        return dict(mode='vertical-reference',destination=None)
    length=re.fullmatch(r' or fall into a [a-z]+ that [a-z]+ for (\d+)d(\d+) \+ (\d+) hours, during which [a-z]+ the creature is incapacitated and has a speed of 0 feet\.',effect)
    if length:
        n,d,plus=map(int,length.groups())
        require(1<=n<=20 and d in (4,6,8,10,12,20))
        return dict(mode='duration',domain='hours',number=n,sides=d,add=plus,elapsed=None)
    if re.fullmatch(r' or be [a-z]+ with [a-z]+-[a-z]+ [a-z]+',effect):
        return dict(mode='external-reference',external=None)
    if re.fullmatch(r'\. On a failed save, a target is [a-z]+ for 1 minute\.',effect):
        return dict(mode='duration',domain='minutes',number=0,sides=0,add=1,elapsed=None)
    raise ValueError

def build():
    units,l,path=L.inputs();book=S.read();index=S.lexicon(units,l);scans=X.readings(units,l)
    sources={q['id']:q for q in trusted('atlas',S.ATLAS)['rules']}
    entries=R.joins()
    require(g.checksum(entries)==R.INDEX)
    rows={}
    api=X.engine()
    try:
        with L.pdf.PdfDocument(path)as doc:
            for t in pending():
                k=t['unit'];uid=t['id'];q=units[k];s=q['text'];a=t['offset'];b=t['end']
                require(t['state']=='bounded' and all(t[key]==value for key,value in sources[uid].items() if key!='evidence'))
                prior=book['rows'][uid]
                require(prior['record']==t['record'] and prior['unit']==k and prior['saving'] and not prior['formula'])
                words=scans[k]['layers'][0]['words']
                e=s.find('.',b)+1
                if e==b+1:e=s.find('.',e)+1
                basis=[w[6]for w in index[k]['spans']if a<=w[0]<e and w[5]=='optical']
                lo=min(basis)-5;hi=max(basis)+1
                require(lo>=0 and basis==sorted(set(basis)))
                terms=words[lo:hi]
                # Anchor the same original DC in the observed run. Exclude
                # the next sentence and any external parenthetical reference.
                require(terms[5][5]=='DC' and len(t['checks'])==1)
                begin,=[i for i,w in enumerate(terms[:5])if w[5]=='must']
                end=next(i+1 for i,w in enumerate(terms) if w[5].endswith('.')and w[5]!='throw.')
                held=False
                for i,w in enumerate(terms[:end]):
                    if i>11 and w[5].startswith('(')and not re.search(r'\d',w[5]):
                        held=True;end=i;break
                run=terms[begin:end]
                require(min(v[4]for v in run)>=80)
                lines=[]
                for i,w in enumerate(terms):
                    if not lines or abs(lines[-1][-1][1][1]-w[1])>17:lines.append([])
                    lines[-1].append((i,w))
                page=doc[q['pdf']-1]
                require(page.get_rotation()==0)
                cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
                renders=[(raster(page,5),5,0,0),(poppler(path,q['pdf'],4),4,cl-ml,mt-ct)]
                receipts=[];parts=[]
                for line in lines:
                    items=[w for i,w in line if begin<=i<end]
                    if not items:continue
                    proofs=[compare_line(api,items,[w for _,w in line],*params) for params in renders]
                    require(max(r['confidence'] for r in proofs)>=70)
                    receipts.append(proofs)
                    content=' '.join(w[5] for w in items)
                    if parts and parts[-1].endswith('-'):
                        require(content[0].islower())
                        parts[-1]=parts[-1][:-1]+content
                    else:parts.append(content)
                text=' '.join(parts)
                # Only the two fixed phrases can absorb a merged space.
                literal=text.replace('succeed ona DC','succeed on a DC').replace('damage ona successful','damage on a successful')
                v=branch(literal,t['checks'][0],bool(t['options'].get('modifier')))
                require(held==(v['mode']=='external-reference'))
                linked={i:g.checksum(x)for i,x in entries['entries'].items()if x['decision']==uid}
                rows[uid]=dict(unit=k,record=t['record'],source=q['pin'],prior=g.checksum(prior),
                    held=S.verified()['held'][uid],run=g.checksum(run),indices=[lo+begin,lo+end],
                    evidence=receipts,raw=pin(text),normalized=pin(literal),case=v,links=linked,
                    permissions=[],recipient=None,application=None,priority=None)
                page.close()
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(format='regional-saves.1',authority='comparison-only',revision=l['revision'],inputs=INPUTS,
                rows=rows,permissions=[],endings=[],writer=None)

DIGEST='7f287ff692dcdb5ed33652e3591af57ad01560cd2d3042915245de45744a823e'
def verified():
    d=bound(NAME,DIGEST)
    require(d['inputs']==INPUTS and not d['permissions'] and d['writer'] is None and not d['endings'])
    return d
