"""Outcome evidence for the restricted source editor, never an ending writer."""
from atlas import g,L,require,trusted
from atlas_rulebook import bound
import atlas_predicates as P
import atlas_extensions as T
import actor_outcomes as O

NAME='outcome-review35'
DIGEST="7488ccae414c8d08f29215f434a9a2ce64ca609ca7592fd510e35c2e5d47d881"
INPUTS=[O.PIN,O.SOURCE,P.PREDICATES,P.CONDITIONS,P.CLAIMS,T.J.CURRENT,T.DIGEST]

def build():
    old=O.verified();source=trusted('outcome-sources',O.SOURCE)
    more=T.verified();base=P.checked();rules=P.verified()
    units,layout,_=L.inputs();rev=layout['revision']
    require(all(x['revision']==rev and not x['permissions'] for x in [old,source,more,rules]))
    require(not old['approvedEndings'] and len(old['records'])==60)
    contexts={z['id']:z['context'] for z in source['scopes']}
    markers={r['id']:r for r in trusted('atlas-claims',P.CLAIMS)['markers']}
    index={i:sid for sid,r in more['rows'].items() for i in r['prior']}
    joins={};sections={}
    for r in old['records']:
        require(r['eligibility'] is None and r['priority'] is None and not r['permissions'])
        if r['scope']=='play':
            require(r['disposition']=='withheld' and r['section'])
            sections[r['id']]=dict(heading=bool(r['headers']),basis=g.checksum(r))
        for m in r['held']:
            i=m['id'];k=r['unit'];key=g.checksum(['cue-condition',k,i])
            require(m['source']==g.checksum(rules['held'][i]))
            if key not in index:continue
            sid=index[key];proposal=more['rows'][sid]
            require(rules['held'][i]['context']==sid and proposal['unit']==k and proposal['group']==r['group'])
            require(set(proposal['prior'])=={key} and len(r['held'])==1 and not r['gates'])
            require(proposal['mode']=='positive' and len(proposal['terms'])==1 and not proposal['permissions'])
            require(proposal['context']==markers[i]['sentence'] and markers[i]['unit']==k)
            joins[key]=dict(group=r['group'],row=g.checksum(r),claim=g.checksum(proposal),marker=m['source'],
                            owner=r['scope'],classification=r['disposition'],permissions=[])
    require(len(joins)==3 and len({j['owner'] for j in joins.values()})==3)
    require(len(sections)==16 and sum(q['heading'] for q in sections.values())==8)
    # Pair the two printed labels with literal, independently located
    # repetitions. A heading is a topic. It cannot establish the fact.
    a,b=old['records'][38:40];k=a['unit'];text=units[k]['text']
    require(a['id'] in sections and b['id'] in sections and k==b['unit'] and a['group']==b['group'])
    page=P.stored()['pages'][k];words=P.lexicon(units,layout)[k]
    def piece(x,y):
        span=P.span(page,words,text,x,y)
        require(span and span['proof']['allOptical'] and [span['start'],span['end']]==[x,y])
        return span
    def heading(loc,repeat):
        h,=[h for h in page['headings'] if h['start']==loc]
        require(h['status']=='located' and h['proof']['allOptical'])
        phrase=text[loc:h['end']]
        require(text[repeat:repeat+len(phrase)].casefold()==phrase.casefold())
        return dict(label=g.checksum(h),term=piece(repeat,repeat+len(phrase)))
    pair=[heading(481,767),heading(1152,1966)]
    require(text[481:487].casefold()==text[1152:1158].casefold() and pair[0]['term']['pin']!=pair[1]['term']['pin'])
    require(text[764:767].casefold()==text[1963:1966].casefold()=='if ' and text[782]==text[1999]==',')
    require(text[1977:1982]==' but ' and text[1966:1977].casefold()==text[1152:1163].casefold())
    # The second clause ends at the comma. The text after that point
    # crosses an ambiguous word boundary, and is deliberately left out.
    second,=b['held'];mid=second['id']
    require(markers[mid]['offset']==1963 and mid in rules['held'] and markers[mid]['unit']==k)
    require(g.checksum(['cue-condition',k,mid]) in more['held'][rules['held'][mid]['context']]['prior'])
    c=contexts[b['id']]
    require(c['start']<=1963<1999<=c['end'] and b['tokens'][0]['source']['start']==1973)
    pair[1]['second']=piece(1982,1999);pair[1]['conjunction']=piece(1978,1981)
    pair[0]['operator']=piece(764,766);pair[1]['operator']=piece(1963,1965)
    directive,=a['gates'];rule=rules['added'][directive]
    require(rule['unit']==k and rule['directive'] and len(rule['terms'])==1 and rule['complete']['proof']['allOptical'])
    require(rule['complete']['end']<a['tokens'][0]['source']['start']<contexts[a['id']]['end'])
    limit,=[r for r in base['rows'].values() if r['cue']==[687,692] and base['contexts'][r['context']]['unit']==k]
    require(limit['mode']=='termination' and limit['cause']==piece(693,762) and limit['effect']==piece(665,686))
    return dict(format='outcome-review.1',inputs=INPUTS,authority='source-only',revision=rev,joins=joins,
                sections=sections,group=a['group'],source=units[k]['pin'],conditions=pair,directive=directive,
                instruction=g.checksum(rule),limit=g.checksum(limit),stop=limit['cause'],priority=None,
                permissions=[],activation=None,results=[])

