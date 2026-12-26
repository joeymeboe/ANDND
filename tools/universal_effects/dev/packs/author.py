"""Author conditional contributions. Output is passive Definition v1 data only."""
from hashlib import sha256
import json
import re


def canonical(x):
    return json.dumps(x,sort_keys=True,separators=(',',':'),allow_nan=False)


def stamp(x):
    return sha256(canonical(x).encode()).hexdigest()


def need(test, message):
    if not test:
        raise ValueError(message)


def identity(x):
    need(type(x) is str and re.fullmatch(r'[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+',x), 'invalid id')
    return x


FLAG=dict(shape='flag',domain='type.boolean')
REF=dict(shape='ref',domain='body.creature')
SCORE=dict(shape='measure',domain='roll.point')
CHANNELS={'sight.obscured':FLAG,'attack.advantage':FLAG,'defense.armor':SCORE,
          'defense.saves':SCORE,'quest.heard':FLAG,'witness.host':FLAG,'sense.ping':FLAG}
PACK='effects.contributions'


def definition(raw,channels=CHANNELS):
    need(type(raw) is dict and set(raw)-{'seconds'}=={'id','clause','grant','trigger','when','changes'},'row fields')
    name=identity(raw['id'])
    facts=raw['when']
    need(type(facts) is list and facts and len(set(facts))==len(facts),name+' conditions')
    need(type(raw['changes']) is dict and raw['changes'],name+' changes')
    nodes=[dict(id='term.target',kind='pick',sort=REF,option='pick.subject')]
    test=None
    for i,fact in enumerate(facts):
        label='fact.f'+str(i)
        nodes.append(dict(id=label,kind='read',sort=FLAG,fact=identity(fact)))
        if test is not None:
            combined='test.t'+str(i)
            nodes.append(dict(id=combined,kind='operation',sort=FLAG,operation='flag.and',inputs=[test,label]))
            label=combined
        test=label
    expiry='expiry.source'
    if 'seconds' in raw:
        seconds=raw['seconds']
        need(type(seconds) is int and 0<seconds<2**53,name+' seconds')
        expiry='expiry.s'+str(seconds)
    changes=[]
    for j,(channel,value) in enumerate(sorted(raw['changes'].items())):
        need(channel in channels,name+' unsupported contribution '+channel)
        sort=channels[channel]
        if sort==FLAG:
            need(value is True,name+' requires a positive condition')
        else:
            need(type(value) is int and 0<abs(value)<2**53,name+' integer modifier')
            value=dict(atoms=value,unit=sort['domain'])
        label='amount.n'+str(j)
        nodes.append(dict(id=label,kind='literal',sort=sort,value=dict(kind=sort['shape'],value=value)))
        changes.append(dict(condition=test,subject='term.target',operation=channel,authority='rules',arguments=[label]))
    return dict(id=name,revision=1,clause=identity(raw['clause']),grantType=identity(raw['grant']),
                trigger=identity(raw['trigger']),conflict='mode.channel',expiry=expiry,
                predicate=test,selector='term.target',requires=['cap.evidence','cap.ledger'],
                nodes=nodes,prices=[],changes=changes)


def issue(rows,channels=CHANNELS):
    """The reviewed source registry stays with the host. Only send the packet to the loader."""
    defs=sorted((definition(r,channels) for r in rows),key=lambda d:d['id'])
    need(defs and len({d['id'] for d in defs})==len({d['clause'] for d in defs})==len(defs),'duplicate or empty source')
    facts=sorted({fact for row in rows for fact in row['when']})
    declarations=sorted({c for row in rows for c in row['changes']})
    rules=dict(id='rules.srd-five-one',v=1,records=1,units=['clock.second','roll.point'],
               facts=[dict(id=f,sort=FLAG) for f in facts],resources=[],distributions=[],
               windows=[dict(id='time.instant',span=dict(unit='clock.second',atoms=1),policy='policy.instant',revision=1)],
               defaults=dict(timing='time.instant',distribution=False))
    package=dict(rules=rules,policies=[dict(id='policy.instant',revision=1,spanUnits=['clock.second'])])
    catalog=dict(packs=[dict(id=PACK,v=1,members=[d['id'] for d in defs])],
                 actions=[dict(id=c,authority='rules',subject=REF,inputs=[channels[c]],capability='cap.ledger') for c in declarations],
                 capabilities=['cap.evidence','cap.ledger'],choices=[dict(id='pick.subject',sort=REF)],
                 conflicts=['mode.channel'],expiries=sorted({d['expiry'] for d in defs}),milestones=[],
                 grants=sorted({d['grantType'] for d in defs}),triggers=sorted({d['trigger'] for d in defs}),
                 expressions=[dict(id='flag.and',inputs=[FLAG,FLAG],result=FLAG)],
                 reads=[dict(id=f,capability='cap.evidence') for f in facts])
    sources=[dict(id=d['clause'],definition=d['id'],revision=d['revision'],body=stamp(d)) for d in defs]
    registry=dict(package=package,catalog=catalog,sources=sources)
    packet=dict(id=PACK,v=1,definitions=defs,pins=dict(rules=stamp(package),registry=stamp(catalog),source=stamp(sources)))
    return dict(registry=registry,packet=packet,output=stamp(packet))
