"""Verify complete grammatical subjects against a second printed title.
This gives a named textual reference, never a sighting, alias or speaking role.
"""
from collections import defaultdict
from copy import deepcopy
import re
import profile_subjects38 as Q
from atlas import g, require, L
from atlas_rulebook import bound
from roster import fold,surfaces

B=Q.B
A=B.A
NAME='subject-names40'
PARENTS=[Q.DIGEST,B.PROFILE,A.PIN,A.ROSTER,A.LEXICON,A.REVIEW,B.A.VARIANTS,*B.FILES.values()]
def build():
    units,layout,path=L.inputs()
    rev=layout['revision']
    prior,cast,titles,batches,_=B.inputs()
    require(prior['revision']==rev)
    left=Q.Directory(rev).pending()
    aliases=surfaces(list(titles.values()))
    people={p['id'] for p in cast['profiles'] if p['category']=='individual'}
    index=A.lexicon(units,layout)
    pages=A.stored()['pages']
    scans=A.readings(units,layout)
    boxes=B.cropboxes(path)
    def verify(k,a,b):
        item=units[k]
        return B.support(pages[k],index[k],item['text'],a,b,boxes(item['pdf']))
    # Require a separate *full* printed reference already attributed by the
    # roster. Neither a heading guess nor a surname is a usable anchor.
    anchors=defaultdict(list)
    for k,batch in batches.items():
        text=units[k]['text']
        for x,token,old in batch:
            i=old['reference'];a=x['start'];b=x['end']
            if x['pattern']!='title' or i not in people:continue
            if text[a:b]!=titles[i]['title'] or B.ALIAS.search(text,max(0,a-30),b):continue
            printed=verify(k,a,b)
            if not printed:continue
            anchors[i,units[k]['section']].append((units[k]['pdf'],a,k,token,g.checksum([x,old,printed])))
    records={}
    for k,batch in batches.items():
        page=units[k];text=page['text']
        for x,token,old in batch:
            if token not in left or x['pattern']!='short' or not x['second']:continue
            owner,=x['candidates']
            if owner not in people:continue
            a=x['start'];b=x['end']
            name=text[a:b]
            verb=A.VERB.match(text,b)
            if not verb or name!=titles[owner]['title'].split()[0]:continue
            if list(aliases.get(fold(name),[]))!=[(owner,'short')]:continue
            if any(y['start']<b and a<y['end'] and tid!=token for y,tid,r in batch):continue
            # Bind the name and its own finite predicate only. No antecedent
            # is propagated through a sentence, dialogue or page boundary.
            lo=max(text.rfind(c,0,a) for c in '.;!?:')+1
            stop=text.find('.',b);hi=len(text) if stop==-1 else stop
            if B.ALIAS.search(text,lo,hi) or re.search(r'["“”]',text[lo:hi]):continue
            if any(y['candidates']!=[owner] and lo<=y['start']<hi for y,_,_ in batch):continue
            phrase=verify(k,a,verb.end())
            if not phrase:continue
            i,j=phrase['text']['proof']['indices']
            parts=index[k]['spans'][i:j]
            if len(parts)!=2 or (parts[0][0],parts[0][1])!=(a,b):continue
            if not B.orders([v[4] for v in parts]):continue
            visual=[scans[k]['layers'][0]['words'][v[6]] for v in parts]
            if min(m[4] for m in visual)<75 or any(m[5]!=text[v[0]:v[1]] for m,v in zip(visual,parts)):continue
            available=anchors.get((owner,page['section']))
            if not available:continue
            evidence=min(available,key=lambda r:(abs(r[0]-page['pdf']),r[0],abs(a-r[1]),r[1]))
            require(g.checksum(old)==left[token]['prior'] and old['source']==g.checksum(x))
            records[token]=dict(owner=owner,unit=k,previous=left[token]['prior'],section=page['section'],
                source=page['pin'],subject=phrase,optical=g.checksum(visual),anchor=evidence[3],proof=evidence[4],
                permissions=[],speaker=None,present=None)
    return dict(format='subject-names.1',inputs=PARENTS,revision=rev,authority='source-only',
                rows=records,permissions=[])

DIGEST='e19e36ac0371922d9bdebabcd3db50429cb8bc3c7f2945c447627f701cb5b278'
class Directory:
    def __init__(self,revision):
        d=bound(NAME,DIGEST)
        require(d['revision']==revision and d['inputs']==PARENTS and not d['permissions'])
        self._left=Q.Directory(revision).pending()
        self._rows=d['rows']
        for key,item in d['rows'].items():
            require(self._left.pop(key)['prior']==item['previous'] and not item['permissions'])
    def pending(self):return deepcopy(self._left)
    def inspect(self,role,token,unit,owner):
        require(role=='editor' and type(token)is str and token in self._rows)
        item=self._rows[token]
        require(unit==item['unit'] and owner==item['owner'])
        return dict(scope='printed-subject',receipt=g.checksum([DIGEST,token,item]),speaker=None,
                    appearance=None,activation=None,permissions=[])