def verified():
    return bound(NAME,DIGEST)

class Source:
    """The editor retains the current head separately from any proposed comparison."""
    def __init__(self,revision):
        self._ref=verified()
        require(self._ref['inputs']==INPUTS and self._ref['revision']==revision and not self._ref['permissions'])
        self._parent=T.Reader(revision);self.revision=revision

    def bind(self,raw,role,group,head):
        require(type(head) is str and len(head)==64 and all(c in '0123456789abcdef' for c in head))
        local=self._parent.bind(raw,role,group)
        address=[T.J.E.B.BUNDLE,self.revision,role,group]
        items={}
        def add(lane,basis,terms,extra=None):
            tag=g.checksum([DIGEST,address,head,lane,basis])
            ticket=dict(receipt=tag,terms=[g.checksum([tag,t]) for t in terms],lane=lane,permissions=[])
            items[tag]=(ticket,extra)
        for key,row in self._ref['joins'].items():
            if row['group']!=group:continue
            issue=g.checksum([*address,key])
            cue,=[x for x in local.offers() if x['entries']==[issue]]
            add('condition',[row,cue],cue['terms'],cue)
        if group==self._ref['group']:
            first,second=self._ref['conditions']
            add('alternatives',[first,second],[first['term'],second['term'],second['second']])
            rule=P.verified()['added'][self._ref['directive']]
            require(self._ref['instruction']==g.checksum(rule))
            add('instruction',rule,rule['terms'],rule)
            add('expiry',self._ref['limit'],[self._ref['stop']])
        return Comparison(items,local)

class Comparison:
    def __init__(self,items,local):
        self.__items=items;self.__local=local
    def offers(self):
        from copy import deepcopy
        return [deepcopy(r) for r,_ in self.__items.values()]
    def evaluate(self,ticket,facts):
        require(type(ticket) is dict and type(ticket.get('receipt')) is str and ticket['receipt'] in self.__items)
        original,extra=self.__items[ticket['receipt']]
        require(g.encode(ticket)==g.encode(original) and type(facts) is dict and set(facts)==set(original['terms']))
        v=[facts[t] for t in original['terms']]
        require(all(x is None or type(x) is bool for x in v))
        lane=original['lane']
        if lane=='condition':
            state=self.__local.compare(extra,dict(zip(extra['terms'],v)))['status']
        elif lane=='expiry':
            state=T.decide('termination',v)
        elif lane=='instruction':
            state,ref=P.evaluate(extra,{extra['terms'][0]['pin']:v[0]});require(ref is None)
        else:
            # Pending evidence for the second antecedent cannot break a tie.
            left=T.decide('positive',v[:1]);right=T.decide('all',v[1:])
            state=('conflict' if left==right=='inspect' else 'pending' if 'pending' in (left,right)
                   else 'first' if left=='inspect' else 'second' if right=='inspect' else 'unwritten')
        return dict(status=state,receipt=g.checksum([original,v,state]),activation=None,
                    priority=None,permissions=[],results=[])
