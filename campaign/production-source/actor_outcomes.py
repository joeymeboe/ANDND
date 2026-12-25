"""Versioned private outcome review. A disposition never implies permission.

Preserve evidence for every candidate, including ambiguous ones. A chapter's
scope, an NPC's status and a roll result cannot confer a terminal trigger.
"""
from collections import defaultdict
from pathlib import Path
from hashlib import sha256
from subprocess import run
import json,re

import outcome_sources as O
import atlas_predicates as predicates
import atlas_conditions as conditions
import atlas_resolutions as resolutions
from atlas import g,L,require,trusted
from atlas_assignments import SITES,ASSIGNMENTS
from atlas_rulebook import bound
from atlas_lexicon import lexicon
from atlas_identities import graph
from atlas_ocr import readings,seal
from actor_specials import ROSTER
from roster_v2 import BASE,proof

SOURCE='b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa'
SPECIAL='0406055783efd3b44b1fcf047bbf8c27bc1a545531b9b3717726a891303c7d6c'
TIMING='0d7ed855afcb76f46ece43d2bbf38dfff61c6d882eef8f8390c1143ad5458770'
INTRO='cc970d6a390f63f42f2b57f3b9b2d88df22a30f65011c7c126931c80877a2d5b'
STAGED='71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a'
RECORD='actor_outcomes-v1.json'
PUBLIC='de66fec46aef6fcb3e3642c0a0ca0e985a271ee947b09531216e353b18171bcf'
TRIALS='dc08dcc1e0a91dd156c37c6613b48ef3dda4b887c2768dad5cad0bb2903b89f2'
RULES={
    'guide':r'\b(?:epilogue|adventure|campaign|story|chapter|appendix|conclusion|finale|section)\b',
    'party':r'\b(?:characters?|players?|party|heroes|adventurers?|companions?)\b',
    'mechanic':r'\b(?:hit points?|turns?|rounds?|combat|fights?|battles?|creature|target|saving throw|damage|initiative|condition|effect|spells?|feet)\b',
    'site':r'\b(?:room|door|gate|house|tower|walls?|floor|temple|village|castle|window|road|trees?|shrine|church|shadows?)\b',
    'explanation':r'\b(?:page|see|read|text|below|above|following|described|table|handout|part|area|maps?)\b',
    'history':r'\b(?:was|had|ago|were|became|died|led|fled|gave|lost|perished|found)\b',
    'time':r'\b(?:lasts|until|time|hours?|days?|minutes?|years?|at the end|permanent(?:ly)?)\b',
    'referent':r'\b(?:he|his|him|her|she|they|them|their|my|i|you|your)\b',
}

def assign(record,closing,roles,headings,glyphs,links):
    # Select the narrowest supported *review* scope. Grammar can justify a
    # subject or reference without resolving audience, intent or eligibility.
    if len(roles)==1:
        if links:return 'actor','ongoing','effect-lifecycle','actors'
        return 'actor','excluded','profile-text','actors'
    if closing:
        if headings:return 'play','withheld','section-boundary','story'
        return 'play','withheld','closing-context','story'
    if not glyphs:return 'unresolved','withheld','optical-gap','source'
    if headings:return 'unresolved','withheld','mixed-heading','source'
    if 'guide' in record:return 'unresolved','withheld','guide-reference','story'
    if 'party' in record:return 'party','withheld','party-reference','story'
    if 'mechanic' in record:return 'scene','withheld','mechanic-reference','rules'
    if 'site' in record:return 'scene','withheld','place-reference','region'
    if 'explanation' in record:return 'unresolved','withheld','editorial-context','source'
    if 'time' in record:return 'unresolved','withheld','time-reference','clock'
    if 'history' in record:return 'unresolved','withheld','earlier-context','story'
    if 'referent' in record:return 'unresolved','withheld','unresolved-reference','story'
    return 'unresolved','withheld','insufficient-scope','source'

