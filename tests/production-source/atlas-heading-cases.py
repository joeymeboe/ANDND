"""Start from the title inventory and confirm exactly the following conditional."""
import traceback,sys,json,re
from collections import Counter
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_heading_cases as H
from atlas import require,L,g,pin

def run():
    table=H.verified()
    require(table==H.build())
    units,l,_=L.inputs()
    sites=H.P.stored()['pages'];contexts=H.P.checked()['contexts']
    outstanding=H.pending();stats=Counter()
    rev=l['revision'];index=H.D.B.Curator(rev);prior=H.D.Supplement(rev)
    review=H.Reader(rev);earlier=H.W.Reader(rev)
    def deny(f,*a):
        try:f(*a)
        except ValueError:stats['rejected']+=1;return
        raise AssertionError
    deny(H.Reader,'other')
    bykey={}
    for sid,v in table['rows'].items():
        k=v['unit'];u=units[k];body=u['text']
        n,r=outstanding.pop(v['previous'])
        require(g.checksum(r)==v['prior'] and v['group']==n and v['source']==u['pin'])
        require(contexts[sid]['sentence']==v['clause'])
        head,=[h for h in sites[k]['headings'] if g.checksum(h)==v['title']]
        heading,=[tag for i,tag in u['headings'] if i==head['line']]
        require(pin(heading)==head['token'] and head['status']=='located')
        first=head['end']
        while first<len(body) and body[first].isspace():first+=1
        cue,=v['cues'];cause,=v['terms'];effect=v['consequence']
        require(cue['start']==v['complete']['start']==first and body[first].isupper())
        require(body[cue['end']:cause['start']].isspace() and not (cause['missing'] or cue['missing']))
        require(body[cause['end']:effect['start']].strip().strip(')"’”')==',')
        require(cause['pin']==pin(body[cause['start']:cause['end']]) and effect['pin']==pin(body[effect['start']:effect['end']]))
        op=body[first:cue['end']].casefold()
        require(v['operators']==[{'if':'positive','unless':'exception'}[op]])
        if v['directive']:
            require(re.search(r'\b(?:read|paraphrase)\b',body[effect['start']:effect['end']],re.I))
        bykey[v['previous']]=v
        stats['openingRepairs']+=len(v['repairs'])
        stats['directives']+=v['directive']
    seen=set()
    for name in H.D.verified()['groups']:
        n=int(name)
        for role in H.D.B.ROLES:
            raw=index.export(role,n);changes=prior.export(raw,role,n)
            old=earlier.bind(role,n,raw,changes)
            view=review.bind(role,n,raw,changes)
            deny(review.bind,role,n,raw+b'\n',changes)
            deny(review.bind,role,n,raw,changes+b'\n')
            expected={g.checksum([H.D.B.BUNDLE,rev,role,n,j]):r for j,r in bykey.items() if r['group']==n and role in ('story','source')}
            require({t for q in old.offers() for t in q['entries']}.isdisjoint(expected))
            require({q['entries'][0] for q in view.offers()}==expected.keys())
            stats['views']+=1
            for offer in view.offers():
                token,=offer['entries'];term,=offer['terms']
                require(token not in seen);seen.add(token)
                r=expected[token];exception=r['operators']==['exception']
                for value in [True,False,None]:
                    status=('pending' if value is None else ('exception' if exception else 'unwritten')
                            if value==exception else 'reading-trigger' if r['directive'] else 'inspect')
                    ref=g.checksum([offer,r['consequence']['pin']]) if status=='inspect' else None
                    observed=view.decide(offer,{term:value})
                    require(observed==dict(status=status,comparison=ref,permissions=[]))
                    require(view.decide(json.loads(g.encode(offer)),{term:value})==observed)
                    stats['comparisons']+=1
                deny(old.decide,offer,{term:False})
                deny(view.decide,offer,{term:1})
                deny(view.decide,offer,{term:False,'other':True})
                deny(view.decide,{**offer,'entries':[]},{term:False})
                deny(view.decide,{**offer,'authority':'reveal'},{term:True})
                stats[role]+=1
    require(stats['story']==stats['source']==len(bykey)==58)
    remaining=Counter(r['mode'] for n,r in outstanding.values())
    print('PASS',json.dumps(dict(stats,remaining=len(outstanding),byReason=remaining),sort_keys=True))
    print('Editor only',H.CASES,'No directive text, play rights, disclosure or gameplay.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
