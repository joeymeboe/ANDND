"""Restricted source context for the five outstanding regional checks.
Keep the earlier optical disagreements, scopes and archive intact.
"""
from copy import deepcopy
import re
import condition_folios40 as F
import decision_context37 as D
import return39 as J
from atlas import L,g,require,pin
from atlas_rulebook import bound

Z=F.Z
P=F.P
S=D.S
NAME='decision-folios41'
INPUTS=[F.EDITION,D.DIGEST,S.book.BRANCHBOOK,S.book.REGIONS,S.MATRIX,S.COVERAGE,
        Z.DIGEST,P.CLAIMS,P.LEXICON,*Z.INPUTS[-6:]]

def formula(lane,z,p,q,checks):
    """Compare the exact threshold separately from its surrounding condition."""
    def part(a,b):
        require(0<=a<b<=len(z))
        return dict(bounds=[a,b],pin=g.checksum(z[a:b]))
    raw=' '.join(z[p:q]).rstrip('.,')
    for option in checks:
        require(option['ability']==next(w[:3].lower()for w in raw.split() if w in
                ('Strength','Dexterity','Constitution','Intelligence','Wisdom','Charisma')))
        require(str(option['dc']) in raw.split())
    if lane=='passive':
        require(z[:5]==['If','any','character','has','a'] and p==5 and z[q-1]=='higher,')
        o,=checks
        require(o['kind']=='passive' and raw==f"passive Wisdom ({o['skill']}) score of {o['dc']} or higher")
        return [part(p,q)],part(q,len(z))
    if lane=='fallback':
        o,=checks
        require(o['kind']=='skill' and raw==f"DC {o['dc']} Wisdom ({o['skill']}) check")
        require(z[0]=='If' and z[40]=='Otherwise,' and z[39].endswith('.') and q==len(z))
        require(z[28:32]==['passive','Wisdom',f"({o['skill']})",'score'] and z[32]=='of' and
                z[33].isdigit() and z[34:36]==['or','higher'] and z[p-3:p]==['and','a','successful'])
        # The previous passive reference is a separate decision. The
        # second term is the whole prerequisite preceding the conjunction.
        return [part(0,40),part(41,p-3)],part(p-3,q)
    if lane=='alternate':
        a,b=checks
        require(a['kind']==b['kind']=='skill' and a['dc']==b['dc'] and a['skill']!=b['skill'])
        require(raw==f"DC {a['dc']} Charisma ({a['skill']} or {b['skill']}) check")
        require(z[0]=='If' and z[6:8]==['either','with'] and z[p-3:p]==['or','a','successful'])
        require(z[q:q+2]==['or','if'] and z[q+5].endswith(','))
        return [part(1,6),part(7,p-3),part(q+2,q+6)],part(q+6,len(z))
    o,=checks
    require(o['kind']=='save' and raw==f"DC {o['dc']} Dexterity saving throw")
    if lane=='modifier':
        require(z[q:q+4]==['with','disadvantage','if','it'] and z[q+9].endswith(','))
        return [part(q+3,q+10)],part(p,q)
    require(lane=='adjacent' and z[:2]==['But','if'] and z[5]=='while' and z[9].endswith(','))
    semi,=[i for i,x in enumerate(z)if x.endswith(';')]
    require(semi<p and z[semi+1:semi+3]==['a','creature'] and z[p-3:p]==['must','make','a'])
    # The reference is separated by punctuation and a new subject.
    # Its earlier predicates are never the authorization for this check.
    return [part(2,5),part(6,10)],part(semi+1,q)