def scopes(register,units,layout,profiles,special):
    pages=predicates.stored()['pages'];idx=lexicon(units,layout)
    audit=O.load('atlas-audit');base=conditions.checked();extra=predicates.verified()
    source=O.load('atlas-claims')
    marker={q['id']:q for q in source['markers']}
    literal={g.checksum(z):z for z in audit['outcomes']}
    forks={m:k for k,v in extra['added'].items() for m in v['ids']}
    review=graph()['records']['sites']
    names=defaultdict(list)
    for group in trusted('actor-sites-v1',SITES)['groups'].values():
        for page in group:names[page['unit']].extend(page['sites'])
    refs=bound('assignments',ASSIGNMENTS)['references']
    times={q['id']:q for q in register['times']}
    improved=bound('timing',TIMING)
    # Derive the section from a located, optically confirmed heading, not
    # from an assumed page range or the order in which a scope was found.
    anchors=defaultdict(list)
    for k,unit in units.items():
        for h in pages[k]['headings']:
            text=unit['text'][h['start']:h['end']]
            if (h['status']=='located' and h['proof']['allOptical'] and
                    re.fullmatch(r'epilogue',text.strip(),re.I)):
                anchors[unit['section']].append(g.checksum(h))
    require(len(anchors)==1)
    rows=[]
    for z in register['scopes']:
        k=z['unit'];u=units[k];body=u['text'];c=z['context'];a,b=c['start'],c['end']
        old=literal.pop(z['evidence'])
        require(proof(u,a,b)==c and z['region']==u['section'] and old['unit']==k and old['span']==[a,b])
        require(old['hash']==c['digest'] and old['permission']==z['state']=='withheld')
        def locate(l,h):return conditions.span(pages[k],idx[k],body,l,h)
        tokens=[]
        for tag,offset in zip(z['families'],old['offsets'],strict=True):
            m=dict(O.LABELS)[tag].match(body,offset)
            require(m and a<=offset<m.end()<=b)
            position=locate(*m.span())
            tokens.append(dict(tag=tag,source=proof(u,*m.span()),position=position))
        optical=all(q['position'] and q['position']['proof']['allOptical'] for q in tokens)
        where=locate(a,b)
        headers=[g.checksum(h) for h in pages[k]['headings'] if h['start']<b and a<h['end']]
        # A matching word can be a role or a homonym. It cannot prove which
        # actor was affected, let alone the actor's presence at an event.
        mentions=[]
        for m in names[k]:
            if not a<=m['evidence']['start']<m['evidence']['end']<=b:continue
            assignment=refs.get(m['id'])
            require(not assignment or (assignment['source']==g.checksum(m) and assignment['unit']==k
                       and not assignment['declaration']))
            mentions.append(dict(site=m['id'],receipt=g.checksum(m),
                                 assignment=g.checksum(assignment) if assignment else None))
        actors=[q['id'] for q in profiles if q['unit']==k and q['evidence']['start']<=a and b<=q['evidence']['end']]
        require(len(actors)<=1)
        links=[]
        for q in special['cases']:
            if q['unit']!=k:continue
            for n,v in enumerate(q['spans']):
                l,h=v['span']
                if not any(l<=t['source']['start']<h for t in tokens):continue
                require(q['source'] in actors and q['result']['kind']=='repeat' and n in (1,2))
                links.append(dict(owner=q['source'],decision=q['decision'],stage='repeat' if n==1 else 'expiry',
                                  source=g.checksum(v),receipt=g.checksum(q)))
        clues={}
        for category,pattern in RULES.items():
            m=re.search(pattern,body[a:b],re.I)
            if m:clues[category]=proof(u,a+m.start(),a+m.end())
        section=anchors.get(z['region'],[])
        scope,verdict,reason,owner=assign(clues,bool(section),actors,headers,optical,links)
        gates=[];held=[];clocks=[]
        for mid in old['markers']:
            m=marker[mid]
            require(m['unit']==k and a<=m['offset']<b)
            if m['kind']!='condition':continue
            if mid in base['rows']:token=mid
            elif mid in forks:token=forks[mid]
            else:
                require(mid in extra['held'])
                held.append(dict(id=mid,source=g.checksum(extra['held'][mid])))
                continue
            if token not in gates:gates.append(token)
        for tid in z['times']:
            time=times[tid]
            require(time['unit']==k and a<=time['evidence']['start']<b)
            clocks.append(dict(id=tid,source=g.checksum(time),fixed=time['amount'],extension=improved['approved'].get(tid)))
        rows.append(dict(id=z['id'],evidence=g.checksum(z),review=z['evidence'],unit=k,group=review[k]['group'],
             scope=scope,disposition=verdict,reason=reason,owner=owner,roles=actors,location=where,tokens=tokens,
             clues=clues,section=section,headers=headers,lifecycle=links,gates=gates,held=held,clocks=clocks,
             mentions=mentions,priority=None,eligibility=None,permissions=[]))
    require(not literal)
    return rows

