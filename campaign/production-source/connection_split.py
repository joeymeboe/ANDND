"""Independent, additive evidence for a lexical split in a typed reference.

The original, shorter citations always stay on hold. This index offers a
separate full-span reading for a private source editor only. No gameplay
permissions or inference about a spatial route or passage are made here.
"""
from collections import defaultdict
from hashlib import sha256
import json
import re
import pypdf

from atlas import ATLAS, L, g, get, pin, require, trusted
from atlas_identities import graph, key, IDENTITIES
from atlas_lexicon import LEXICON, lexicon, locate, pixels, norm, iou
from atlas_ocr import readings, INVENTORY
from atlas_precision import precision, PRECISION, near
from atlas_review3 import stored, REVIEW, normalized
from atlas_scope import source_index, SCOPE
from connection_graph import BASE, private, seal, encode
from connection_optical import Overlay
from visual_review import poppler, raster, fingerprint, measure

PREVIOUS='69c413e7f7bf1d5d090275f7601ec1343354c5d80a353d0053a194d4a4be9e62'
PARENTS=(PREVIOUS,ATLAS,IDENTITIES,LEXICON,INVENTORY,REVIEW,PRECISION,SCOPE)


def fold(word):
    # Only a corroboration of the two independent image readings. A fold
    # alone is never a key or a means of resolving a tie between two keys.
    return norm(word).translate(str.maketrans('lio','110'))


def agreement(proof):
    hits=[]
    for mode in ('whole','local'):
        trials=proof[mode]
        if len(trials)!=1 or trials[0][2]<60:
            return None
        hits.append(trials[0][1])
    first,second=hits
    if first!=second or not re.fullmatch('[a-z][0-9]+',first):
        return None
    return first if pin(first)!=proof['expected'] else None


def evidence_span(record,anchor,candidate,text,raw,offsets):
    spans=record['spans']
    i=candidate['position']
    require(0<i<len(spans)-2 and i+1==anchor['proof']['indices'][1])
    first,last=spans[i:i+2]
    start,end=anchor['proof']['span']
    a,b=first[:2]
    c,d=last[:2]
    require(start<=a and end==b and c==b+1 and text[b:c]==' ')
    require(re.fullmatch('[A-Za-z][0-9lioLIO]+',text[a:b]) and
            re.fullmatch('[0-9][^A-Za-z0-9]*',text[c:d]))
    require(not any(ch.isalnum() for ch in text[c+1:d]))
    require(fold(text[a:b])==candidate['short'] and
            candidate['reading']==candidate['short']+text[c] and
            candidate['reading']==fold(text[a:d]))
    require(locate(record,start,b)==anchor['proof'])
    proof=locate(record,start,c+1)
    require(proof and proof['indices']==[anchor['proof']['indices'][0],i+2])
    left,right=anchor['span']
    tail=offsets[c]+1
    require([left,right]==[offsets[start],offsets[b-1]+1] and
            pin(raw[left:right])==anchor['token'] and right<tail-1 and
            raw[right:tail-1].isspace() and raw[tail-1]==text[c])
    require(' '.join(raw[left:tail].split())==text[start:c+1])
    for stream,lo,mid,hi in ((raw,left,offsets[a],tail),(text,start,a,c+1)):
        require((not lo or not stream[lo-1].isalnum()) and (not mid or not stream[mid-1].isalnum()))
        require(hi==len(stream) or not stream[hi].isalnum())
    return dict(span=[left,tail],token=pin(raw[left:tail]),proof=proof,
                suffix=[tail-1,tail],short=pin(raw[left:right]),body=pin(text[start:c+1]))


def aligned(frame,image,boxes,attested,word):
    require(frame['pixels']==fingerprint(image) and frame['size']==list(image.size))
    before,first,last,after=boxes
    union=[f(first[j],last[j]) for j,f in enumerate((min,min,max,max))]
    require(near(frame['words'],union)==attested and len(attested)==1)
    n,value,confidence=attested[0]
    require(value==word and confidence>=60 and 0<=n<len(frame['words']))
    box=frame['words'][n][:4]
    require(iou(box,union)>=500 and not iou(before,box) and not iou(after,box))
    marks=[]
    for rect in (first,last):
        require(all(0<=rect[j]<rect[j+2]<=image.size[j] and
                    2*box[j]<=rect[j]+rect[j+2]<=2*box[j+2] for j in (0,1)))
        patch=measure(image,rect)
        require(patch['range'][1]-patch['range'][0]>=10 and patch['perThousand']>=10)
        marks.append(patch)
    return dict(region=union,box=box,index=n,confidence=confidence,source=frame['pixels'],marks=marks)


