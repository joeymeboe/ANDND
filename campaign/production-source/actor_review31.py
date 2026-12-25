"""Source-bound actor references and a limited, isolated turn-budget comparison."""
from collections import Counter, defaultdict
import re
from atlas import L,g,require,trusted,pin
from atlas_conditions import span
from atlas_lexicon import lexicon,readings,LEXICON,INVENTORY
from atlas_review3 import stored,REVIEW
from atlas_ocr import seal
from atlas_rulebook import bound
from atlas_assignments import SITES
from actor_fields import ROSTER
from actor_variants import VARIANTS
import roster_v2 as source

RECORD='actor-review31.json'
CAST='c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487'
EVENTS='da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'
CONTRACTS='42af216c46163b88ee96ddff1d155738ba4bcc9e4c3a333aa8b355fb6f9eb100'
VERB=re.compile(r' (?:can|is|has|makes|takes|regains|uses|chooses|casts|moves|must|gains|targets|does|becomes|loses|appears|requires|turns|attempts|receives|spends|succeeds|fails)\b')
CAP=re.compile(r"([A-Z][a-z]+) can take ([1-9]) legendary actions, choosing from the options below\.")
WINDOW=re.compile(r"Only one legendary action option can be used at a time and only at the end of another creature['’]s turn\.")
RESET=re.compile(r"([A-Z][a-z]+) regains spent legendary actions at the start of (?:his|her|its) turn\.")
PRICE=re.compile(r"\b[A-Z][a-z]+ \(Costs ([1-9]) Actions?\)\.")

def politics():
    # A service link and the client's actual membership are independent.
    # Neither an individual's testimony nor a goal supplies collective authority.
    cast=trusted('actor-cast-v1',CAST)
    events=trusted('outcome-program',EVENTS)
    require(not cast['permissions'] and not events['permissions'])
    actors={p['id']:p for p in cast['actors']}
    records=events['records']
    groups=[k for k,v in records.items() if v['kind']=='faction']
    require(len(groups)==1)
    group=groups[0]
    declarations=records[group]
    subjects=[x['subject'] for x in events['memberships'] if x['membership']==group]
    require(len(set(subjects))==len(events['memberships'])==2)
    service=[k for k,p in actors.items() if p['links'].get('advancesAimsOf')==group]
    require(len(service)==1 and not set(service).intersection(subjects))
    require(all(actors[k]['source']==records[k]['source'] for k in subjects+service))
    together=[q for q in cast['encounters'] if sorted(q['participants'])==sorted(subjects)]
    require(len(together)==1)
    require(set(declarations['terms'])=={'actual','name','goal','knowledge'})
    return dict(source=g.checksum(declarations),membership=sorted(subjects),service=service,
                together=together[0]['id'],resources=None,channels=None,responses=None,permissions=[])

