"""Scoped printed cross-references. No inferred paths or runtime lookup."""
import re
from collections import defaultdict
import intro_reference as R
import atlas_assignments as D
import atlas_predicates as P
from atlas import L, g, require, pin
from atlas_titles import FILES,cropboxes
from atlas_lexicon import iou
from atlas_rulebook import bound

NAME='intro-links35'
INPUTS=[R.DIGEST,D.ASSIGNMENTS,P.IDENTITIES,P.LEXICON,P.REVIEW,P.CLAIMS,*FILES.values()]
LABEL=re.compile(r'([1-9]\d?[A-Za-z]?)\.(?:\s|$)')
REF=re.compile(r'\b(area|areas)\s+([1-9]\d?[A-Za-z]?)\b',re.I)
PAIR=re.compile(r'(?: \([^().]+\))? and ([1-9]\d?[A-Za-z]?)\b',re.I)

def support(page,index,body,a,b,boxes):
    hit=P.span(page,index,body,a,b)
    if not hit or not hit['proof']['allOptical']:return None
    log=[]
    for item in index['spans'][slice(*hit['proof']['indices'])]:
        # A glyph rectangle can be wholly inside a taller typesetting box.
        # Also admit two runs on one baseline, never an omitted character.
        rect=item[4]
        at=[(j,x,t) for j,(x,t) in enumerate(boxes) if iou(rect,x)>=100]
        if len(at) not in (1,2) or ''.join(t for _,_,t in at)!=body[item[0]:item[1]]:return None
        x=at[0][1]
        if len(at)==2:
            y=at[1][1]
            if not (x[1]==y[1] and x[3]==y[3] and 0<=y[0]-x[2]<=3):return None
            x=x[:2]+y[2:]
        if iou(rect,x)<300 and not (x[0]<=rect[0]<rect[2]<=x[2] and x[1]<=rect[1]<rect[3]<=x[3]
                                    and 2*(rect[2]-rect[0])>=x[2]-x[0] and 3*(rect[3]-rect[1])>=x[3]-x[1]):return None
        for j,box,token in at:
            if log and j!=log[-1][0]+1:return None
            log.append([j,g.checksum([box,token])])
    return dict(text=hit,comparison=log)

def build():
    intro=bound(R.NAME,R.DIGEST)
    units,layout,path=L.inputs()
    graph=P.graph();revision=layout['revision'];refs=graph['dependencies']
    require(revision==intro['revision']==graph['revision'])
    k= intro['plate']['unit']
    group=graph['records']['sites'][k]['group']
    cluster={v:q for v,q in units.items() if graph['records']['sites'][v]['group']==group}
    require(len(cluster)==10 and all(q['section']==units[k]['section'] for q in cluster.values()))
    _,_,_,routes,_=R.C.sources()
    rows={};names={};starts=defaultdict(list)
    for place,x in D.Index(revision)._index['places'].items():
        ident=x['record'];item=intro['keys'][ident]
        require(item['tag']==x['tag'] and x['unit']==k and x['figure']==intro['figure'])
        require(graph['anchors'][ident]['unit']==k and graph['anchors'][ident]['kind']=='plan-key')
        require(routes['places'][place]['assignment']==R.C.R.seal(x))
        code=x['tag'].split('.')[1].upper()
        require(code not in names)
        names[code]=ident
        rows[ident]=dict(place=place,frame=item['observations'][0]['frame'],proof=g.checksum(x),
                         references=[],permissions=[])
    require(len(names)==len(rows)==57)
    pages=P.stored()['pages'];idx=P.lexicon(units,layout);read=cropboxes(path)
    claims={m['id']:m for m in P.trusted('atlas-claims',P.CLAIMS)['markers']}
    headings={};held={};edges={};dispositions={}
    for uid,q in cluster.items():
        text=q['text']
        for h in pages[uid]['headings']:
            start=h['start'];stop=h['end']
            title=LABEL.match(text,start,stop)
            if not title:continue
            code=title[1].upper()
            evidence=support(pages[uid],idx[uid],text,start,title.end(1),read(q['pdf']))
            if not evidence or h['status']!='located':continue
            require(code not in headings)
            headings[code]=dict(unit=uid,source=q['pin'],line=g.checksum(h),evidence=evidence)
    for uid,q in cluster.items():
        text=q['text']
        for m in REF.finditer(text):
            matches=[(m[2].upper(),m.end(2))]
            if m[1].lower()=='areas':
                second=PAIR.match(text,m.end())
                if second:matches.append((second[1].upper(),second.end(1)))
            for code,end in matches:
                a=m.start()
                tag=g.checksum([INPUTS,q['pin'],a,end])
                ev=support(pages[uid],idx[uid],text,a,end,read(q['pdf']))
                if not ev or code not in names or (m[1].lower()=='areas' and len(matches)!=2):
                    reason='word' if not ev else 'group' if code not in names else 'plural'
                    held[tag]=dict(reason=reason,unit=uid,start=a,end=end,source=q['pin'])
                    continue
                ident=names[code]
                edges[tag]=dict(unit=uid,source=q['pin'],start=a,end=end,observation=ev,identity=ident,
                    heading=headings.get(code),place=rows[ident]['place'],permissions=[])
                rows[ident]['references'].append(tag)
                starts[uid,end].append(tag)
    for dep in refs:
        if dep['unit'] not in cluster or dep['status']=='linked':continue
        token=dep['id'];m=claims[token];uid=dep['unit'];q=cluster[uid]
        require(m['unit']==uid and m['kind']=='dependency' and not m['target'])
        a,b=m['offset'],m['end']
        verdict=dict(prior=g.checksum([dep,m]),citation=None,reason=m['reason'],permissions=[])
        if m['reason']=='ambiguous-anchor' and len(starts[uid,b])==1:
            key,=starts[uid,b];row=edges[key]
            cue=support(pages[uid],idx[uid],q['text'],a,b,read(q['pdf']))
            if cue and row['heading'] and a<row['start'] and q['text'][a:row['start']].casefold()=='see ':
                verdict.update(citation=key,proof=cue,reason='unique-local-heading')
        dispositions[token]=verdict
    require(len(dispositions)==7 and len(edges)+len(held)==51)
    return dict(format='local-citations.1',revision=revision,scene=intro['scene'],group=group,inputs=INPUTS,
                references=edges,reverse=rows,held=held,dependencies=dispositions,permissions=[],authority='citation-only')

DIGEST='859669abacfdc5540dd8488f17c59d782f56d21c427d44ce013e190386dc8628'

def verified():
    return bound(NAME,DIGEST)

class References:
    """Map editors can ask about a known point. No command or scene output."""
    def __init__(self,manifest,revision,scene):
        R.accept(manifest,revision,scene)
        doc=verified()
        require(doc['revision']==revision and doc['scene']==scene and doc['inputs']==INPUTS and not doc['permissions'])
        self._doc=doc
    def citations(self,role,identity):
        require(role=='map-citations' and type(identity) is str and identity in self._doc['reverse'])
        row=self._doc['reverse'][identity]
        answer=[]
        for key in row['references']:
            ref=self._doc['references'][key]
            require(ref['identity']==identity and ref['place']==row['place'] and not ref['permissions'])
            answer.append(dict(citation=key, heading=bool(ref['heading']), frame=row['frame'],
                          proof=g.checksum([DIGEST,identity,key,row,ref]),permissions=[]))
        return answer
    def check(self,role,identity,receipt):
        require(type(receipt) is dict and any(g.encode(t)==g.encode(receipt) for t in self.citations(role,identity)))