def visual(page,path,unit,meta,record,sheet,proof,body,full):
    i=proof['position']
    spans=record['spans']
    left,right=spans[i:i+2]
    text=unit['text']
    tx=page.get_textpage()
    try:
        bounded=tx.get_text_bounded()
        require(pin(bounded)==meta['comparison'])
        glyphs=''.join(chr(L.raw.FPDFText_GetUnicode(tx,n)) for n in range(tx.count_chars()))
        mapping=L.correspondence(text,bounded,glyphs,meta['disagreements'])
        ids=mapping(*body['proof']['span'])
        require(ids and ids[-2:]==[left[3],right[3]] and right[2]==right[3]==left[3]+2)
        require(glyphs[left[3]+1].isspace() and glyphs[right[2]]==text[right[0]])
        require(left[2]>0 and not glyphs[left[2]-1].isalnum())
        require(right[3]+1==len(glyphs) or not glyphs[right[3]+1].isalnum())
        require(fold(glyphs[left[2]:right[3]+1])==full)
        for w in (left,right):
            assigned=mapping(*w[:2])
            require(assigned==list(range(w[2],w[3]+1)) and pixels(page,tx,assigned)==w[4])
    finally:
        tx.close()
    a,b=left[4],right[4]
    require(0<=b[0]-a[2]<=6 and abs(a[1]-b[1])<=6 and abs(a[3]-b[3])<=6)
    boxes=[w[4] for w in spans[i-1:i+3]]
    require(all(boxes))
    cl,_,_,ct=page.get_bbox()
    ml,_,_,mt=page.get_mediabox()
    dx,dy=cl-ml,mt-ct
    x,y,u,v=proof['region']
    projected=[[round((n/3+(dy if j%2 else dx))*4)-(y if j%2 else x)
                for j,n in enumerate(box)] for box in boxes]
    with raster(page,3) as image:
        require(record['raster']==sheet['layers'][0]['pixels'])
        whole=aligned(sheet['layers'][0],image,boxes,proof['whole'],full)
    with poppler(path,unit['pdf'],4) as media:
        require(0<=x<u<=media.width and 0<=y<v<=media.height)
        with media.crop(proof['region']) as crop:
            local=aligned(proof['reading'],crop,projected,proof['local'],full)
    return dict(whole=whole,local=local,region=proof['region'],glyphs=[left[2],right[3]+1])


def destination(full,registry,sites,units,source):
    matches=registry.get(full,[])
    require(len(matches)==1)
    tag,unit=matches[0]
    require(norm(tag)==full and tag in units[unit]['keys'] and
            units[unit]['section']==units[source]['section'] and
            sites[unit]['group']==sites[source]['group'])
    return tag,unit