def build():
    src=source.sources()
    units,layout,_=L.inputs()
    old=bound('actor-variants',VARIANTS)
    profiles=trusted('roster-v2',ROSTER)
    contracts=trusted('actor-contracts-v1',CONTRACTS)
    sites=trusted('actor-sites-v1',SITES)
    titles={p['id']:p for p in src['roster-review']['entries']}
    pages=stored()['pages'];index=lexicon(units,layout);opt=readings(units,layout)
    require(old['revision']==layout['revision'] and not old['permissions'])
    positions={sig['binding']['mention']:row for group in sites['groups'].values() for page in group
               for row in page['sites'] for sig in row['signals'] if sig['kind']=='profile'}
    per=defaultdict(list)
    for mark,x in zip(profiles['mentions'],src['roster']['appearances'],strict=True):
        mid=mark['id'];v=old['rows'][mid];site=positions[mid]
        require(v['source']==g.checksum(x) and v['basis']==g.checksum(site))
        require(x['unit']==v['unit']==mark['unit'])
        per[x['unit']].append((x,mid,v,site))
    def locate(k,a,b):return span(pages[k],index[k],units[k]['text'],a,b)
    additions={};inside={}
    for k,rows in per.items():
        # A lexical subspan belongs to its enclosing title. Do not use it as
        # corroboration for either a second identity or another appearance.
        for x,mid,v,_ in rows:
            if v['scope']!='overlap':continue
            a=x['start'];b=x['end']
            possible=[(z,t,p) for z,t,p,_ in rows if t!=mid and z['start']<=a<b<=z['end']]
            if len(possible)!=1:continue
            parent,key,known=possible[0]
            if not known['reference']:continue
            full=locate(k,parent['start'],parent['end'])
            if not full or not full['proof']['allOptical']:continue
            require(known['scope'] in ('earlier','possessive') and parent['pattern'] in ('title','plural','possessive'))
            inside[mid]=dict(parent=key,source=g.checksum(v),evidence=full)
    budgets=[]
    for p in profiles['profiles']:
        key=p['id'];k=p['unit'];u=units[k];scope=p['evidence'];a,b=scope['start'],scope['end']
        text=u['text'];title=titles[key];rows=per[k]
        if p['category']!='individual':continue
        context,=[z for z in contracts['profiles'] if z['owner']==key]
        require(context['scope']==scope and context['source']==g.checksum(p))
        anchors=[(x,mid) for x,mid,v,s in rows if v['reference']==key and x['pattern']=='title'
            and a-120<=x['end']<=a and s['visual']['status']=='supported']
        if len(anchors)!=1:continue
        x0,parent=anchors[0]
        evidence=locate(k,x0['start'],x0['end'])
        if not evidence or not evidence['proof']['allOptical']:continue
        if any(v['reference'] not in (None,key) and a<=x['start']<b for x,mid,v,q in rows):continue
        token=title['title'].split()[0]
        if any(t['classOf']=='individual' and t['id']!=key and token==t['title'].split()[0] for t in titles.values()):continue
        subjects={}
        for x,mid,v,site in rows:
            l,h=x['start'],x['end']
            if not (a<=l<h<=b and x['pattern']=='short' and x['candidates']==[key] and x['second']
                    and v['scope']=='missing-or-competing-identity' and site['visual']['status']=='supported'
                    and text[l:h]==token):continue
            verb=VERB.match(text,h,b)
            if not verb:continue
            if any(y['start']<h and l<y['end'] for y,t,o,_ in rows if t!=mid):continue
            clause=locate(k,l,verb.end())
            if not clause or not clause['proof']['allOptical']:continue
            fragments=[f for f in context['fragments'] if f['span']['start']<=l<h<=f['span']['end']]
            require(len(fragments)==1)
            additions[mid]=dict(parent=parent,source=g.checksum(v),title=evidence,profile=g.checksum(p),
                     reference=key,unit=k,proof=clause,fragment=g.checksum(fragments[0]))
            subjects[l]=mid
        for cap in CAP.finditer(text,a,b):
            window=WINDOW.match(text,cap.end()+1,b)
            require(window and text[cap.end()]==' ')
            reset=RESET.match(text,window.end()+1,b)
            require(reset and text[window.end()]==' ' and reset[1]==cap[1]==token)
            require(cap.start() in subjects and reset.start() in subjects)
            price,=PRICE.finditer(text,reset.end(),b)
            # Require the two intervening labels and their separate body
            # sentences, but never infer a default cost for those options.
            interim=list(re.finditer(r' [^.]+\.',text[reset.end():price.start()]))
            require(len(interim)==4 and ''.join(m[0] for m in interim)+' '==text[reset.end():price.start()])
            withheld=[]
            for i in (0,2):
                label=interim[i]
                require(re.fullmatch(r' [A-Z][a-z]+(?: [A-Z][a-z]+)?\.',label[0]))
                require(interim[i+1][0].startswith(' '+token+' '))
                withheld.append(source.proof(u,reset.end()+label.start()+1,reset.end()+label.end()))
            stamps=[]
            for m in (cap,window,reset,price):
                z=locate(k,*m.span())
                require(z and z['proof']['allOptical'])
                left,right=z['proof']['indices'];words=opt[k]['layers'][0]['words']
                tokens=[words[v[6]] for v in index[k]['spans'][left:right]]
                require(min(t[4] for t in tokens)>=80)
                observed=''.join(t[5] for t in tokens).replace('’',"'")
                require(observed==m[0].replace(' ','').replace('’',"'"))
                stamps.append(dict(position=z,minConfidence=min(t[4] for t in tokens),text=source.proof(u,*m.span())))
            require(1<int(price[1])<int(cap[2]))
            budgets.append(dict(owner=key,anchors=[subjects[cap.start()],subjects[reset.start()]],
                       source=g.checksum(p),clauses=stamps,unit=k,maximum=int(cap[2]),price=int(price[1]),
                       option=g.checksum(stamps[-1]),unpriced=withheld,permissions=[]))
    require(len(budgets)==1 and not set(additions).intersection(inside))
    return dict(version=1,revision=layout['revision'],authority='comparison-only',permissions=[],
                parents=[VARIANTS,ROSTER,SITES,LEXICON,INVENTORY,REVIEW,CAST,EVENTS,CONTRACTS],
                duplicate=inside,references=additions,budget=budgets[0],group=politics())

PIN='ea6fe8693c9f114defeefbd08e014b6e111f31786aca2ff33c2f07cf4d1e1c4a'

def verified():return trusted(RECORD[:-5],PIN)

class Directory:
    """References remain distinct from an actor assignment or a power."""
    def __init__(self,role,revision):
        packet=verified()
        require(role=='editor' and revision==packet['revision'])
        self._packet=packet
    def offer(self,identifier,unit):
        require(type(identifier) is str and identifier in self._packet['references'])
        row=self._packet['references'][identifier]
        require(row['unit']==unit)
        return dict(identifier=identifier,unit=unit,proof=g.checksum([PIN,row]))
    def compare(self,record,owner):
        require(type(record) is dict and g.encode(record)==g.encode(self.offer(record.get('identifier'),record.get('unit'))))
        row=self._packet['references'][record['identifier']]
        require(owner==row['reference'])
        return dict(parent=row['parent'],subject=owner,placement=None,permissions=[])
