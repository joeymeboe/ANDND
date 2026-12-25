"""Corroborate a single heading on the source page with a second PDF parser.

A miss by raster OCR is not a second opinion. Preserve any legible conflict.
Bind the following title word on the same line as well as the full key.
"""
import re
import subprocess
from math import floor,ceil
from pathlib import Path
from xml.etree.ElementTree import fromstring
import atlas_panels as panels
from atlas import L,g,require,get,pin
from atlas_lexicon import lexicon,locate,iou
from atlas_rulebook import bound

LIB=Path('/run/host/usr/lib64')
FILES={
    LIB/'ld-linux-x86-64.so.2':'b7e1a25492d68a62ced6ce8de70af79b02090e5e05431f706a18547514f845a7',
    LIB/'libpoppler.so.163':'1b3bf963e432a8e15ec49495b30153f4ad0bd64c3e36f04e436d73430c7ae593',
    LIB.parent/'bin/pdftotext':'efe9f32ed6020562c0b33ba0816c642cdfe8db1bdd37aade5561af88b89d22da',
}
CHUNK=re.compile(r'[A-Za-z]+\d+[A-Za-z]?[.:]?')
def cropboxes(path):
    for binary,expected in FILES.items():require(g.digest(binary)==expected)
    cache={}
    def read(page):
        if page not in cache:
            require(type(page) is int and page>0)
            ld,_,reader=list(FILES)
            data=subprocess.run([ld,'--library-path',LIB,reader,'-f',str(page),'-l',str(page),
                '-bbox','-cropbox',path,'-'],capture_output=True,check=True,timeout=15).stdout
            sheet,=fromstring(data).findall('.//{*}page')
            cache[page]=[([f(3*float(w.get(q))) for f,q in zip([floor,floor,ceil,ceil],
                ['xMin','yMin','xMax','yMax'],strict=True)],w.text or '') for w in sheet.findall('.//{*}word')]
        return cache[page]
    return read

def cross(tag,body,boxes,spans,layer):
    key,nextword=spans
    start,end=key[:2]
    label=body[start:end]
    if label.rstrip('.:').casefold()!=tag.casefold() or not CHUNK.fullmatch(label):return 'incomplete'
    if len([1 for _,w in boxes if w.rstrip('.:').casefold()==tag.casefold()])!=1:return 'duplicate'
    if any(iou(key[4],w)>=300 and w[4]>=60 and CHUNK.fullmatch(w[5]) and
        w[5].rstrip('.:').casefold()!=tag.casefold() for w in layer):return 'disputed'
    hits=[]
    for a,b,_,_,rect,*_ in spans:
        matches=[(n,xy,w) for n,(xy,w) in enumerate(boxes) if iou(rect,xy)>=300]
        if len(matches)!=1:return 'position'
        n,xy,w=matches[0]
        if w.casefold()!=body[a:b].casefold():return 'word'
        hits.append(dict(index=n,box=xy,token=pin(w),overlap=iou(rect,xy)))
    first,second=hits
    # Small capitals can share a baseline without equal top coordinates.
    def line(x,y):
        shared=min(x[3],y[3])-max(x[1],y[1])
        return 3*shared>=2*min(x[3]-x[1],y[3]-y[1]) and -4<=y[0]-x[2]<=72
    if first['index']+1!=second['index'] or not line(first['box'],second['box']) or not line(key[4],nextword[4]):
        return 'line'
    return hits

def build():
    from atlas_ocr import readings
    owners,p,src=panels.inputs()
    old=panels.verified()
    units,layout,path=L.inputs()
    rev=layout['revision']
    require(rev==old['revision']==src['revision'] and not old['permissions'])
    idx=lexicon(units,layout);headings=panels.stored()['pages']
    scans=readings(units,layout);read=cropboxes(path)
    original={q['id']:q for q in get('anchors')['keys']}
    citations={};remaining={}
    for ident,row in old['held'].items():
        def hold(why):
            remaining[ident]=dict(prior=g.checksum(row),reason=why)
        if row['verdict']!='heading':
            hold(row['verdict']);continue
        owner=owners['owners'][ident];tag=owner['key']
        record=src['holds'][tag];k=row['unit'];u=units[k];body=u['text']
        require(owner['prior']=='multiple' and row['owner']==g.checksum(owner)
                and record['identity']==ident and record['unit']==k and row['source']==g.checksum(record))
        require(original[tag]['status']=='heading.anchors' and row['observations']
                and all(not v['evidence'] or v['match'] for v in row['observations']))
        frame,=owner['frames']
        names=[h for h in headings[k]['headings'] if re.match('^'+re.escape(tag)+r'\b',body[h['start']:h['end']],re.I)]
        if len(names)!=1:
            hold('missing' if not names else 'repeated');continue
        title,=names
        a=title['start'];code=locate(idx[k],a,a+len(tag))
        if not code:
            hold('incomplete');continue
        j,end=code['indices'];words=idx[k]['spans'][j:j+2]
        require(j+1==end and words[0][0]==a)
        if len(words)!=2 or words[1][1]>title['end'] or not locate(idx[k],a,words[1][1]) or any(
                j<=n<j+2 for n,_ in headings[k]['exceptions']):
            hold('incomplete');continue
        result=cross(tag,body,read(u['pdf']),words,scans[k]['layers'][0]['words'])
        if isinstance(result,str):
            hold(result);continue
        citations[ident]=dict(frame=frame,plate=p['frames'][frame]['plate'],scope=row['scope'],
            source=row['source'],prior=g.checksum(row),title=title['token'],cut=g.checksum(words),hits=result)
    require(set(old['held'])==citations.keys()|remaining.keys() and not citations.keys()&remaining.keys())
    return dict(format='panel-titles.1',inputs=[panels.CITATIONS,*FILES.values()],revision=rev,
                authority='citation-only',permissions=[],citations=citations,held=remaining)

TITLES='a3d4408c5fea1c1ec453513ea990ba0b356a6bdd8c973a40a324b122417141db'
def verified():
    return bound('panel-titles',TITLES)

class Reviewer:
    """Only new citations. Reject previously attributed and still held keys."""
    def __init__(self,revision):
        table=verified()
        require(table['revision']==revision and table['permissions']==[] and
                table['inputs']==[panels.CITATIONS,*FILES.values()])
        self._citations=table['citations']

    def locate(self,role,scope,key):
        require(type(role) is str and role=='map-citations' and type(key) is str and key in self._citations)
        row=self._citations[key]
        require(type(scope) is str and row['scope']==scope)
        return dict(frame=row['frame'],figure=row['plate'],source=row['source'],
                    receipt=g.checksum([TITLES,key,row]),status='citation-only',permissions=[])
