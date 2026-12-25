"""Duration-only evidence with no activation, event, calendar or encounter authority."""
import re
from atlas import require,L,g,pin
from atlas_conditions import span,stored,lexicon,FOLDER,CONDITIONS,checked
from outcome_sources import FIXED,SCALE
PARENT='b61c99d728e0d29657cfc4f93a63ddffbd2870c023d846f8221223b7a4395eaa'
NUMBERS={name:i for i,name in enumerate('one two three four five six seven eight nine ten eleven twelve'.split(),1)}
NUMBERS.update(a=1,an=1)
DIE=re.compile(r'([1-9]|1[0-9]|20)d(4|6|8|10|12|20)')
def measure(text,start,end):
    m=FIXED.fullmatch(text[start:end])
    if not m:return None
    name=m['unit'].lower();op=(m['cue'] or '').lower();count=m['count'].lower()
    if name not in SCALE or op not in ('in','takes','for','after','within','lasts','every'):return None
    if re.search(r'\b(?:up to|at most|less than|more than|at least|about|nearly|approximately|roughly|once|minimum|maximum) $',text[:start],re.I):return None
    if re.match(r'(?: (?:or|to|per|after|before|unless|if|at|later|plus|minus|and|except|until)\b|[+–-])',text[end:],re.I):return None
    out=dict(operator=op,clock='round' if name=='round' else 'second',scale=SCALE[name])
    if count in NUMBERS:
        n=NUMBERS[count]
        if bool(m['plural'])!=(n!=1):return None
        return dict(out,constant=n)
    roll=DIE.fullmatch(count)
    if not roll or not m['plural']:return None
    return dict(out,number=int(roll[1]),sides=int(roll[2]))

def source():
    g.src.ensure_private(g.WORK,True)
    p=g.WORK/'outcome-sources.json'
    g.src.ensure_private(p)
    require(g.digest(p)==PARENT)
    return g.read(p)

def build():
    data=source()
    u,l,_=L.inputs()
    review=stored()['pages']
    index=lexicon(u,l)
    cond=checked()
    require(data['revision']==l['revision']==cond['revision'] and not data['permissions'])
    accepted={};held=[];prior=[]
    for row in data['times']:
        ident=row['id']
        if row['amount']:
            prior.append(ident)
            continue
        k=row['unit'];body=u[k]['text'];e=row['evidence']
        a,b=e['start'],e['end']
        require(pin(body[a:b])==e['digest'] and e['pin']==u[k]['pin'])
        amount=measure(body,a,b)
        proof=span(review[k],index[k],body,a,b)
        if row['type'] not in ('word-or-article','roll-needed') or not amount or not proof or not proof['proof']['allOptical']:
            held.append(ident)
            continue
        accepted[ident]=dict(measure=amount,proof=proof,source=g.checksum(row),region=row['region'],
                             conditions=[m for m in row['markers'] if m in cond['rows']])
    require(len(accepted)+len(prior)+len(held)==len(data['times']))
    return dict(format='timing.1',revision=l['revision'],permissions=[],authority='duration-only',
                parent=PARENT,conditions=CONDITIONS,approved=accepted,prior=prior,held=held)
