"""Offline checks, source isolation and aggregate counts only."""
from collections import Counter,defaultdict
from itertools import combinations
from pathlib import Path
from subprocess import PIPE,Popen,run
import argparse,json,os,re,sys,traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_outcomes as A
from actor_outcomes import L,require,g
from atlas_clauses import END
from atlas import pin

def check():
    packet=A.verified()
    require(packet==A.build() and not packet['approvedEndings'] and not packet['permissions'])
    previous=A.trusted('outcome-sources',A.SOURCE)
    units,layout,_=L.inputs()
    expected={}
    for k,u in units.items():
        if 'story.ending' not in u['flags']:continue
        text=u['text']
        for match in re.finditer(r'[^.!?]+[.!?]|[^.!?]+$',text):
            hits=[(a.start(),a.end()) for a in END.finditer(text,*match.span())]
            if hits:expected[(k,*match.span())]=hits
    records=packet['records'];verdicts=packet['verdicts'];controls=packet['controls']
    prior={z['id']:z for z in previous['scopes']}
    archive={q['id']:q for q in previous['markers'] if q['kind']=='outcome'}
    combined=records+verdicts+controls
    require(len({r['id'] for r in combined})==len(combined)==102)
    require(len({r['review'] for r in combined})==len(combined))
    require(all(len(r['review'])==64 and r['disposition'] and r['owner'] and r['scope']
                and not r['permissions'] for r in combined))
    review=Counter(contradictions=0,missingDispositions=0,privateEndings=0,approvedActions=0)
    groups=defaultdict(list)
    for row in records:
        z=prior.pop(row['id']);k=z['unit'];context=z['context'];a,b=context['start'],context['end']
        body=units[k]['text']
        require(context['digest']==pin(body[a:b]) and row['evidence']==g.checksum(z))
        require(row['unit']==k and row['review']==z['evidence'] and row['priority'] is row['eligibility'] is None)
        hits=expected.pop((k,a,b))
        require([(q['source']['start'],q['source']['end']) for q in row['tokens']]==hits)
        for t,(l,h) in zip(row['tokens'],hits,strict=True):
            require(pin(body[l:h])==t['source']['digest'])
            review['literalCues']+=1
        review['verifiedCuePositions']+=int(all(q['position'] and q['position']['proof']['allOptical'] for q in row['tokens']))
        review['positionedContexts']+=int(bool(row['location']))
        review['fullOpticalContexts']+=int(bool(row['location'] and row['location']['proof']['allOptical']))
        review['contextsWithActorReferences']+=bool(row['mentions'])
        review['allReferences']+=len(row['mentions'])
        review['unresolvedConditionTerms']+=len(row['held'])
        if row['disposition']=='ongoing':require(len(row['lifecycle'])==1 and row['scope']=='actor')
        elif row['disposition']=='excluded':require(len(row['roles'])==1 and not row['lifecycle'])
        else:require(row['disposition']=='withheld' and not row['roles'] and not row['lifecycle'])
        if row['section']:require(row['disposition']=='withheld' and row['scope']=='play')
        groups[row['group']].append(row)
    require(not expected and not prior)
    import outcome_time_review as timing
    late=A.trusted('outcome-time-review',timing.REVIEW)
    for q in records:
        for token in q['clocks']:
            if token['fixed']:continue
            current=late['rows'][token['id']]
            require(current['clock']=='month')
            amount=current['value']*current['scale']
            for offset in [-1,0,1]:
                position=A.calendar('editor',layout['revision'],q['id'],amount+offset)
                require(position==dict(position=offset,permissions=[],terminal=False))
                review['monthComparisons']+=1
            for who,ticks in [('player',amount),('editor',-1),('editor',True)]:
                try:A.calendar(who,layout['revision'],q['id'],ticks)
                except ValueError:review['calendarRefusals']+=1
                else:raise AssertionError()
    require(review['monthComparisons']==3)
    receipts=set()
    for v in verdicts:
        q=archive.pop(v['id'])
        require(g.checksum(q)==v['review'] and q['direction']==v['direction'])
        if v['binding']:
            b=v['binding']
            key=(b['decision'],b['stage'],v['direction'])
            require(key not in receipts and v['disposition']=='verdict-only')
            receipts.add(key)
            review['priorComparisons' if v['prior'] else 'addedComparisons']+=1
        else:require(v['disposition']=='withheld')
    require(not archive and len(receipts)==22)
    scopes=Counter(r['scope'] for r in records)
    require(scopes==dict(actor=11,play=16,party=8,scene=10,unresolved=15))
    require(Counter(v['disposition'] for v in records)==dict(ongoing=2,excluded=9,withheld=49))
    require(all((q['authority'] in (A.PUBLIC,A.TRIALS))==(q['disposition']=='public-only') for q in controls))
    require(all(q['authority']==A.PUBLIC for q in controls if q['type'] in ('terminal','setback')))
    review.update(contexts=len(records),directions=len(verdicts),controlRows=len(controls),groups=len(groups))
    return dict(register=review,contextsByScope=scopes,contextsByDisposition=Counter(r['disposition'] for r in records),
       verdictsByDisposition=Counter(r['disposition'] for r in verdicts),
       controls=Counter(r['type'] for r in controls),comparisons=exercise(groups,layout['revision']))