def build():
    units,l,path=L.inputs()
    idx=P.lexicon(units,l)
    scans=Z.X.readings(units,l)
    old=S.book.read()['rows']
    trials={x['id']:x for x in S.trusted('regions-v2',S.book.REGIONS)['tests']}
    markers={x['id']:x for x in S.trusted('atlas-claims',P.CLAIMS)['markers']}
    reg=F.current(l['revision'])['groups']
    _,archive=J._archive(l['revision'])
    rows={}
    api=Z.X.engine()
    try:
        with L.pdf.PdfDocument(path)as doc:
            for key,r in D.verified()['held'].items():
                case=r['check']
                t=trials[case]
                k=t['unit']
                entry=reg[str(r['group'])]['issues'][key]
                rule=old[case]
                require(r['basis']==g.checksum([rule,t]) and not r['permissions'] and r['eligibility'] is None)
                prior,=rule['conditions']
                marker=markers[prior['marker']]
                require(prior['role']=='unresolved' and marker['related']==[case] and marker['unit']==k)
                require(g.checksum(['cue-condition',k,marker['id']])==key)
                s=units[k]['text']
                a,b=marker['span']
                require(marker['sentence']==pin(s[a:b]) and a<=t['offset']<t['end']<=b)
                words=scans[k]['layers'][0]['words']
                def indices(x,y):
                    return [v[6]for v in idx[k]['spans']if x<=v[0]<y and v[5]=='optical']
                loc=indices(t['offset'],t['end'])
                require(loc==list(range(loc[0],loc[-1]+1)))
                whole=indices(a,b)
                require(whole==sorted(set(whole)))
                start,end=whole[0],whole[-1]+1
                lane=r['lane']
                if lane=='disputed':
                    require(entry['need']['reason']=='compatible-readings')
                    if marker['mode']=='alternative':
                        lane='fallback'
                        start-=41
                        require(s[a:a+10]=='Otherwise,' and words[start-1][5].endswith('.')
                                and s[a-218:a-216]==words[start][5]=='If')
                    elif t['checks'][0]['kind']=='passive':
                        lane='passive'
                        require(s[marker['offset']:marker['end']]=='If' and words[start][5].isupper()
                                and words[start+1][5].isupper())
                        start+=2
                    else:
                        lane='alternate'
                        require(len(t['checks'])==2 and words[start-1][5].endswith('.'))
                else:require(entry['earlier'] and not entry['need'])
                proof=[]
                if lane=='modifier':
                    prior=Z.verified()['rows'][case]
                    start,end=prior['indices']
                    run=words[start:end]
                    require(prior['run']==g.checksum(run) and prior['case']['modifier']
                        and t['options']['modifier']['is'] is True and t['options']['modifier']['mode']=='disadvantage')
                    require(indices(marker['offset'],marker['end'])==[loc[-1]+3])
                    proof=prior['evidence']
                else:
                    run=deepcopy(words[start:end])
                    # Two disputed operators are present in the text layer
                    # and must independently match both physical line crops.
                    if lane=='fallback':run[40][5]=s[a:a+10]
                    if lane=='passive':run[0][5]=s[marker['offset']:marker['end']]
                    if lane=='alternate':
                        # The merged glyph contains a second operator. Keep
                        # the second branch outside the attempted check.
                        require(run[21][5]=='if' and run[22][5][0].isupper())
                        glyph,=[v for v in idx[k]['spans']if v[5]=='glyph'and t['end']<=v[0]<b]
                        require(F.S.K.iou(glyph[4],[run[21][0],run[21][1],run[22][2],run[22][3]])>=500)
                    page=doc[units[k]['pdf']-1]
                    try:
                        require(page.get_rotation()==0)
                        cl,_,_,ct=page.get_bbox()
                        ml,_,_,mt=page.get_mediabox()
                        renders=[(Z.raster(page,5),5,0,0),(Z.poppler(path,units[k]['pdf'],4),4,cl-ml,mt-ct)]
                    finally:page.close()
                    require(min(t[4]for t in run[1:])>=75)
                    for x,y in F.lines(run,0,len(run),minimum=59 if lane=='fallback' else 75):
                        line=run[x:y]
                        pair=[Z.compare_line(api,line,line,*params)for params in renders]
                        require(min(v['confidence']for v in pair)>=60 and max(v['confidence']for v in pair)>=75)
                        proof.append(pair)
                    for img,*_ in renders:img.close()
                p,q=loc[0]-start,loc[-1]+1-start
                z=[v[5]for v in run]
                require(' '.join(z[p:q]).rstrip(',.')==s[t['offset']:t['end']])
                terms,result=formula(lane,z,p,q,t['checks'])
                rows[key]=dict(group=r['group'],case=case,parent=g.checksum([r,entry]),unit=k,indices=[start,end],
                    raw=g.checksum(words[start:end]),reading=g.checksum(run),check=[p,q],terms=terms,scope=result,
                    evidence=proof,mode=lane,history=g.checksum(sorted(archive[case])),permissions=[],activation=None)
    finally:api[0].TessBaseAPIDelete(api[1])
    return dict(revision=l['revision'],format='decision-folios.1',inputs=INPUTS,rows=rows,authority='source-only',
        writer=None,permissions=[])

DIGEST='44dd25e23179321fed3f254ac6b4f24ea9ba8e735339cb8e2b0eaf89553faeae'
EDITION=g.checksum([F.EDITION,DIGEST])

