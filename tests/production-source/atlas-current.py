"""Compare each late change with its independent original view."""
from pathlib import Path
from collections import Counter
import sys,json,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_current as J
from atlas import require,g

def run():
    edition=J.verified()
    require(edition==J.build());rev=edition['revision']
    old=J.E.Editor(rev);writer=J.Editor(rev);reader=J.Editor(rev)
    totals=Counter();news=Counter();pending=Counter()
    def deny(f,*a):
        try:f(*a)
        except ValueError:totals['rejections']+=1;return
        raise AssertionError
    deny(J.Editor,'outdated')
    scope=J.source_index()
    byunit={u:int(n) for n,b in J.E.B.verified()['groups'].items() for u in b['units']}
    dims=J.T.dimensions()['rows']
    subjects={};seen=set();active=set()
    for tag,src in scope['holds'].items():
        ident=src['identity']
        for rows,cls in [(J.T.verified()['rows'],J.T.Reviewer),(J.T.further()['rows'],J.T.FurtherReviewer)]:
            if ident not in rows:continue
            proof=cls(rev).locate('map-citations',src['scope'],ident)
            require(ident not in seen and not proof['permissions']);seen.add(ident)
            k=src['unit'];key=g.checksum(['figure',k,tag])
            subjects[key]=(byunit[k],'written-square' if ident in dims else 'single-frame')
            active.add(proof['frame'])
    require(len(seen)==9 and active.isdisjoint(q['frame'] for q in J.T.S.assemble()['placements'].values()))
    for k,q in J.C.verified()['rows'].items():subjects[k]=(q['group'],'bounded-cell')
    for n in edition['groups']:
        group=int(n)
        for role in J.E.B.ROLES:
            prior=old.export(role,group);before=json.loads(prior)
            raw=writer.export(role,group)
            doc=reader.restore(raw,role,group)
            require(doc['parent']==g.checksum(before) and doc['original']==before['original'] and
                    doc['authority']=='reference-only' and doc['permissions']==[] and doc['edition']==J.CURRENT)
            expected={g.checksum([J.E.B.BUNDLE,rev,role,group,k]):v for k,(j,v) in subjects.items() if j==group and
                role in ('source','rule' if v=='bounded-cell' else 'map')}
            for current,earlier in zip(doc['issues'],before['issues'],strict=True):
                require({k:v for k,v in current.items() if k not in ('receipt','evidence')}==
                        {k:v for k,v in earlier.items() if k not in ('receipt','evidence')})
                require(current['receipt']!=earlier['receipt'])
                token=current['token'];label=expected.pop(token,None)
                if label:
                    require(not earlier['evidence'] and current['evidence'][0]['reading']==label)
                    news[role]+=1
                    if label=='bounded-cell':
                        accepted=0
                        for face in range(1,21):
                            try:ticket=reader.cell(raw,role,group,token,face)
                            except ValueError:continue
                            require(ticket['quantity'] is None and not ticket['permissions'])
                            accepted+=1
                        require(accepted>0);totals['ruleFaces']+=accepted
                    else:deny(reader.cell,raw,role,group,token,1)
                else:require(current['evidence']==earlier['evidence'])
                if role=='source':
                    totals['issues']+=1
                    totals['additional']+=bool(current['evidence'])
                    if current['state']=='withheld' and not current['evidence']:pending[group]+=1
            require(not expected)
            totals['views']+=1
            deny(reader.restore,prior,role,group)
            deny(old.restore,raw,role,group)
            deny(reader.restore,raw,role,(group+1)%25)
            deny(reader.restore,raw,'source' if role!='source' else 'map',group)
            deny(reader.restore,g.encode({**doc,'permissions':['reveal']}),role,group)
            if role in ('source','story') and not totals['restoredCondition']:
                options=[q for q in doc['issues'] if any(x['reading']=='condition' for x in q['evidence'])]
                if options:
                    editor,offer=reader.condition(raw,role,group,options[0]['token'])
                    require(editor.decide(offer,dict.fromkeys(offer['terms']))['status']=='pending')
                    totals['restoredCondition']+=1
    require(totals['issues']==2313 and totals['additional']==358 and totals['views']==125 and
            totals['ruleFaces']==34 and len(pending)==25 and totals['restoredCondition']==1 and
            news==dict(source=14,rule=5,map=9))
    print('PASS',json.dumps(dict(totals,newEvidence=news,heldWithoutSupplement=sum(pending.values()),
        blockedGroups=len(pending),newPlacementFrames=0),sort_keys=True))
    print('Current editor edition',J.CURRENT,'No activation, movement, payment, effect or audience changes.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[q.lineno for q in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
