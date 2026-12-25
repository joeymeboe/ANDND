"""Reconcile review-only timing, verdict and terminal cues without granting a world event."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
import json
import os
import re

import roster_v2 as source

require = source.require
PINS = {
    'atlas-claims': '285972d937fe1ea55583ae4af0838eb8cc49c92898a90c87755f7692d658c6a0',
    'atlas-clauses': 'ea0162e2b972e85543b3efb99509fceeb1413e6a284349da2ef6a0d4645d05b0',
    'atlas-positions': '7faaeb8474ce229928bc9eca2c1b5bc74932dcf97e599bb66f3e2cb01488af4b',
    'atlas-audit': 'b16fab2759ff062d3155976fcac6f93a775e839e769bd1523c4b51bf89a81e79',
    'regions-v2': 'afe8897e0e215614dea39bdc06fa161575d50ff5f51c5a9c0d9c9d564b635a4b',
    'introductory-review': '96d041ec20bc8c91737a70ecd669a881e2c1a477daa203607ab0a689ec1d2a59',
}
# Rehearsal durations stay in source domains. A calendar label, an ordinal,
# a die expression or a month is not a known number of elapsed game seconds.
FIXED = re.compile(
    r'\b(?:(?P<cue>after|for|within|every|each|in|per|until|lasts?|at least|up to|during|once|spends?|takes?) )?'
    r'(?P<count>[1-9]\d{0,3}(?:d\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|a|an) '
    r'(?P<unit>second|minute|hour|day|week|month|round)(?P<plural>s?)\b', re.I)
ANCHOR = re.compile(r'\b(at|until|next|following|before|after) (dawn|dusk|noon|midnight|daybreak|nightfall|sunrise|sunset)\b', re.I)
SCALE = dict(second=1, minute=60, hour=3600, day=86400, week=604800, round=1)
CLASSES = {
    'boundary': r'ending|ends?|conclusion|epilogue|finale',
    'survival': r'escape|triumph|defeat|survive|victory',
    'loss': r'death|dies?|destroyed|permanent(?:ly)?',
    'continuation': r'returns?|recovered|revived|restored',
}
LABELS = [(name, re.compile(r'\b(?:' + pattern + r')\b', re.I)) for name,pattern in CLASSES.items()]


def load(name):
    path=source.BASE/(name+'.json')
    source.private(path)
    data=path.read_bytes()
    require(sha256(data).hexdigest()==PINS[name])
    return json.loads(data)


def sentence(body,left,right):
    before=max(body.rfind(sep,0,left) for sep in ('. ','? ','! '))
    stop=re.search(r'[.!?](?: |$)',body[right:])
    return (0 if before<0 else before+2), (len(body) if stop is None else right+stop.end())


def duration(m,body):
    n=m['count'].lower()
    unit=m['unit'].lower()
    cue=(m['cue'] or '').lower()
    if 'd' in n:
        return 'roll-needed',None
    if not n.isdecimal():
        return 'word-or-article',None
    if not cue:
        return 'no-operator',None
    if unit not in SCALE or bool(m['plural'])!=(int(n)!=1):
        return 'calendar-or-grammar',None
    if re.search(r'(?:\d[-–+] |\d[-–+]|\d[dD]\d+ [+-] |(?:nearly|about|roughly|approximately|at most) )$',body[:m.start()],re.I):
        return 'qualified',None
    if cue not in ('after','every','within','for','in','takes','take','spends','spend','lasts','last'):
        return 'bound-only',None
    return 'duration-only',dict(operator=cue,clock='round' if unit=='round' else 'second',ticks=int(n)*SCALE[unit])


def assemble():
    src=source.sources()
    units,owners,layout=source.context(src)
    receipts={name:load(name) for name in PINS}
    regional=receipts['regions-v2']
    audit=receipts['atlas-audit']
    clauses=receipts['atlas-clauses']
    require(audit['outcomes']==clauses['terminals'])
    require(regional['authority']=='rehearsal-only' and not audit['permissions'])
    tests={t['id']:t for t in regional['tests']}
    earlier={(t['unit'],t['evidence']['start'],t['evidence']['end']):t for t in regional['timers']}
    pages=receipts['atlas-positions']['pages']
    markers=defaultdict(list)
    for m in receipts['atlas-claims']['markers']:
        markers[m['unit']].append(m)
    obligations={(e['unit'],e['kind'],e['evidence']['start']):e for e in regional['obligations']}
    require(len(obligations)==len(regional['obligations']))
    durations=[]; spots=[]; terminals=[]; checkpoints=defaultdict(list)

    for k,u in units.items():
        body=u['text']
        def proof(start,end):
            return source.proof(u,start,end)
        for regex in (FIXED,ANCHOR):
            for m in regex.finditer(body):
                left,right=sentence(body,m.start(),m.end())
                group,amount=('anchor-needed',None) if regex is ANCHOR else duration(m,body)
                if source.disputed(layout[k],left,right):
                    group,amount='reading-disputed',None
                previous=earlier.pop((k,*m.span()),None)
                if previous and amount:
                    ratio=60 if previous['clock']=='minute' else 1
                    require(amount['ticks']==previous['ticks']*ratio)
                connected=[v for v in markers[k] if left<=v['offset']<right]
                row=dict(id='d'+str(len(durations)),unit=k,region=owners[k],type=group,amount=amount,
                         evidence=proof(*m.span()),context=proof(left,right),prior=previous['id'] if previous else None,
                         markers=[v['id'] for v in connected],
                         branches=[v['id'] for v in connected if 'compare' in audit['markers'][v['id']]],
                         state='withheld')
                durations.append(row)
                for v in connected:checkpoints[v['id']].append(row['id'])
        for m in markers[k]:
            if m['kind'] not in ('delayed','outcome'):continue
            old=obligations.pop((k,m['kind'],m['offset']))
            position=audit['markers'][m['id']]['position']
            scan=pages[k]['spans'][position]
            require(scan['state']=='located' and scan['offset']==m['offset'] and scan['kind']==m['kind'])
            require(old['evidence']==proof(m['offset'],m['end']) and old['region']==owners[k])
            left,right=m['span']
            require(proof(left,right)['digest']==m['sentence'])
            relevant=[q for q in tests.values() if q['unit']==k and left<=q['evidence']['start']<right]
            require(sorted(q['id'] for q in relevant)==sorted(m['related']))
            disposition='context-required'
            match=None
            if m['kind']=='outcome':
                require(old['direction']==('pass' if m['mode']=='success' else 'fail'))
                # A check in a previous sentence is too weak. Link to a
                # single preceding save only as a verdict comparison.
                if len(relevant)==1 and not source.disputed(layout[k],left,right):
                    q=relevant[0]
                    if (q['evidence']['end']<=m['offset'] and len(q['checks'])==1 and
                            q['checks'][0]['kind']=='save'):
                        match=dict(decision=q['id'],record=q['record'],position=audit['citations'][q['id']])
                        disposition='save-verdict-only'
            elif checkpoints[m['id']]:
                disposition='time-context-only'
            spots.append(dict(id=m['id'],unit=k,region=owners[k],marker=old['id'],kind=m['kind'],
                               context=proof(left,right),position=position,evidence=old['evidence'],
                               direction=old['direction'],binding=match,disposition=disposition,
                               times=checkpoints[m['id']],state='withheld'))
        for row in audit['outcomes']:
            if row['unit']!=k:continue
            left,right=row['span']
            require(proof(left,right)['digest']==row['hash'] and row['permission']=='withheld')
            tags=[]
            for offset in row['offsets']:
                name,=[name for name,pattern in LABELS if pattern.match(body,offset)]
                tags.append(name)
            branches=[i for i in row['markers'] if 'compare' in audit['markers'][i]]
            clocks=[d['id'] for d in durations if d['unit']==k and left<=d['evidence']['start']<right]
            questions=['scope','audience','continuation']
            if branches:questions.append('predicate')
            if clocks:questions.append('clock')
            if len(set(tags))>1 or 'continuation' in tags:questions.append('reversibility')
            terminals.append(dict(id='o'+str(len(terminals)),unit=k,region=owners[k],context=proof(left,right),
                                  evidence=source.seal(row),families=tags,branches=branches,times=clocks,
                                  owner='outcome-review',questions=questions,state='withheld'))
    require(not obligations and not earlier and len(terminals)==len(audit['outcomes']))
    # Only the explicitly costed procedure in the approved local staging
    # has both a writer and a source proof. Keep per-actor minutes separate.
    local=receipts['introductory-review']
    origin=local['rules']['studyProof']
    procedure,=[a for a in local['actions'] if a['method']=='study']
    unit,=[u for u in units.values() if u['pin']==origin['pin'] and u['pdf']==origin['pdf']]
    require(source.proof(unit,origin['start'],origin['end'])['digest']==origin['text'])
    reading,=[t for t in durations if t['evidence']['pin']==origin['pin'] and
              origin['start']<=t['evidence']['start']<t['evidence']['end']<=origin['end']]
    cost=reading['amount']
    require(cost['clock']=='second' and cost['ticks']==60*local['rules']['studyMinutes'])
    study=dict(action=procedure['id'],cost=reading['id'],evidence=source.seal(origin),
               clock='actor-minute',ticks=cost['ticks']//60)
    return dict(format=1,authority='authoring-only',permissions=[],parents=PINS,
                revision=audit['revision'],times=durations,markers=spots,scopes=terminals,
                local=study)


def seal(result):
    data=source.encode(result)
    path=source.BASE/'outcome-sources.json'
    if not path.exists():
        with NamedTemporaryFile(dir=source.BASE,prefix='outcome-',delete=False) as handle:
            try:
                handle.write(data)
                handle.flush()
                os.fsync(handle.fileno())
                os.link(handle.name,path)
            finally:
                Path(handle.name).unlink(missing_ok=True)
    source.private(path)
    require(path.read_bytes()==data)


if __name__=='__main__':
    try:
        result=assemble()
        seal(result)
        print('Private outcome register verified.')
    except Exception as exc:
        point=exc.__traceback__
        while point.tb_next:point=point.tb_next
        raise SystemExit('Private outcome preparation stopped at line '+str(point.tb_lineno)) from None
