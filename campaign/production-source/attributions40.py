"""Restricted attribution for possessive mentions and an explicit template.
Neither evidence type makes a declaration into an encounter or speaking role.
"""
from collections import defaultdict
import re
from functools import lru_cache
from atlas import g,L,require,pin
from atlas_rulebook import bound
from roster import fold,surfaces
import faction_review35 as F
import subject_names40 as N
B=N.B
A=N.A
NAME='attributions40'
PARENTS=[N.DIGEST,F.DIGEST,A.CONTRACTS,*N.PARENTS]
FORM=re.compile(r"['’]s ([a-z]{3,})\b")

def member(data,units,pages,titles,cast,batches,verify):
    group=data['group'];sub=data['subjects'];key=sub['template']
    mem=sub['membership'];unit=mem['unit'];body=units[unit]['text']
    a=mem['span']['start'];b=mem['span']['end']
    phrase=body[a:b];require(pin(phrase)==mem['span']['pin'] and not mem['span']['missing'])
    who=phrase.split(' (')[0]
    require(len(who.split())==2 and sub['local']==g.checksum([group,pin(who),mem]))
    require(all(who.casefold()!=q['title'].casefold()for q in titles.values()))
    decl=re.match(re.escape(who)+r' \([^()]+\) is a (\w+) \(see [^()]+\) and a ([a-z]+-[a-z]+) member of the ',phrase)
    require(decl and pin(decl[2])==sub['rank'])
    t=titles[key];require(t['title']==decl[1] and t['classOf']=='template')
    refs=[(token,y) for x,token,y in batches[unit] if a<=x['start']<b and y['reference']]
    require(g.checksum(refs)==sub['lexical'] and all(y['reference']==key for _,y in refs))
    usage=verify(unit,a,a+decl.end(1))
    require(usage and mem['source']==units[unit]['pin'])
    local=[(uid,m.start(),m.end())for uid,p in units.items()for m in re.finditer(r'\b'+re.escape(who)+r'\b',p['text'])]
    sightings=[]
    for uid,i,j in local:
        require(units[uid]['section']==units[unit]['section'])
        ev=verify(uid,i,j)
        if ev:sightings.append(dict(unit=uid,source=units[uid]['pin'],start=i,end=j,evidence=ev))
    profile,=[q for q in cast['profiles'] if q['id']==key]
    uid=profile['unit'];scope=profile['evidence'];printed=units[uid]['text']
    require(t['unit']==uid and profile['category']=='template' and units[uid]['pin']==scope['pin'])
    require(scope['digest']==pin(printed[scope['start']:scope['end']]))
    header,=[q for q in pages[uid]['headings'] if 0<=scope['start']-q['end']<=100 and
       q['status']=='located' and printed[q['start']:q['end']].casefold()==t['title'].casefold()]
    heading=verify(uid,header['start'],header['end'])
    rules=A.trusted('actor-contracts-v1',A.CONTRACTS)
    linked,=[p for p in rules['profiles']if p['owner']==key]
    require(heading and linked['scope']==scope and not linked['production'] and not linked['holds'])
    return dict(local=sub['local'],group=group,lexical=sub['lexical'],template=key,rank=sub['rank'],
                membership=g.checksum(mem),usage=usage,heading=heading,profile=g.checksum(profile),
                contracts=g.checksum(linked),operations=len(linked['contracts']),matches=sightings,
                held=len(local)-len(sightings),permissions=[],actor=None,resources=None,actions=None,channel=None)

