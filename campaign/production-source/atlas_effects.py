"""Isolated saving throw comparison for the unambiguous half-on-success form."""
import re
from atlas import ATLAS, L, g, pin, require, trusted
from atlas_views import AUDIT
from visual_review import compare

TYPES='acid bludgeoning cold fire force lightning necrotic piercing poison psychic radiant slashing thunder'.split()
FORM=re.compile(r', taking ([1-9]\d?) \(([1-9]\d?)d(4|6|8|10|12|20)\) ([a-z]+) damage on a failed save, or half as much damage on a successful one\.(?= |$)')
REGIONS='afe8897e0e215614dea39bdc06fa161575d50ff5f51c5a9c0d9c9d564b635a4b'

def select(body,boundary):
    hit=FORM.match(body,boundary)
    if not hit or hit[4] not in TYPES:return None
    mean,n,die=map(int,hit.groups()[:3])
    if n>20 or mean!=n*(die+1)//2:return None
    return dict(mean=mean,number=n,sides=die,category=hit[4],end=hit.end(),
                passDivisor=2,failDivisor=1)

def build():
    units,layout,path=L.inputs()
    original=trusted('atlas',ATLAS)
    audit=trusted('atlas-audit',AUDIT)
    regions=trusted('regions-v2',REGIONS)
    source={r['id']:r for r in original['rules']}
    meta={r['unit']:r for r in layout['units']}
    cases=[];held=[]
    with L.pdf.PdfDocument(path) as doc:
        for test in regions['tests']:
            k=test['unit'];u=units[k]
            r=source[test['id']]
            require(r['record']==test['record'] and r['unit']==k and r['checks']==test['checks'])
            if r['checks'][0]['kind']!='save':continue
            a=r['offset'];b=r['end']
            payload=select(u['text'],b)
            if not payload:
                held.append(r['id'])
                continue
            require(len(r['checks'])==1 and r['scope'] in ('flag','audience'))
            stop=payload['end']
            page=doc[u['pdf']-1];text=page.get_textpage()
            try:
                body=text.get_text_bounded()
                require(pin(body)==meta[k]['comparison'])
                glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(text,i)) for i in range(text.count_chars()))
                mapped=L.correspondence(u['text'],body,glyphs,meta[k]['disagreements'])(a,stop)
                require(mapped and L.clean(u['text'][a:stop])[0]==''.join(glyphs[i].lower() for i in mapped))
                lines=L.boxes(page,text,mapped)
                require(1<=len(lines)<=10 and all(-3<=y[1]-x[1]<=22 and abs(y[0]-x[0])<226
                        for x,y in zip(lines,lines[1:])))
                photos=compare(page,path,u['pdf'],lines,plumber=False)
                require(all(item['supported'] for item in photos))
                cases.append(dict(decision=r['id'],record=r['record'],unit=k,source=u['pin'],
                             position=audit['citations'][r['id']],span=[a,stop],signature=pin(u['text'][a:stop]),
                             glyphs=mapped,proof=photos,payload=payload))
            finally:
                text.close()
                page.close()
    return dict(format=1,authority='rehearsal-only',permissions=[],parent=AUDIT,regional=REGIONS,
                revision=layout['revision'],cases=cases,held=held)
