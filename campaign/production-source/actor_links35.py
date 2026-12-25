"""Source-only co-reference. A grammatical attribution is never a speaking role."""
from collections import Counter,defaultdict
import re
import actor_review31 as A
from atlas import L,g,require,pin
from atlas_rulebook import bound
from atlas_titles import FILES,cropboxes
from atlas_lexicon import norm,locate
from atlas_wrapped import orders
from intro_links import support

NAME='actor-links35'
INPUTS=[A.PIN,A.VARIANTS,A.ROSTER,A.SITES,A.LEXICON,A.INVENTORY,A.REVIEW,A.CONTRACTS,*FILES.values()]
ALIAS=re.compile(r'\b(?:called|named|disguised|double|alias|also known|imitating|impersonat\w*|another|different|other than)\b',re.I)
def inputs():
    prior=A.verified();old=bound('actor-variants',A.VARIANTS)
    roster=A.trusted('roster-v2',A.ROSTER)
    raw=A.source.sources();titles={v['id']:v for v in raw['roster-review']['entries']}
    rows=raw['roster']['appearances']
    links=defaultdict(list);pending={}
    for a,m in zip(rows,roster['mentions'],strict=True):
        token=m['id'];v=old['rows'][token]
        require(v['source']==g.checksum(a) and v['unit']==m['unit']==a['unit'])
        links[a['unit']].append((a,token,v))
        if not v['reference'] and v['scope']!='subspan' and token not in prior['duplicate'] and token not in prior['references']:
            pending[token]=v
    require(len(pending)==832 and prior['revision']==old['revision'])
    return prior,roster,titles,links,pending