def compile_split():
    units,layout,path=L.inputs()
    rev=layout['revision']
    lex=lexicon(units,layout)
    scans=readings(units,layout)
    optical=precision()
    sheet=stored()
    current=Overlay(PREVIOUS,rev)
    ids=graph()
    scope=source_index()
    atlas=trusted('atlas',ATLAS)
    require(all(obj['revision']==rev for obj in (atlas,sheet,ids,scope)))
    require(all(not obj['permissions'] for obj in (sheet,ids,scope,optical)))
    typed=[r for section in get('regions')['regions'] for r in section['references']]
    old={e['id']:(e,t) for e,t in zip(atlas['edges'],typed,strict=True)}
    meta={p['unit']:p for p in layout['units']}
    held={r['id']:r for r in current._data['held'] if r['channel']=='original'}
    ambiguous={r['id'] for r in ids['held'] if r['reason']=='glyph'}
    anchors={r['id']:r for r in get('anchors')['keys']}
    registry=defaultdict(list)
    for tag,r in anchors.items():
        if r['kind']=='location':
            registry[fold(tag)].append((tag,r['unit']))
    result={}
    disputes=[]
    source=pypdf.PdfReader(path)
    with L.pdf.PdfDocument(path) as doc:
        for k,detail in optical['pages'].items():
            for x in detail['candidates']:
                if x['state']!='withheld':
                    continue
                name=x['id']
                ambiguous.remove(name)
                edge,ref=old[name]
                require(edge['unit']==ref['unit']==held[name]['unit']==k and held[name]['proof']==seal(edge))
                require(edge['state']=='withheld' and edge['reason']=='glyph' and edge['target'] is None and
                        edge['basis']=='layer' and x['expected']==pin(norm(ref['key'])))
                full=agreement(x)
                if not full:
                    disputes.append(dict(original=name,proof=seal(x)))
                    continue
                unit=units[k]
                prior,=[q for q in sheet['pages'][k]['links'] if q['id']==name]
                require(prior['status']=='located' and prior['proof']['identity']==x['source'] and
                        prior['token']==edge['token'] and prior['span']==[edge['offset'],edge['end']])
                raw=source.pages[unit['pdf']-1].extract_text().replace('\xad\n','').replace('\xad','')
                text,offsets=normalized(raw)
                require(pin(raw)==unit['pin']==edge['source']==prior['source'] and text==unit['text'])
                joined=evidence_span(lex[k],prior,dict(position=x['position'],short=norm(ref['key']),reading=full),
                                     text,raw,offsets)
                page=doc[unit['pdf']-1]
                try:
                    images=visual(page,path,unit,meta[k],lex[k],scans[k],x,joined,full)
                finally:
                    page.close()
                tag,dest=destination(full,registry,ids['records']['sites'],units,k)
                target='location/'+tag
                ident=key('anchor',target)
                require(dest==atlas['targets'][target]['unit']==ids['anchors'][ident]['unit'])
                require(anchors[tag]['status'] in ('heading.anchors','pilot.reviewed'))
                require(dest!=ref['destination'] and name not in ids['anchors'][ident]['usedBy'])
                binding=scope['approved'].get(tag) or scope['holds'][tag]
                require(binding['identity']==ident and binding['unit']==dest)
                record=seal(['longer-citation.1',name,joined,ident])
                require(record not in result and record not in old)
                result[record]=dict(unit=k,region=unit['section'],original=name,prior=seal(edge),source=unit['pin'],
                    confirmation=seal(x),full=joined,images=images,target=ident,destination=dest,
                    attribution='single' if tag in scope['approved'] else 'held',binding=seal(binding))
    require(not ambiguous and len(result)==8 and len(disputes)==4)
    return dict(format='andnd.separate-citations.1',authority='authoring-only',permissions=[],revision=rev,
                parents=list(PARENTS),observations=result,disputes=disputes)


class Editor:
    """Require independent source pin, edition, role, unit and new record."""
    def __init__(self,expected,revision):
        require(type(expected) is str and re.fullmatch('[a-f0-9]{64}',expected))
        private(BASE,True)
        path=BASE/('connection-'+expected+'.json')
        private(path)
        raw=path.read_bytes()
        require(0<len(raw)<250000 and sha256(raw).hexdigest()==expected)
        data=json.loads(raw)
        require(encode(data)==raw and data['revision']==revision and data['parents']==list(PARENTS)
                and data['format']=='andnd.separate-citations.1' and data['permissions']==[]
                and data['authority']=='authoring-only')
        self._records=data['observations']
        self.head,self.revision=expected,revision

    def entry(self,role,ident,unit):
        require(role=='source' and type(ident) is str and ident in self._records)
        row=self._records[ident]
        require(row['unit']==unit)
        return dict(role=role,authority='reference-only',permissions=[],head=self.head,revision=self.revision,
                    record=ident,unit=unit,proof=seal(row),target=row['target'],destination=row['destination'])

    def verify(self,request):
        require(type(request) is dict)
        expected=self.entry(request.get('role'),request.get('record'),request.get('unit'))
        require(encode(expected)==encode(request))
        return expected