def exercise(groups,revision):
    stats=Counter()
    def blocked(f):
        try:f()
        except ValueError:stats['refusals']+=1
        else:raise AssertionError()
    for group,rows in groups.items():
        blocked(lambda:A.Review('player',revision,group))
        blocked(lambda:A.Review('editor','stale',group))
        service=A.Review('editor',revision,group)
        outside=next(x for g,other in groups.items() if g!=group for x in other)
        blocked(lambda:service.offer(outside['id']))
        pair=[]
        for row in rows:
            ticket=service.offer(row['id'])
            blocked(lambda:service.compare({**ticket,'receipt':'changed'},{}))
            blocked(lambda:service.compare(ticket,{'unexpected':True}))
            def supplied(value):
                return {t['identifier']:{k:value for k in t['terms']} for t in ticket['gates']}
            pair.append((ticket,supplied(None)))
            for value in ([False,None,True] if row['gates'] else [None]):
                data=supplied(value)
                reply=service.compare(ticket,data)
                require(reply==service.compare(ticket,data) and not reply['terminal'] and not reply['permissions'] and
                        reply['unparsed']==len(row['held']) and reply['status']==row['disposition'])
                stats['consistentRestores']+=1
                if row['gates']:
                    state,=reply['comparisons']
                    if value is None:require(state=='pending')
                    elif value:require(state in ('inspect','reading-trigger'))
                    else:require(state in ('no-inference','unwritten'))
                    stats['termComparisons']+=1
                else:require(not reply['comparisons'])
            if row['gates']:
                blocked(lambda:service.compare(ticket,{}))
                blocked(lambda:service.compare(ticket,supplied(1)))
                blocked(lambda:service.compare({**ticket,'gates':[]},{}))
        blocked(lambda:service.simultaneous([]))
        blocked(lambda:service.simultaneous([pair[0],pair[0]]))
        require(service.simultaneous(pair[:1])['status']=='review')
        # These are stress cases within a source group. They do not imply
        # the underlying events are simultaneously reachable.
        for a,b in combinations(pair,2):
            decision=service.simultaneous([a,b])
            require(decision==service.simultaneous([b,a]) and decision['status']=='priority-unresolved'
                    and not decision['terminal'] and not decision['approved'] and not decision['permissions'])
            stats['withheldPairPermutations']+=2
    require(stats['termComparisons']==15)
    return stats

def replay():
    # Use the existing actor writer to emit disposable histories privately.
    js=Path(__file__).with_suffix('.cjs')
    read,write=os.pipe()
    try:
        with Popen(['node',str(js.with_name('actor-specials.cjs')),'--produce',str(write)],
                   pass_fds=(write,),stdout=PIPE,stderr=PIPE) as producer:
            os.close(write);write=None
            with os.fdopen(read,'rb') as src:
                read=None
                out=run(['node',str(js)],stdin=src,capture_output=True,timeout=60)
            if out.returncode:
                lines=re.findall(rb'[a-z_-]+\.cjs:[0-9]+',out.stderr)
                raise SystemExit('Check failed. '+' '.join(s.decode() for s in lines[:5]))
            printed,err=producer.communicate(timeout=15)
            require(not producer.returncode and not printed and not err and not out.stderr)
            counts=json.loads(out.stdout)
            require(all(type(n) is int and 0<=n<10000 for n in counts.values()))
            require(counts['directions']==21 and counts['repeatPass']==1 and counts['permissions']==0)
            return counts
    finally:
        if read is not None:os.close(read)
        if write is not None:os.close(write)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        report=check()
        report['history']=replay()
        text=json.dumps(report,sort_keys=True,indent=2)+'\n'
        if args.evidence:
            target=ROOT/'evidence/production/24/actor_outcomes.log'
            if target.exists():require(target.read_text()==text)
            else:target.write_text(text)
        print(text,end='')
    except Exception as err:
        frames=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Outcome check failed. '+type(err).__name__+' '+str(frames)) from None