def decisions(register,units,layout,special,dice):
    resolution=resolutions.verified()
    cases=O.load('regions-v2')['tests']
    by={q['id']:q for q in cases}
    pages=predicates.stored()['pages'];idx=lexicon(units,layout)
    anchors=defaultdict(list)
    for q in dice['cases']:anchors[q['unit']].append((q['decision'],'decision',None,q['span'],g.checksum(q)))
    for i,q in resolution['branches'].items():
        for n,branch in enumerate(q['branches']):
            if branch:anchors[q['unit']].append((i,'decision',bool(n),[branch['start'],branch['end']],g.checksum(branch)))
    for q in special['cases']:
        kind=q['result']['kind']
        if kind not in ('repeat','fraction'):continue
        stage='repeat' if kind=='repeat' else 'decision'
        anchors[q['unit']].append((q['decision'],stage,True if stage=='repeat' else None,
                                   q['spans'][1]['span'],g.checksum(q)))
    out=[]
    for q in register['markers']:
        if q['kind']!='outcome':continue
        k=q['unit'];u=units[k];body=u['text'];ref=q['evidence'];a,b=ref['start'],ref['end']
        require(proof(u,a,b)==ref)
        chosen=q['direction']=='pass'
        links=[(i,stage,tag) for i,stage,value,(l,h),tag in anchors[k] if l<=a<b<=h and (value is None or chosen==value)]
        if q['binding']:links.append((q['binding']['decision'],'decision',g.checksum(q['binding'])))
        # A new direct join is limited to an exact adjacent verdict marker
        # and single verified save, never a preceding paragraph or page.
        if not links and body[a:].startswith('On a failed save,') and not chosen:
            possible=[p for p in cases if p['unit']==k and p['end']==a-2 and
                     len(p['checks'])==1 and p['checks'][0]['kind']=='save']
            if len(possible)==1 and body[a-2:a]=='. ':
                p,=possible
                whole=conditions.span(pages[k],idx[k],body,p['offset'],b)
                if whole and not any(p['offset']<=h['start']<b for h in pages[k]['headings']):
                    # The visual locator joins the lines, but a punctuation
                    # boundary can leave one token unaligned. Require one
                    # unique optical reading of both phrases in sequence.
                    words=readings(units,layout)[k]['layers'][0]['words']
                    phrase=body[p['offset']:a+len('On a failed save,')]
                    clean=lambda s:re.sub(r'[^a-z0-9]','',s.lower())
                    width=len(phrase.split())
                    candidates=[words[j:j+width] for j in range(len(words)-width+1)
                                if clean(''.join(z[5] for z in words[j:j+width]))==clean(phrase)]
                    require(len(candidates)==1 and all(z[4]>=70 for z in candidates[0]))
                    links.append((p['id'],'adjacent',g.checksum(whole)))
        claims={(i,t) for i,t,_ in links}
        require(len(claims)<=1)
        boundrow=None
        if claims:
            i,t=claims.pop();case=by[i]
            require(case['unit']==k and len(case['checks'])==1 and case['checks'][0]['kind']=='save')
            require(not q['binding'] or q['binding']['record']==case['record'])
            boundrow=dict(decision=i,stage=t,record=case['record'],evidence=[z for _,_,z in links])
        out.append(dict(id=q['id'],review=g.checksum(q),scope='actor' if boundrow else 'unresolved',
            disposition='verdict-only' if boundrow else 'withheld',owner='rules' if boundrow else 'source',
            position=q['position'],direction=q['direction'],binding=boundrow,prior=bool(q['binding']),permissions=[]))
    return out

def controls():
    root=Path(__file__).resolve().parents[2]
    fixture=root/'campaign/production-world-fixture.js'
    evidence=root/'evidence/production/24/checks.log'
    require(sha256(fixture.read_bytes()).hexdigest()==PUBLIC and sha256(evidence.read_bytes()).hexdigest()==TRIALS)
    # Evaluate only the pinned public fixture. No authoring material is passed.
    proc=run(['node','-e',"console.log(JSON.stringify(require('./campaign/production-world-fixture.js').sample().outcomes))"],
              cwd=root,capture_output=True,timeout=10)
    require(proc.returncode==0 and not proc.stderr)
    results=[]
    for q in json.loads(proc.stdout):
        require(q['review'] and q['when'] and q['audience']==('self' if q['type']=='setback' else 'party') and q['type'] in ('setback','terminal'))
        require((q['type']=='setback')==bool(q.get('recover')))
        results.append(dict(scope='actor' if q['type']=='setback' else 'play',type=q['type'],
                     review=g.checksum(q),authority=PUBLIC,rank=q['rank'],permissions=[]))
    require(len({v['rank'] for v in results})==len(results)==6)
    for reason in ('interrupted-write','pending-choice'):
        results.append(dict(scope='play',type='interruption' if reason=='interrupted-write' else 'ongoing',
                            review=g.checksum([reason,TRIALS]),authority=TRIALS,reason=reason,permissions=[]))
    return results