def verified(revision):
    d=bound(NAME,DIGEST)
    require(d['revision']==revision and d['inputs']==INPUTS and d['authority']=='source-only'
            and d['writer'] is None and not d['permissions'])
    return d

def current(revision):
    data=F.current(revision)
    data.update(format='source-register.5',inputs=[F.EDITION,DIGEST])
    for group in data['groups'].values():group['edition']=EDITION
    cuts=D.verified()['held']
    for k,row in verified(revision)['rows'].items():
        group=data['groups'][str(row['group'])]
        e=group['issues'][k]
        require(g.checksum([cuts[k],e])==row['parent'] and e['state']=='withheld' and not e['permissions'])
        proof=g.checksum([EDITION,k,row])
        if e['need']:
            require(e['need']['reason']=='compatible-readings' and cuts[k]['lane']=='disputed')
            e.update(edition=DIGEST,originalHold=e['need'],need=None,comparison=proof)
            group['counts']['supplemented']+=1
            group['counts']['heldConditions']-=1
            group['counts']['without']-=1
        else:
            require(e['earlier'] and row['mode'] in ('adjacent','modifier'))
            e['boundary']=proof
    return data

class Reviewer:
    """Additional observations only. Old source tickets stay with the old reader."""
    def __init__(self,revision):
        self._source=D.R.Editor(revision)
        self._view=current(revision)
        self._data=verified(revision)
        self._original,self._samples=J._archive(revision)

    def bind(self,raw,role,group,latest):
        require(role=='source' and type(group)is int and callable(latest))
        head=latest()
        require(type(head)is str and re.fullmatch('[0-9a-f]{64}',head))
        prior=self._source.restore(raw,role,group)
        view=self._view['groups'][str(group)]
        require(view['parent']==g.checksum(prior) and view['address'][2:]==[role,group])
        tickets={}
        for k,row in self._data['rows'].items():
            if row['group']!=group:continue
            e=view['issues'][k]
            history=sorted(self._samples[row['case']])
            require(row['history']==g.checksum(history))
            key=g.checksum([EDITION,view['address'],head,k,row,e])
            offer=dict(proof=key,lane=row['mode'],terms=[g.checksum([key,t]) for t in row['terms']],permissions=[])
            samples={}
            for i,state,receipt in history:
                r=self._original[i]
                require(receipt==g.checksum(r) and r['key'][0]==row['case'] and state in ('denied','passed'))
                proof=g.checksum([key,i,state,receipt])
                samples[proof]=(dict(observation=proof,permissions=[]),r,state)
            tickets[key]=(offer,samples,None,None)
        return Comparison(head,latest,tickets)

def compare_terms(lane,terms,variant):
    # A match only classifies a printed check in the archive. A passive
    # sample for one character does not decide the party-wide quantifier.
    if lane=='adjacent':return 'separate-clause'
    if lane=='modifier':
        actual,=terms
        return 'pending' if actual is None else 'inspect' if int(actual)==variant else 'different-modifier'
    if lane=='passive':
        other,=terms
        return 'other-character' if other else 'individual-only' if other is None else 'inspect'
    if lane=='fallback':
        prior,action=terms
        if prior is True or action is False:return 'outside-check'
    else:
        require(lane=='alternate')
        attempt,alternative,other=terms
        if attempt is False or alternative is True or other is True:return 'outside-check'
    return 'pending' if None in terms else 'inspect'

class Comparison(J.Comparison):
    def compare(self,ticket,observation,facts):
        t,samples,_,_=self._lookup(ticket)
        require(type(observation)is dict and type(observation.get('observation'))is str
                and observation['observation'] in samples)
        expected,row,state=samples[observation['observation']]
        require(g.encode(expected)==g.encode(observation) and type(facts)is dict and set(facts)==set(t['terms']))
        values=[facts[k]for k in t['terms']]
        require(all(x is None or type(x)is bool for x in values))
        status=compare_terms(t['lane'],values,row['key'][2])
        kind=row['kind']
        if kind=='opt-out':history='withdrawn'
        elif kind=='missing-term':history='denied'
        else:
            require(kind=='verdict' and type(row['key'][-1])is bool)
            history='passed-check' if row['key'][-1] else 'failed-check'
        ref=None
        if kind=='verdict' and status=='inspect':ref=g.checksum([t,expected,row['expect'],values])
        return dict(history=history,disposition=state,status=status,reference=ref,
                    receipt=g.checksum([t,expected,state,status,values,ref]),writer=None,ending=None,
                    eligibility=None,decision=None,effect=None,activation=None,permissions=[])