def build():
    units,l,path=L.inputs();rev=l['revision']
    _,cast,titles,batches,_=B.inputs()
    aliases=surfaces(list(titles.values()))
    pages=A.stored()['pages'];index=A.lexicon(units,l)
    scans=A.readings(units,l)
    boxes=B.cropboxes(path)
    @lru_cache(None)
    def verify(k,a,b):
        return B.support(pages[k],index[k],units[k]['text'],a,b,boxes(units[k]['pdf']))
    people={x['id']for x in cast['profiles'] if x['category']=='individual'}
    anchors=defaultdict(list)
    for uid,batch in batches.items():
        s=units[uid]['text']
        for x,key,old in batch:
            owner=old['reference']
            if owner not in people or x['pattern']!='title':continue
            a,b=x['start'],x['end']
            if s[a:b]!=titles[owner]['title'] or B.ALIAS.search(s,max(0,a-30),b):continue
            proof=verify(uid,a,b)
            if proof:anchors[units[uid]['section'],owner].append((units[uid]['pdf'],a,key,g.checksum([x,old,proof])))
    left=N.Directory(rev).pending();results={}
    for uid,batch in batches.items():
        page=units[uid];s=page['text']
        for x,key,old in batch:
            if key not in left or x['pattern']!='short' or not x['second']:continue
            owner,=x['candidates']
            a=x['start'];b=x['end'];alias=s[a:b]
            if owner not in people or list(aliases[fold(alias)])!=[(owner,'short')]:continue
            if alias!=titles[owner]['title'].split()[0] or (a and s[a-1].isalnum()):continue
            suffix=FORM.match(s,b)
            if not suffix or (suffix.end()<len(s) and s[suffix.end()]in "-’'"):continue
            choices=anchors[page['section'],owner]
            if not choices:continue
            lo=max(s.rfind(c,0,a) for c in '.;!?:')+1
            hi=s.find('.',suffix.end())
            if hi<0 or B.ALIAS.search(s,lo,hi)or re.search(r'["“”]',s[lo:hi]):continue
            if any(t!=key and (q['start']<suffix.end() and a<q['end'] or
                   lo<=q['start']<hi and q['candidates']!=[owner])for q,t,_ in batch):continue
            evidence=verify(uid,a,suffix.end())
            if not evidence:continue
            i,j=evidence['text']['proof']['indices']
            pair=index[uid]['spans'][i:j]
            if len(pair)!=2 or not B.orders([v[4]for v in pair]):continue
            if pair[0][0]!=a or pair[1][1]!=suffix.end():continue
            layer=scans[uid]['layers'][0]['words']
            reads=[layer[v[6]]for v in pair]
            if min(w[4]for w in reads)<75:continue
            if reads[0][5].replace('’',"'")!=alias+"'s":continue
            if reads[1][5].rstrip('.,;:!?')!=suffix[1]:continue
            nearest=min(choices,key=lambda t:(abs(t[0]-page['pdf']),abs(t[1]-a),t))
            require(left[key]['prior']==g.checksum(old))
            results[key]=dict(unit=uid,owner=owner,previous=left[key]['prior'],anchor=nearest[2],
                source=page['pin'],title=nearest[3],proof=evidence,optical=g.checksum(reads),permissions=[],
                speech=None,custody=None,presence=None)
    data=F.verified();require(data['revision']==rev)
    return dict(format='source-attributions.1',revision=rev,inputs=PARENTS,authority='source-only',
                permissions=[],rows=results,member=member(data,units,pages,titles,cast,batches,verify))

DIGEST='a327006fad4612316b6412ed74dd4fa014fb7c8a03f7ffad301b8f6c5132c6c3'

class Directory:
    def __init__(self,revision):
        d=bound(NAME,DIGEST)
        require(d['inputs']==PARENTS and d['revision']==revision and d['authority']=='source-only' and not d['permissions'])
        self._rows=d['rows'];self._member=d['member']
        self._pending=N.Directory(revision).pending()
        for key,x in self._rows.items():
            require(self._pending.pop(key)['prior']==x['previous'] and not x['permissions'])
    def pending(self):
        from copy import deepcopy
        return deepcopy(self._pending)
    def inspect(self,role,token,unit,owner):
        require(role=='editor' and type(token)is str and token in self._rows)
        row=self._rows[token]
        require(unit==row['unit'] and owner==row['owner'])
        return dict(proof=g.checksum([DIGEST,token,row]),scope='possessive',permissions=[],
                    custody=None,speech=None,appearance=None)
    def membership(self,role,group,member,template):
        m=self._member
        require(role=='editor' and (group,member,template)==(m['group'],m['local'],m['template']))
        return dict(proof=g.checksum([DIGEST,m]),scope='declared-template',references=len(m['matches']),
                    permissions=[],actor=None,channel=None,eligibility=None,resources=None,actions=None)