def build():
    units,layout,_=L.inputs()
    previous=trusted('outcome-sources',SOURCE)
    profiles=trusted('roster-v2',ROSTER)['profiles']
    special=trusted('actor-specials-v1',SPECIAL)
    dice=bound('dice',resolutions.DICE)
    intro=trusted('intro',INTRO)
    require(not previous['permissions'] and previous['revision']==special['revision']==layout['revision'])
    require(not dice['permissions'] and len(dice['cases'])==6)
    g.src.ensure_private(g.P/'production-maps/intro.andnd')
    require(g.digest(g.P/'production-maps/intro.andnd')==STAGED)
    records=scopes(previous,units,layout,profiles,special)
    verdicts=decisions(previous,units,layout,special,dice)
    require(len(records)==60 and len(verdicts)==25 and len({v['id'] for v in records+verdicts})==85)
    examples=[dict(scope='scene',type='local-stop',review=g.checksum(z),authority=INTRO,permissions=[])
              for z in intro['events'] if z['on']=='finish']
    for row in dice['cases']:
        examples.append(dict(scope='actor',type='health-boundary',review=g.checksum(row),
                             authority=resolutions.DICE,permissions=[]))
    require(len(examples)==9)
    examples.extend(controls())
    for e in examples:
        e.update(id=g.checksum(['control',e['review']]),owner='writer' if e['authority'] in (TRIALS,PUBLIC) else 'rules',
                 disposition='public-only' if e['authority'] in (TRIALS,PUBLIC) else 'local-only')
    require(len({v['id'] for v in examples})==17)
    return dict(format=1,authority='comparison-only',permissions=[],revision=layout['revision'],
                parents=[SOURCE,ROSTER,SPECIAL,TIMING,INTRO,STAGED,resolutions.DICE,resolutions.RESOLUTIONS,
                         predicates.PREDICATES,conditions.CONDITIONS,SITES,ASSIGNMENTS,PUBLIC,TRIALS],
                records=records,verdicts=verdicts,controls=examples,approvedEndings=[])

PIN='d1de51d33a20cc6a851fcf1d6e47ef59dddfde4311c50138c99b46229e0b9c21'

def verified():
    return trusted(RECORD[:-5],PIN)

def calendar(role,revision,identifier,observed):
    """Compare a synthetic count in its declared unit, never wall time."""
    import outcome_time_review as timing
    packet=verified()
    require(role=='editor' and packet['revision']==revision and type(identifier) is str)
    entries=[c for r in packet['records'] if r['id']==identifier for c in r['clocks'] if not c['fixed']]
    require(len(entries)==1)
    source=trusted('outcome-time-review',timing.REVIEW)
    key=entries[0]['id']
    row=source['rows'][key]
    require(row['clock']=='month' and row['kind']=='amount' and row['source']==entries[0]['source'])
    compare=timing.Comparisons(g.encode(source),revision)
    result=compare.compare(key,row['region'],row['unit'],row['clock'],observed)
    require(not result['permissions'])
    return dict(position=result['position'],permissions=[],terminal=False)

class Review:
    """Compare signed editorial scopes. No inference about who was present.
    An unresolved outcome has neither a priority nor a way to enter play.
    """
    def __init__(self,role,revision,group):
        packet=verified()
        require(role=='editor' and packet['revision']==revision and type(group) is int)
        self._index={z['id']:z for z in packet['records'] if z['group']==group}
        require(self._index)
        self._pred=predicates.Interpreter(role,revision,group)
        self._group=group

    def offer(self,identifier):
        require(type(identifier) is str and identifier in self._index)
        row=self._index[identifier]
        tickets=[self._pred.offer(k) for k in row['gates']]
        receipt=g.checksum([PIN,self._group,row,tickets])
        return dict(id=identifier,receipt=receipt,gates=tickets)

    def compare(self,ticket,facts):
        require(type(ticket) is dict and g.encode(ticket)==g.encode(self.offer(ticket.get('id'))))
        require(type(facts) is dict and set(facts)=={gate['identifier'] for gate in ticket['gates']})
        checks=[]
        for gate in ticket['gates']:
            reply=self._pred.decide(gate,facts[gate['identifier']])
            require(not reply['permissions'])
            checks.append(reply['status'])
        row=self._index[ticket['id']]
        return dict(status=row['disposition'],unparsed=len(row['held']),comparisons=checks,
                    reference=g.checksum([ticket,facts,checks]),permissions=[],terminal=False)

    def simultaneous(self,pairs):
        require(type(pairs) is list and 1<=len(pairs)<=len(self._index))
        by={}
        for ticket,facts in pairs:
            row=self.compare(ticket,facts)
            require(ticket['id'] not in by)
            by[ticket['id']]=row['reference']
        # There is no approved priority between these candidates, even
        # when the comparison on a partial antecedent succeeds.
        return dict(status='review' if len(by)==1 else 'priority-unresolved',
                    reference=g.checksum([PIN,self._group,sorted(by.items())]),
                    approved=[],permissions=[],terminal=False)
