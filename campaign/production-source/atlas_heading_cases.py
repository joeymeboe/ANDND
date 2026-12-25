"""Recover complete clauses whose first sentence was grouped with a heading."""
from atlas import L,g,pin,require
import atlas_wrapped as W
from atlas_wrapped import P,D,bound,readings,locate,cropboxes
import re

INPUTS=[W.WRAPPED,D.ADDENDUM,P.REVIEW,P.PREDICATES]
def pending():
    earlier=W.verified()
    resolved={i for r in earlier['rows'].values() for i in r['prior']}
    held={r['entry']:(int(n),r) for n,items in D.verified()['groups'].items() for r in items
          if r['reading']=='unresolved' and r['entry'] not in resolved}
    require(len(held)==720)
    return held

def scope(index,page,body,start,stop):
    candidates=[h for h in page['headings'] if h['status']=='located' and h['start']<start
                and h['end']<start and body[h['end']:start].isspace()]
    if len(candidates)!=1:return None
    h,=candidates
    proof=locate(index,start,stop)
    if not proof or not h['proof'] or h['proof']['indices'][1]!=proof['indices'][0]:return None
    n=proof['indices'][0]
    if any(h['proof']['indices'][0]<=j<n for j,_ in page['exceptions']):return None
    prev,now=index['spans'][n-1][4],index['spans'][n][4]
    # A heading is an independent line. Disallow gutter, running text
    # and multi-column jumps even with otherwise identical wording.
    if not 6<now[1]-prev[3]<=68 or now[0]-prev[0]>75:return None
    return h

def repair(body,words,scan,boxes):
    fixes={}
    for n,v in words:
        if v[5]!='glyph' or v[4][3]-v[4][1]<=42:continue
        parts=W.join(body[v[0]:v[1]],v[4],boxes)
        if parts is None:continue
        witnesses=[W.witness(scan,*q) for q in parts[1:]]
        if not all(witnesses) or witnesses[0]['n']==witnesses[1]['n']:continue
        fixes[n]=dict(index=parts[0],parts=g.checksum(parts),witnesses=witnesses)
    return fixes

def build():
    units,layout,path=L.inputs()
    revision=layout['revision'];prior=pending()
    require(revision==W.verified()['revision']==D.verified()['revision'])
    idx=P.lexicon(units,layout);pages=P.stored()['pages'];scans=readings(units,layout)
    read=cropboxes(path)
    contexts=P.checked()['contexts'];holds=P.verified()['held']
    marks={v['id']:v for v in P.trusted('atlas-claims',P.CLAIMS)['markers']}
    veto={v['id'] for v in P.graph()['dependencies'] if v['status']!='linked'}
    comparisons={};held={}
    for i,owner in holds.items():
        m=marks[i];k=m['unit'];token=g.checksum(['cue-condition',k,i])
        if token not in prior:continue
        group,original=prior[token];sid=owner['context'];c=contexts[sid];page=pages[k]
        u=units[k];body=u['text'];start=m['offset'];end=m['end'];a,b=m['span']
        require(c['unit']==k and c['sentence']==pin(body[a:b])==m['sentence'])
        if not a<start or not body[start].isupper():continue
        head=scope(idx[k],page,body,start,end)
        if head is None:continue
        def hold(why):
            held[token]=dict(reason=why,prior=g.checksum(original))
        if veto.intersection(c['markers']) or [j for j in c['markers'] if marks[j]['kind']=='condition']!=[i]:
            hold('linked');continue
        # Re-evaluate exactly the clause from the new line. Directives
        # stop at their own colon. The following narration has no authority.
        result=P.parse(body,start,b,[m])
        if isinstance(result,str):
            hold(result);continue
        terms,effect,finish,directive=result
        if m['mode'] not in ('positive','exception') or any(start<=h['start']<finish for h in page['headings']):
            hold('scope');continue
        wordRange=locate(idx[k],start,finish-1)
        if not wordRange:
            hold('location');continue
        words=idx[k]['spans']
        segments=range(*wordRange['indices'])
        fixed=repair(body,[(n,words[n]) for n in segments],scans[k]['layers'][0]['words'],read(u['pdf']))
        def prove(a,b):
            return W.span(page,idx[k],body,a,b,fixed)
        full=prove(start,finish);cause=prove(*terms[0]);term=prove(start,end);after=prove(*effect)
        if not all((full,cause,term,after)) or cause['missing'] or term['missing']:
            hold('raster');continue
        if directive and (body[finish-1]!=':' or not re.search(r'\b(?:read|paraphrase)\b',body[after['start']:finish],re.I)):
            hold('directive');continue
        require(m['sentence']==c['sentence'] and sid not in comparisons and len(terms)==1)
        comparisons[sid]=dict(unit=k,group=group,previous=token,prior=g.checksum(original),source=u['pin'],
            title=g.checksum(head),clause=c['sentence'],terms=[cause],operators=[m['mode']],complete=full,
            cues=[term],consequence=after,directive=directive,otherwise=None,
            repairs={str(n):proof for n,proof in fixed.items()})
    return dict(format='editor-heading-cases.1',revision=revision,inputs=INPUTS,permissions=[],
                authority='comparison-only',rows=comparisons,held=held)

CASES='6ecf6e7541429dd5d5bc076df5dfb209125f5f341a8a3dde3458af7cfcd4d39e'
def verified():
    return bound('heading-cases',CASES)

class Reader:
    """Resolve only the additional headings against the original two inputs."""
    def __init__(self,revision):
        self.data=verified()
        require(self.data['revision']==revision and self.data['inputs']==INPUTS and not self.data['permissions'])
        self._prior=D.Supplement(revision)
        self.revision=revision

    def bind(self,role,group,base,changes):
        parent=self._prior.inspect(base,changes,role,group)
        scope=[D.B.BUNDLE,self.revision,role,group]
        unresolved={r['token']:r for r in parent['changes'] if r['reading']=='unresolved'}
        entries={}
        if role in ('story','source'):
            for i,r in self.data['rows'].items():
                if r['group']!=group:continue
                token=g.checksum([*scope,r['previous']])
                require(token in unresolved)
                key=g.checksum([CASES,scope,i,r,unresolved[token]])
                term=g.checksum([key,r['terms'][0]['pin']])
                entries[key]=(dict(entries=[token],comparison=key,terms=[term],
                    authority='comparison-only',permissions=[]),r)
        return W.Edition(entries)
