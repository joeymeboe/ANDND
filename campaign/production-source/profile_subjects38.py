"""Anchor printed subject references to a previously reviewed profile, preserving the text dispute."""
from collections import Counter
import re
import actor_links35 as B
import word_review38 as W
import roster
from atlas import g,require,L,pin
from atlas_rulebook import bound

A=B.A
NAME='profile-subjects38'
INPUTS=[W.CASES,B.PROFILE,A.PIN,A.ROSTER,A.CONTRACTS,A.LEXICON,A.REVIEW,A.INVENTORY,roster.REVIEW,
        W.X.ENGINE,W.X.MODEL,W.X.LEPT,*W.K.FILES.values()]

def verify_heading(page,path,u,record,x,y,visual,api):
    # The roster visual was selected independently. Check that the crop
    # represents this exact printed heading, not another title on the sheet.
    roster.title(page,record)
    require(record['unit']==u['id'] and record['source']==u['pin'])
    title=roster.fold(record['title'])
    first,second=title.split();left=x[4];right=y[4]
    require(left[2]<right[0] and abs(left[1]-right[1])<=8 and abs(left[3]-right[3])<=8)
    x0,_,_,y0=record['point']
    require(x0-3<=left[0]/3<right[2]/3<=x0+230)
    require(y0+4<=page.get_height()-max(left[3],right[3])/3<page.get_height()-min(left[1],right[1])/3<=y0+53)
    whole=[]
    for q,expected in zip((x,y),(first,second)):
        hit,=[w for w in visual if W.K.iou(q[4],w)>=300]
        require(hit[4]>=80 and roster.fold(hit[5])==expected);whole.append(g.checksum(hit))
    cl,_,_,ct=page.get_bbox();ml,_,_,mt=page.get_mediabox()
    require(page.get_rotation()==0)
    frame=[left[0],min(left[1],right[1]),right[2],max(left[3],right[3])]
    proofs=[]
    for picture,scale,dx,dy in [(W.X.raster(page,3),3,0,0),(W.X.poppler(path,u['pdf'],4),4,cl-ml,mt-ct)]:
        rect=[round((v/3+a)*scale)+b for v,a,b in zip(frame,[dx,dy,dx,dy],[-7,-7,7,7])]
        require(0<=rect[0]<rect[2]<=picture.width and 0<=rect[1]<rect[3]<=picture.height)
        patch=picture.crop(rect);out=W.X.words(*api,patch,scale,7)
        require(len(out['words'])==2 and not out.get('discarded') and min(w[4]for w in out['words'])>=80)
        require(roster.fold(' '.join(w[5]for w in out['words']))==title)
        proofs.append(dict(frame=rect,scale=scale,pixels=W.X.fingerprint(patch),reading=g.checksum(out)))
    return dict(visual=record['visual'],page=whole,crops=proofs,authority='profile-only',permissions=[])

