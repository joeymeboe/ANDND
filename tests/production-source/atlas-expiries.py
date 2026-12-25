"""Audit optical termination proofs and scoped timing comparisons without printing sources."""
from collections import Counter
from pathlib import Path
import re
import sys
import json
import traceback
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import atlas_expiries as E
from atlas import require,pin,g


def run():
    doc=E.verified()
    require(doc==E.build() and not doc['permissions'] and doc['authority']=='comparison-only')
    old=E.A.verified()
    timing=E.P.trusted('outcome-time-review',E.T.REVIEW)
    claims=E.P.trusted('atlas-claims',E.P.CLAIMS)
    units,layout,_=E.P.L.inputs()
    lex=E.P.lexicon(units,layout)
    pages=E.P.stored()['pages']
    revision=doc['revision']
    require(all(v['revision']==revision for v in [claims,timing,old,layout]))
    require(doc['inputs']==[E.A.ALTERNATIVES,E.T.REVIEW,E.P.CLAIMS])
    marks={v['id']:v for v in claims['markers']}
    owner=old['owners']
    # Enumerate in the opposite direction, starting with timing records.
    matches={}
    for tid,t in timing['rows'].items():
        if not t.get('proof') or t['kind']=='alias':continue
        starts=[i for i in owner if marks[i]['mode']=='termination' and
                marks[i]['offset']==t['proof']['start'] and marks[i]['unit']==t['unit']]
        if starts:
            i,=starts
            require(i not in matches)
            matches[i]=tid
    require(set(matches)==set(doc['rows'])|set(doc['issues']) and len(matches)==10)
    require(Counter(doc['issues'].values())=={'alignment':2,'compound-scope':1})
    require(len(doc['rows'])==7 and not set(doc['rows'])&(set(old['pairs'])|set(old['qualifiers'])))
    unresolved=set(owner)-set(old['pairs'])-set(old['qualifiers'])-set(doc['rows'])
    require(len(unresolved)==789)
    counts=Counter()
    def deny(f,*args):
        try:f(*args)
        except ValueError:
            counts['refusals']+=1
            return
        raise AssertionError
    deny(E.Comparison,'player',revision,1)
    deny(E.Comparison,'editor',revision+'!',1)
    deny(E.Comparison,'editor',revision,False)
    deny(E.Comparison,'editor',revision,25)
    readers=[E.Comparison('editor',revision,j) for j in range(25)]
    groups={i:{offer['token']:offer for offer in reader.cases()} for i,reader in enumerate(readers)}
    for i,entry in owner.items():
        deny(readers[entry['group']].offer,i)
        if i not in matches:continue
        m=marks[i];k=m['unit']
        a,b=m['span'];x=m['offset'];body=units[k]['text']
        require(body[x:m['end']].lower()=='until' and pin(body[a:b])==m['sentence'])
        t=timing['rows'][matches[i]]
        z=t['proof']['end']
        gates=[v for v in claims['markers'] if v['unit']==k and v['span']==[a,b] and v['kind']=='condition']
        if i in doc['issues']:
            if doc['issues'][i]=='compound-scope':require(len(gates)>1)
            else:
                whole=E.span(pages[k],lex[k],body,a,b)
                require(not whole or not whole['proof']['allOptical'])
            continue
        require(gates==[m] and m['related']==[] and not any(a<=q['start']<b for q in pages[k]['headings']))
        row=doc['rows'][i]
        require(row['unit']==k and row['owner']==g.checksum(entry) and row['group']==entry['group'])
        require(row['time']==matches[i] and row['source']==g.checksum(t))
        def check_span(value,left,right):
            phrase=body[left:right].strip(' ,.')
            first=body.index(phrase,left,right)
            last=first+len(phrase)
            require(value['start']==first and value['end']==last and value['pin']==pin(phrase))
            proof=value['proof']
            lo,hi=proof['indices']
            spans=lex[k]['spans'][lo:hi]
            require(proof['span']==[first,last] and all(v[5]=='optical' for v in spans))
            require(proof['matches']==len(spans)>0 and proof['identity']==g.checksum(spans))
            require(proof['allOptical'] and not any(lo<=j<hi for j,_ in pages[k]['exceptions']))
            counts['proofs']+=1
        check_span(row['proof'],a,b)
        check_span(t['proof'],x,z)
        first=a
        if row['gate']:
            require(body[a:x].count(',')==1 and body[a:x].startswith('Once '))
            cut=body.index(',',a,x)
            check_span(row['gate'],a,cut)
            first=cut+2
            tokens=body[first:x].casefold().replace('’',"'").split()
            require(tokens[0] in ('the','this') and tokens[-1]=='again' and
                    any(t in ("can't",'cannot') and tokens[j+1]=='be' for j,t in enumerate(tokens[:-1])))
            require(row['mode']=='repeat-limit' and t['next'] and not row['tail'])
        elif row['tail']:
            require(row['mode']=='limit-only' and body[z:z+2]==', ')
            check_span(row['tail'],z+2,b-1)
        else:require(row['mode']=='named-limit' and t['relation']=='until' and not t['next'])
        if not row['tail']:require(body[z:b]=='.')
        check_span(row['assertion'],first,x)
        counts[row['mode']]+=1
        group=row['group'];reader=readers[group]
        token=g.checksum([E.EXPIRIES,'editor',revision,group,i,row])
        ticket=groups[group].pop(token)
        require(ticket['premise']==(row['gate'] or row['assertion'])['pin'])
        key=ticket['boundary']
        if t['kind']=='anchor':
            require(ticket['domain']=='anchor' and ticket['occurrence']==('next' if t['next'] else 'named'))
            choices=[dict(boundary=key,position=v,occurrence=ticket['occurrence']) for v in (-1,0,1)]
            for bad in (2,-2,False,0.5,None):
                deny(reader.decide,ticket,True,dict(choices[0],position=bad))
            deny(reader.decide,ticket,True,dict(choices[0],occurrence='named' if t['next'] else 'next'))
            deny(reader.decide,ticket,True,dict(boundary=key,seconds=0))
        else:
            require(t['relation']=='elapsed' and ticket['domain']=='second')
            n=int(re.search(r'\b\d+\b',body[x:z])[0])
            factor={'second':1,'minute':60,'hour':3600,'day':86400,'week':604800}
            scale,=[s for u,s in factor.items() if re.search(r'\b'+u+r's?\b',body[x:z],re.I)]
            choices=[dict(boundary=key,seconds=n*scale+v) for v in (-1,0,1)]
            for bad in (2**53,-1,False,0.5,None):
                deny(reader.decide,ticket,True,dict(boundary=key,seconds=bad))
            deny(reader.decide,ticket,True,dict(boundary=key,position=0,occurrence='next'))
        counts[ticket['domain']]+=1
        for observation,position in zip(choices+[None],['before','at-limit','after','pending']):
            for active in [False,True,None]:
                answer=reader.decide(ticket,active,observation)
                status=position if active else ('pending' if active is None else 'not-established')
                require(answer==dict(permissions=[],tailHeld=bool(row['tail']),status=status,
                    comparison=row['assertion']['pin'] if status=='before' else None))
                counts['comparisons']+=1
        foreign=readers[(group+1)%25]
        deny(foreign.decide,ticket,True,choices[0])
        deny(reader.decide,ticket,True,dict(choices[0],boundary='wrong'))
        deny(reader.decide,ticket,True,dict(choices[0],authorize=True))
        deny(reader.decide,dict(ticket,premise='wrong'),True,choices[0])
        for bad in (0,1,'true',{},[]):deny(reader.decide,ticket,bad,choices[0])
    require(not any(groups.values()))
    counts.update(matches=len(matches),remaining=len(unresolved),groups=len({r['group'] for r in doc['rows'].values()}),
                  deferred=len(doc['issues']),permissions=0,liveCalls=0)
    print('PASS',json.dumps(dict(counts),sort_keys=True))
    print('No actor binding, calendar prediction, activation, additional use or follow-on effect.')


if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        raise SystemExit(1) from None
