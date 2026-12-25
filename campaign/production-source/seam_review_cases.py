"""Private comparison overlay on the sealed #25 rehearsal.

A newly located check may be in the predicate, or in the result. Neither
role asserts the condition. A verdict direction never supplies its effects.
"""
from hashlib import sha256
from pathlib import Path

import atlas_branchbook as book
import atlas_heading_cases as headings
import atlas_verdict as directions
import atlas_wrapped as wrapped
from atlas import g,require,trusted
from atlas_wrapped import D,P
from connection_obligations import INTRO
from seam_review import BASE,MATRIX,pinned,seal

COVERAGE='19d81daecad6a57982aab2d9e175f1cefa7f17198a36e447eeeaa8544ad30835'
PARENTS=[MATRIX,COVERAGE,book.BRANCHBOOK,book.REGIONS,INTRO,P.CLAIMS,P.PREDICATES,D.B.BUNDLE,
         D.ADDENDUM,wrapped.WRAPPED,headings.CASES,directions.outcomes.SOURCE,
         directions.outcomes.PIN,directions.VERDICT]


def prior():
    def read(pin):
        return pinned(BASE/('connection-'+pin+'.json'),pin)
    matrix,coverage=read(MATRIX),read(COVERAGE)
    require(coverage['basis']==MATRIX and coverage['revision']==matrix['revision'])
    require(coverage['permissions']==matrix['permissions']==[] and
            matrix['authority']==coverage['authority']=='authoring-only')
    require(set(coverage['observations'])==set(matrix['rows']))
    root=Path(__file__).resolve().parents[2]
    for name,expected in coverage['inputs'].items():
        f=root/name
        require(f.resolve()==f and f.is_relative_to(root) and sha256(f.read_bytes()).hexdigest()==expected)
    for k,row in matrix['rows'].items():
        require(k==seal([row['kind'],row['key']]))
        require((coverage['observations'][k]=='unresolved')==(row['gap'] is not None))
    return matrix,coverage


def context_role(rule,q,marker):
    """No partial span, compound, or licensing inference."""
    require(rule['unit']==q['unit']==marker['unit'] and rule['source']==q['evidence']['pin'])
    require(marker['related']==[q['id']] and rule['operators']==[marker['mode']]==['positive'])
    require(len(rule['terms'])==len(rule['cues'])==1 and not rule['otherwise'])
    cue,term,result=rule['cues'][0],rule['terms'][0],rule['consequence']
    require(cue['start']==marker['offset'] and cue['end']==marker['end'])
    entire=rule['complete']
    require(marker['span'][0]<=entire['start']<entire['end']<=marker['span'][1])
    for part in (cue,term,result):
        require(entire['start']<=part['start']<part['end']<=entire['end'] and not part.get('missing'))
    require(q['evidence']['start']==q['offset'] and q['evidence']['end']==q['end'])
    contains=lambda part:part['start']<=q['offset']<q['end']<=part['end']
    require(contains(term)!=contains(result) and (term['end']<=result['start'] or result['end']<=term['start']))
    return 'predicate' if contains(term) else 'result'


def located(bundle,addendum,markers,predicates,lines,titles):
    records={r['id']:(int(n),r) for n,b in bundle['groups'].items() for r in b['records']}
    old={e['entry']:(int(n),e) for n,rr in addendum['groups'].items() for e in rr}
    keys={g.checksum(['cue-condition',m['unit'],i]):i for i,m in markers.items() if m['kind']=='condition'}
    hits={}
    for kind,doc in [('wrapped',lines),('heading',titles)]:
        for sid,r in doc['rows'].items():
            entries=r['prior'] if kind=='wrapped' else {r['previous']:r['prior']}
            for k,h in entries.items():
                i=keys[k];m=markers[i];n,original=records[k];group,change=old[k]
                require(n==group==r['group'] and r['unit']==original['unit']==m['unit'])
                require(original['kind']=='cue-condition' and original['state']=='withheld')
                require(original['role']==change['owner']=='story' and original['source']==g.checksum([m,None]))
                require(h==g.checksum(change) and change['prior']==g.checksum(original)
                        and change['reading']=='unresolved' and predicates['held'][i]['context']==sid)
                require(i not in hits)
                hits[i]=(kind,sid,r,k)
    return hits