def build():
    u,l,path=L.inputs();rev=l['revision'];prior,cast,titles,batches,_=B.inputs()
    left=W.Supplement(rev).pending()['actors'];scans=W.X.readings(u,l);idx=A.lexicon(u,l)
    pages=A.stored()['pages'];reader=B.cropboxes(path)
    profiles=A.trusted('actor-contracts-v1',A.CONTRACTS)['profiles']
    roster_data=A.trusted('roster-review',roster.REVIEW)
    require(titles=={t['id']:t for t in roster_data['entries']})
    candidates=[]
    for p in cast['profiles']:
        k=p['unit'];scope=p['evidence'];i=p['id']
        if p['category']!='individual':continue
        a,b=scope['start'],scope['end']
        subjects=[(x,t,z) for x,t,z in batches[k] if a<=x['start']<x['end']<=b and x['candidates']==[i]
                  and t in left and left[t]['reason']=='no-earlier-title']
        if subjects:candidates.append((p,subjects))
    (p,subjects),=candidates;k=p['unit'];i=p['id'];a=p['evidence']['start'];text=u[k]['text'];title=titles[i]
    name=title['title'];first=name.split()[0]
    require(sum(t['title'].split()[0]==first for t in titles.values())==1)
    h,=[h for h in pages[k]['headings'] if h['status']=='located' and h['end']<=a and a-h['end']<=120]
    raw=text[h['start']:h['end']]
    require(len(name)==len(raw) and sum(x!=y for x,y in zip(roster.fold(name),roster.fold(raw)))==1)
    require(raw.split()[0]==first.upper() and not h['proof']['allOptical'])
    x,y=idx[k]['spans'][slice(*h['proof']['indices'])]
    require(x[0]==h['start'] and y[1]==h['end'] and x[5]=='optical' and y[5]=='glyph')
    api=W.X.engine()
    try:
        with L.pdf.PdfDocument(path) as pdf:
            page=pdf[u[k]['pdf']-1]
            try:proof=verify_heading(page,path,u[k],title,x,y,scans[k]['layers'][0]['words'],api)
            finally:page.close()
    finally:api[0].TessBaseAPIDelete(api[1])
    known,=[r for r in profiles if r['owner']==i]
    require(known['scope']==p['evidence'] and known['source']==g.checksum(p))
    matches={};holds={}
    for x,t,old in subjects:
        start,end=x['start'],x['end']
        require(old['unit']==k and old['source']==g.checksum(x) and left[t]['prior']==g.checksum(old))
        verb=A.VERB.match(text,end,p['evidence']['end'])
        if not verb or not x['second'] or not text[start:end]==first:
            holds[t]='subject';continue
        # Never cross a competing mention within a profile fragment.
        fragment,=[v for v in known['fragments'] if v['span']['start']<=start<end<=v['span']['end']]
        lo=fragment['span']['start'];hi=fragment['span']['end']
        if verb.end()>hi or B.ALIAS.search(text,lo,hi) or any(q['candidates']!=[i] and lo<=q['start']<hi
                for q,_,_ in batches[k]):
            holds[t]='fragment';continue
        body=A.span(pages[k],idx[k],text,start,verb.end())
        if not body or not body['proof']['allOptical']:
            holds[t]='print';continue
        sequence=idx[k]['spans'][slice(*body['proof']['indices'])]
        aligned=W.align(sequence,reader(u[k]['pdf']),text)
        if not aligned or sequence[0][0]!=start or sequence[0][1]!=end:
            holds[t]='alignment';continue
        optical=scans[k]['layers'][0]['words'][sequence[0][6]]
        if optical[5]!=first or optical[4]<75:
            holds[t]='subject-image';continue
        matches[t]=dict(unit=k,owner=i,source=g.checksum(x),previous=g.checksum(old),subject=body,
                        fragment=g.checksum(fragment),optical=g.checksum(optical),sequence=g.checksum(aligned),
                        appearance=None,speaker=None,permissions=[])
    require(set(matches).isdisjoint(holds) and len(matches)+len(holds)==len(subjects))
    return dict(format='profile-subjects.1',revision=rev,inputs=INPUTS,owner=i,prior=g.checksum(p),
          heading=proof,original=g.checksum(h),textConflict=pin(raw),rows=matches,held=holds,authority='profile-only',permissions=[])

DIGEST='fa482c34b36ea816b2a129e2de303b2ab42f0eb4815efabdda80d8befa0ab498'
def verified():return bound(NAME,DIGEST)

class Directory:
    def __init__(self,revision):
        d=verified()
        require(d['revision']==revision and d['inputs']==INPUTS and not d['permissions'] and d['authority']=='profile-only')
        self._left=W.Supplement(revision).pending()['actors']
        for key,r in d['rows'].items():
            require(r['owner']==d['owner'] and r['previous']==self._left.pop(key)['prior'])
        self._rows=d['rows']
    def pending(self):
        from copy import deepcopy
        return deepcopy(self._left)
    def inspect(self,role,token,unit,owner):
        require(role=='editor' and type(token)is str and token in self._rows)
        r=self._rows[token]
        require(unit==r['unit'] and owner==r['owner'] and not r['permissions'])
        return dict(receipt=g.checksum([DIGEST,token,r]),scope='subject-only',permissions=[],speaker=None,
                    appearance=None,activation=None,shared=None)
