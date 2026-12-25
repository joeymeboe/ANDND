from pathlib import Path
import sys,traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root/'private/campaigns/production-source'),str(root)]
import faction_sources35 as S
import faction_review35 as F
from atlas import require,g,L,pin

def test():
    d=F.verified();require(d==S.build())
    u,l,_=L.inputs()
    role='editor';rev=d['revision'];old=F.A.politics()
    def text(r):
        q=u[r['unit']];s=r['span'];require(not s['missing'] and q['pin']==r['source'])
        segment=q['text'][s['start']:s['end']]
        require(pin(segment)==s['pin'])
        return segment
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:return 1
        raise AssertionError
    sub=d['subjects'];cohort=sub['collective']
    require(cohort['count']==5 and cohort['individuals'] is None and len(d['responses'])==2)
    citations=[d['identity'],sub['membership'],d['aim']['evidence'],cohort['proof']]
    citations.extend(r['evidence'] for r in d['responses'].values())
    require(len({r['subject']['pin'] for r in citations})==1 and all(text(r) for r in citations))
    require(len({r['unit']for r in citations})>=3 and all(not r['permissions'] for r in citations))
    require(pin(text(sub['membership']).split(' (')[0])==text_owner(d,u))
    primary=d['original'];secondary=d['group'];member=sub['local']
    n=decisions=restored=0
    cases=list(d['responses'])
    for i,case in enumerate(cases):
        head=g.checksum(['synthetic',i])
        reader=F.Review(rev,role,case,head)
        n+=deny(F.Review,rev,'player',case,head)+deny(F.Review,'other',role,case,head)
        for bad in [sub['template'],old['service'],*old['membership']]:
            n+=deny(reader.offer,secondary,bad)
        for bad in [member,*old['service']]:n+=deny(reader.offer,primary,bad)
        event=set()
        for group,actor in [(primary,m) for m in old['membership']]+[(secondary,member)]:
            ticket=reader.offer(group,actor);event.add(ticket['event'])
            for fact in (None,False,True):
                answer=reader.compare(group,actor,ticket,fact,head)
                require(not answer['permissions'] and not answer['recipients'] and answer['charge'] is None)
                expected='no-matching-policy' if group==primary else 'pending' if fact is None else 'conditional-reference' if fact else 'unwritten'
                require(answer['status']==expected and bool(answer['reference'])==(expected=='conditional-reference'))
                decisions+=1
                require(F.Review(rev,role,case,head).compare(group,actor,ticket,fact,head)==answer)
                restored+=1
            for bad in [dict(ticket,permissions=['speak']),dict(ticket,recipients=[actor]),
                        dict(ticket,resources=1),dict(ticket,action='issue')]:
                n+=deny(reader.compare,group,actor,bad,True,head)
            n+=deny(reader.compare,group,actor,ticket,1,head)
            n+=deny(reader.compare,group,actor,ticket,True,'other')
            n+=deny(F.Review(rev,role,cases[1-i],head).compare,group,actor,ticket,True,head)
        require(len(event)==1)
    print('PASS',F.DIGEST,'second group identity, member declaration, separate cohort, aim and two conditional references.')
    print('PASS',decisions,'comparisons across both groups,',restored,'restores,',n,'refusals. No actions, shared reports, funding or membership changes.')

def text_owner(d,u):
    row=d['subjects']['membership']
    text=u[row['unit']]['text']
    key=row['span']['start']
    name=' '.join(text[key:].split()[:2])
    require(d['subjects']['local']==g.checksum([d['group'],pin(name),row]))
    return pin(name)

if __name__=='__main__':
    try:test()
    except Exception as e:
        print(type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