def attachment(q,marker,direction):
    """The sole new regional direction must agree with its original check."""
    require(direction['mode']=='regional' and direction['decision']==q['id'] and not direction['permissions'])
    require(direction['unit']==q['unit']==marker['unit'] and q['record']==direction['record'])
    require(q['checks']==[direction['option']] and direction['passes'] is (marker['direction']=='pass'))
    require(q['offset']==direction['threshold']['start'] and q['end']==direction['threshold']['end'])
    require(q['end']<=direction['verdict']['start']==marker['evidence']['start'])
    require(marker['evidence']['end']<=direction['verdict']['end'])


class Supplement:
    def __init__(self):
        matrix,coverage=prior()
        baseline=book.read();regional=trusted('regions-v2',book.REGIONS)
        claims=trusted('atlas-claims',P.CLAIMS)
        bundle,addendum,predicates=D.B.verified(),D.verified(),P.verified()
        lines,titles=wrapped.verified(),headings.verified()
        sources=trusted('outcome-sources',directions.outcomes.SOURCE)
        earlier=directions.outcomes.verified()
        later=directions.verified()
        for doc in [baseline,claims,bundle,addendum,predicates,lines,titles,sources,earlier,later]:
            require(doc['revision']==matrix['revision'] and doc['permissions']==[])
        require(regional['authority']=='rehearsal-only' and book.REGIONS in matrix['parents'])
        require(not earlier['approvedEndings'] and not later['approvedEndings'])
        require(all(d['authority']=='comparison-only' for d in (addendum,lines,titles,earlier,later)))
        require(lines['inputs']==[*wrapped.PARENTS,wrapped.CROPS] and titles['inputs']==headings.INPUTS
                and later['inputs']==directions.INPUTS and addendum['parents']==D.PARENTS)
        self.rows=matrix['rows']
        self.status=coverage['observations']
        self.version=matrix['revision']
        self.revision=seal([self.version,PARENTS])
        markers={q['id']:q for q in claims['markers']}
        changes=located(bundle,addendum,markers,predicates,lines,titles)
        require(len(changes)==127)
        # Test the old alternatives and their *immediate* antecedents. A
        # shared region or page is never sufficient to match either one.
        held=baseline['alternatives']['held']
        require(len(held)==71 and not changes.keys()&held.keys())
        adjacent={(markers[k]['unit'],markers[k]['span'][0]-1) for k in held}
        require(all((markers[i]['unit'],markers[i]['span'][1]) not in adjacent for i in changes))
        for k,reason in held.items():
            row=self.rows[seal(['held-clause',k])]
            require(row['gap']==reason and row['source']==seal(reason) and row['owner']==19)
        intro=trusted('intro',INTRO)
        for case in intro['cases']:
            # Even a matching bare offset would require a source and group
            # comparison. None is present for this revision.
            require(all(case['source']['offset']!=markers[i]['offset'] for i in changes))
        tests={q['id']:q for q in regional['tests']}
        self.contexts={};self.outstanding=set()
        existing={i:rule for rule in predicates['added'].values() for i in rule['ids']}
        for name,b in baseline['rows'].items():
            q=tests[name]
            for c in b['conditions']:
                if c['role']!='unresolved':continue
                i=c['marker']
                if i in changes:
                    kind,sid,r,entry=changes[i]
                elif i in existing:
                    kind,sid,r,entry='prior',None,existing[i],None
                else:
                    self.outstanding.add(i)
                    continue
                require(b['conditions']==[c] and b['record']==q['record'] and q['state']=='bounded')
                require(b['unit']==q['unit'] and b['region']==q['region'])
                role=context_role(r,q,markers[i])
                for k,x in self.rows.items():
                    exp=x['expect']
                    if not isinstance(exp,dict) or exp.get('via')!=name:continue
                    require(x['kind'] in ('verdict','opt-out','missing-term') and x['source']==seal(q))
                    require(x['key'][0]==name and k not in self.contexts and self.status[k] in ('passed','denied'))
                    if x['kind']!='missing-term':
                        require(exp['context']==[c] and exp['evidence']==b['source'] and exp['guard']==b['guards']
                                and exp['terms']==b['requirements'] and exp['dc']==q['checks'][x['key'][1]]['dc'])
                    self.contexts[k]=dict(kind=kind,role=role,rule=r,marker=i,entry=entry,context=sid)
        old={v['id']:v for v in earlier['verdicts']}
        extras={v['id']:v for v in claims['extras']}
        cues={c['id']:c for c in regional['obligations']}
        self.cues={}
        # Use the witnessed legacy marker relation. Regional cue IDs and
        # source IDs intentionally use different namespaces.
        for spot in sources['markers']:
            i=spot['id'];s=markers[i];c=cues.pop(spot['marker'])
            target=seal(['cue',c['id']]);x=self.rows[target]
            require(x['gap']=='unassigned' and x['source']==seal(c) and c['authority']=='unassigned')
            require(spot['state']=='withheld' and all(spot[k]==c[k] for k in ('unit','region','kind','direction','evidence')))
            require(s['unit']==c['unit'] and s['kind']==c['kind'] and s['offset']==c['evidence']['start']
                    and s['end']==c['evidence']['end'])
            if c['kind']=='delayed':
                require(x['owner']==23 and i not in old and i not in later['rows'])
                continue
            v=old.pop(i);a=later['rows'].get(i)
            require(x['owner']==24 and not v['permissions'] and v['review']==g.checksum(spot))
            require(v['direction']==c['direction'] and c['direction'] in ('pass','fail'))
            yes=c['direction']=='pass'
            decision=None
            if a:
                require(not v['binding'] and a['source']==g.checksum(v) and not a['permissions'])
                require(a['passes'] is yes and a['unit']==c['unit'] and a['region']==c['region'])
                require(a['story']==g.checksum(['cue-outcome',s['unit'],i]))
                mode=a['mode'];option=a['option']
                if mode=='regional':
                    decision=a['decision']
                    attachment(tests[decision],spot,a)
                    opposite,=[q for q in earlier['verdicts'] if g.checksum(q)==a['opposite']]
                    require(opposite['binding']['decision']==decision and opposite['direction']!=c['direction'])
                elif mode=='extra':
                    extra=extras[a['check']]
                    require(g.checksum(extra)==a['record'] and extra['unit']==a['unit'] and extra['options']==[option]
                            and extra['state']=='check-only' and a['excluded'] and a['check'] not in tests)
                else:
                    require(mode=='compact' and a['independent'] and a['entry'] not in tests)
            else:
                b=v['binding']
                require(b and v['disposition']=='verdict-only')
                mode=b['stage'];decision=b['decision'];q=tests[decision]
                option,=q['checks']
                require(q['record']==b['record'] and q['unit']==c['unit'] and option['kind']=='save')
            # A repeat cue is deliberately separate from the first test.
            related=[]
            if decision and mode!='repeat':
                related=[k for k,y in self.rows.items() if y['kind']=='verdict' and y['key'][0]==decision
                         and y['key'][-1] is yes]
                require(related)
                for key in related:
                    y=self.rows[key]
                    require(y['source']==seal(tests[decision]) and self.status[key]=='passed'
                            and y['expect']['dc']==option['dc'] and y['expect']['total']==option['dc']-int(not yes))
            self.cues[target]=dict(mode=mode,yes=yes,dc=option['dc'],links=sorted(related),
                                    source=seal([spot,v,a]),new=bool(a))
        require(not cues and not old and len(self.cues)==25 and sum(v['new'] for v in self.cues.values())==3)

    def ticket(self,key):
        require(type(key) is str)
        table=self.contexts if key in self.contexts else self.cues
        require(key in table and (table is self.contexts or table[key]['links']))
        return dict(key=key,authority='comparison-only',permissions=[],
                    receipt=seal([self.revision,self.rows[key],self.status[key],table[key]]))

    def observed(self,key):
        """Issue only an existing pass, refusal or withdrawal in this matrix."""
        require(type(key) is str and key in self.rows)
        row=self.rows[key]
        require(row['kind'] in ('verdict','opt-out','missing-term') and self.status[key] in ('passed','denied'))
        return dict(observation=key,permissions=[],proof=seal([COVERAGE,key,row,self.status[key]]))

    def compare(self,ticket,sample):
        require(type(ticket) is dict and g.encode(ticket)==g.encode(self.ticket(ticket.get('key'))))
        k=ticket['key']
        ref=None
        if k in self.contexts:
            r=self.contexts[k]['rule']
            require(sample is None or type(sample) is bool)
            status,probe=P.evaluate(r,{r['terms'][0]['pin']:sample})
            if probe is not None:ref=seal([ticket,probe])
        else:
            r=self.cues[k]
            require(type(sample) is dict and g.encode(sample)==g.encode(self.observed(sample.get('observation'))))
            key=sample['observation']
            row=self.rows[key]
            decision=self.rows[r['links'][0]]['key'][0]
            require(row['key'][0]==decision)
            if row['kind']=='verdict':
                require((key in r['links'])==((row['expect']['total']>=r['dc'])==r['yes']))
                status='match' if key in r['links'] else 'opposite'
            else:
                status='no-verdict'
            if status=='match':ref=seal([ticket,r['source'],r['links']])
        return dict(status=status,comparison=ref,authority='comparison-only',permissions=[],
                    effect=None,disposition=self.status[k])