def build():
    prior,roster,titles,links,pending=inputs()
    units,l,path=L.inputs();revision=l['revision']
    require(prior['revision']==revision)
    people={q['id']:q for q in roster['profiles'] if q['category']=='individual'}
    profiles={q['owner']:q for q in A.trusted('actor-contracts-v1',A.CONTRACTS)['profiles']}
    names=Counter(titles[i]['title'].split()[0] for i in people)
    idx=A.lexicon(units,l);pages=A.stored()['pages'];scans=A.readings(units,l)
    read=cropboxes(path)
    rows={};held={}
    for k,batch in links.items():
        text=units[k]['text'];page=pages[k];words=idx[k]
        def prove(a,b):
            if not 0<=a<b<=len(text):return None
            return support(page,words,text,a,b,read(units[k]['pdf']))
        for x,token,old in batch:
            if token not in pending:continue
            def hold(why):
                held[token]=dict(reason=why,prior=g.checksum(old))
            if x['pattern']!='short' or not x['second']:
                hold('insufficient-name');continue
            a,b=x['start'],x['end'];owner,=x['candidates']
            if owner not in people:
                hold('not-individual');continue
            first=titles[owner]['title'].split()[0];p=people[owner]
            if text[a:b]!=first or names[first]!=1:
                hold('multiple-readings');continue
            own=text[b:b+2] in ("'s","’s")
            end=b+2 if own else b
            if (a and text[a-1].isalnum()) or (end<len(text) and text[end].isalnum()):
                hold('substring');continue
            anchors=[(y,mid,v) for y,mid,v in batch if v['reference']==owner and y['pattern']=='title' and y['end']<=a]
            if not anchors:
                hold('no-earlier-title');continue
            y,mid,v=max(anchors,key=lambda r:r[0]['end'])
            left=y['start'];right=y['end']
            scope=p['evidence']
            within=p['unit']==k and scope['start']<=a<end<=scope['end'] and right<=scope['start'] and scope['start']-right<=120
            # Inside an independently bounded stat block, inspect the matching
            # fragment for aliases. No competing named actor can enter the block.
            if within and any(z['candidates']!=[owner] and z['pattern']!='nested'
                  and scope['start']<=z['start']<scope['end'] for z,_,_ in batch):
                hold('profile-conflict');continue
            if text[left:right]!=(titles[owner]['title'].upper() if within else titles[owner]['title']) or (not within and ALIAS.search(text,right,end)):
                hold('competing-reading');continue
            if any(z['candidates']!=[owner] and z['pattern']!='nested' and z['start']<end and right<z['end']
                   for z,other,v2 in batch if other!=token):
                hold('competing-actor');continue
            title=prove(left,right);short=prove(a,end)
            if not title or not short:
                hold('uncorroborated');continue
            # Exact optical suffix including apostrophe, not just alphanumerics.
            ordinals=short['text']['proof']['indices']
            lo,hi=ordinals
            if hi-lo!=1:hold('multiple-words');continue
            image=scans[k]['layers'][0]['words'][words['spans'][lo][6]]
            observed=image[5].strip('“”[]().,:;!?').replace('’',"'")
            if observed!=text[a:end].replace('’',"'"):
                hold('token-form');continue
            fragment=None
            if within:
                fragments=[f for f in profiles[owner]['fragments'] if f['span']['start']<=a<end<=f['span']['end']]
                if len(fragments)!=1:hold('fragment');continue
                part=fragments[0]['span']
                if ALIAS.search(text,part['start'],part['end']):
                    hold('competing-reading');continue
                fragment=g.checksum(fragments[0])
                kind='profile'
                bridge=g.checksum([p,profiles[owner],fragment])
            else:
                if any(right<=h['start']<end for h in page['headings']):
                    hold('other-heading');continue
                if re.search(r'["“”!?;:]',text[right:a]):
                    hold('voice-shift');continue
                result=A.span(page,words,text,left,end)
                if not result or not result['proof']['allOptical']:
                    hold('bridge');continue
                i,j=result['proof']['indices']
                # Reject paragraph breaks, a fresh indented line, or a
                # second named subject in the connecting prose.
                boxes=[z[4] for z in words['spans'][i:j]]
                if not orders(boxes) or any(y1[1]-x1[1]>52 for x1,y1 in zip(boxes,boxes[1:])):
                    hold('break');continue
                if re.search(r'\b[A-Z][a-z]+',re.sub(r'(?<=\. )(?:A|An|The|It|If|This|He|She|His|Her|They|Their|In|On|At|As)\b','',text[right:a])):
                    hold('new-subject');continue
                kind='continuous';bridge=g.checksum(result)
            rows[token]=dict(owner=owner,unit=k,source=units[k]['pin'],prior=g.checksum(old),parent=mid,
                parentProof=g.checksum(v),title=title,short=short,occurrence=g.checksum(x),image=g.checksum(image),
                bridge=bridge,scope=kind,possessive=own,fragment=fragment,permissions=[])
    require(rows.keys().isdisjoint(held) and rows.keys()|held.keys()==pending.keys())
    return dict(format='actor-local-links.1',revision=revision,inputs=INPUTS,rows=rows,held=held,
                permissions=[],authority='reference-only')

DIRECT='351f214d6ae71f88d715f698ce04bb4064935fa73d160e9e5242e2fd659241b0'
PROFILE='cb0c3999c499f164633decdc0e11d61f24f57c17f3c3a13f242fe4e5a60ef88b'

def verified():
    first=bound(NAME,DIRECT);d=bound('actor-profile-links35',PROFILE)
    require(first['rows']=={k:v for k,v in d['rows'].items() if v['scope']=='continuous'})
    require(first['held'].keys()==d['held'].keys()|{k for k,r in d['rows'].items() if r['scope']=='profile'})
    return d

class Verifier:
    def __init__(self,revision):
        d=verified()
        require(d['inputs']==INPUTS and revision==d['revision'] and not d['permissions'])
        self._data=d['rows']
    def inspect(self,role,mention,unit,owner):
        require(role=='editor' and type(mention) is str and mention in self._data)
        item=self._data[mention]
        require(item['unit']==unit and item['owner']==owner and not item['permissions'])
        return dict(receipt=g.checksum([PROFILE,role,mention,item]),attribution=item['possessive'],
                    authority='reference-only',permissions=[])
