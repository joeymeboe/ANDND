"""Adjudicate remaining saving throw clauses against exact citation spans.

A failed-only consequence is silent about success. The selected reference
cannot grant knowledge, a move, a condition or a new actor turn.
"""
import re
from atlas import ATLAS,L,g,pin,require,trusted
from atlas_lexicon import lexicon,LEXICON
from atlas_conditions import span
from atlas_branchbook import read,BRANCHBOOK,DICE,REGIONS
from atlas_review3 import stored,REVIEW
from atlas_rulebook import bound
import atlas_effects as E

SUCCEED='must succeed on a '
DIRECT='must make a '
AVOID='make a successful '
DAMAGE=re.compile(r' or take ([1-9]\d?) \(([1-9]\d?)d(4|6|8|10|12|20)\) ([a-z]+) damage from [a-z]+(?: [a-z]+)*\.')
FALL=re.compile(r' or fall ([1-9]\d{0,2}) feet (?:to|into) [^.;:]+\.')
CONDITION=re.compile(r' or be (blinded|charmed|deafened|frightened|poisoned|grappled|paralyzed|petrified|prone|restrained|stunned|unconscious|incapacitated|invisible)\.')
QUALIFIED=re.compile(r'\b(?:if|unless|until|instead|either|otherwise|except|or|however|when)\b|[;:<>\ufffd·{}]|\b[A-Z]{4,}\b')

def select(body,a,b):
    end=body.find('.',b)+1
    if not end:return 'boundary'
    effect=body[b:end]
    parent,next_end=body[:a],body.find('.',end)+1
    follow=body[end:next_end]
    def reference(prefix,left,right,kind='reference',**values):
        return dict(start=a-len(prefix),end=right,condition=kind,value=values,claim=[left,right])
    if parent.endswith(SUCCEED) and effect.startswith(' or '):
        if QUALIFIED.search(effect[4:]) or re.search(r'\b(?:if|or|except|unless|until|otherwise|instead)\b',effect[4:],re.I):
            return 'qualifiers'
        if not re.fullmatch(r' or [a-z]+ .{2,200}\.',effect):return 'fragment'
        def fail(kind='reference',**values):
            return [reference(SUCCEED,b+4,end,kind,**values),None]
        if re.fullmatch(r' or gain one level of exhaustion \(see appendix [A-Z] in the Player.s Handbook\)\.',effect):
            return fail('exhaustion',increment=1)
        if (m:=CONDITION.fullmatch(effect)):return fail('condition',name=m[1])
        if (m:=FALL.fullmatch(effect)):return fail('fall',feet=int(m[1]))
        if (m:=DAMAGE.fullmatch(effect)):
            mean,n,sides=map(int,m.groups()[:3])
            if m[4] in E.TYPES and n<=20 and mean==n*(sides+1)//2:
                return fail('damage',number=n,sides=sides,mean=mean,category=m[4],divisor=1)
            return 'arithmetic'
        return fail()
    if parent.endswith(DIRECT) and effect=='.':
        if re.match(r'^ (?:On a failed save, |If the saving throw fails, )',follow):which=0
        elif follow.startswith(' On a successful save, '):which=1
        else:return 'followup'
        if QUALIFIED.search(follow[4:]) or len(follow)>260:return 'qualifiers'
        branches=[None,None]
        branches[which]=reference(DIRECT,end+1,next_end)
        return branches
    if parent.endswith(AVOID) and re.fullmatch(r' to avoid being [a-z ]+\.',effect):
        match=re.fullmatch(r' The [a-z]+ takes ([1-9]\d?) \(([1-9]\d?)d(4|6|8|10|12|20)\) ([a-z]+) damage on a failed save, or half as much damage on a successful one\.',follow)
        if not match:return 'followup'
        mean,n,sides=map(int,match.groups()[:3])
        if match[4] not in E.TYPES or n>20 or mean!=n*(sides+1)//2:return 'arithmetic'
        return [reference(AVOID,end+1,next_end,'damage',number=n,sides=sides,mean=mean,category=match[4],divisor=d)
                for d in (1,2)]
    return 'syntax'

def build():
    us,layout,path=L.inputs()
    pages=stored()['pages'];idx=lexicon(us,layout)
    original=bound('dice',DICE);book=read()
    declarations={q['id']:q for q in trusted('atlas',ATLAS)['rules']}
    offered={};held={}
    for identity in original['held']:
        q=declarations[identity];k=q['unit'];body=us[k]['text'];row=book['rows'][identity]
        require(row['saving'] and not row['formula'] and q['record']==row['record'] and q['checks'][0]['kind']=='save')
        proposal=select(body,q['offset'],q['end'])
        if isinstance(proposal,str):
            held[identity]=proposal
            continue
        result=[]
        for b in proposal:
            if b is None:
                result.append(None);continue
            a,z=b['start'],b['end']
            whole=span(pages[k],idx[k],body,a,z)
            part=span(pages[k],idx[k],body,*b['claim'])
            if not whole or not part or any(a<=h['start']<z for h in pages[k]['headings']):
                held[identity]='locator';break
            if b['condition']=='damage':
                # Keep any disputed count, die size or printed average as a
                # citation only until every numeric word has optical support.
                i,j=part['proof']['indices']
                numeric=[v for v in idx[k]['spans'][i:j] if re.search('[0-9]',body[v[0]:v[1]])]
                if len(numeric)!=2 or not all(v[5]=='optical' for v in numeric):
                    b.update(condition='reference',value={})
            result.append(dict(**b,whole=whole,part=part,checksum=pin(body[a:z])))
        else:
            offered[identity]=dict(unit=k,source=us[k]['pin'],record=q['record'],branches=result)
    require(set(offered).isdisjoint(held) and set(offered)|set(held)==set(original['held']))
    return dict(format='resolution.1',inputs=[ATLAS,DICE,REGIONS,BRANCHBOOK,LEXICON,REVIEW],
                revision=layout['revision'],authority='comparison',permissions=[],branches=offered,held=held)

RESOLUTIONS='15e6d09f1ab56ee77bb0c5fba1a15c237cb71af1b869a3a9dea79172916a62ba'

def verified():
    return bound('resolutions',RESOLUTIONS)
