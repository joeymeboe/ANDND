"""Comparison-only timing audit for the exact held set in timing.1.

No location, calendar, action permission, absolute deadline, implicit roll,
or initiative conversion can be obtained from the private review record.
"""
import json
from pathlib import Path
import os
import re
from tempfile import NamedTemporaryFile
from hashlib import sha256
from types import MappingProxyType

from atlas_timing import L, span, stored, lexicon, NUMBERS, DIE
from atlas_lexicon import iou
from outcome_sources import FIXED, ANCHOR, SCALE
from outcome_timeline import INVENTORY
from outcome_program import BASE, FOLDER, PINS, checked, private, require, seal, encode

REVIEW='ab73902aaa4a745321f42e49f7168d3a7465f7d4df5f2b411c203c089270633c'
DIE_TERM = re.compile(r'\b([1-9lIioO][0-9lIioO]?d[0-9lIioO]+) \+ $',re.I)
QUALIFIED = re.compile(r'\b(?:about|roughly|almost|usually|approximately|nearly|minimum|maximum|at most|not more than|up to) $',re.I)


def bounds(text, a, b):
    """Return the full operator span, including necessary qualifiers."""
    earlier=text[:a].lower()
    later=text[b:].lower()
    part=text[a:b]
    anchor=ANCHOR.fullmatch(part)
    if anchor:
        mode, name=map(str.lower,anchor.groups())
        nxt=mode=='next'
        if nxt:
            if not earlier.endswith('until the '):
                return 'calendar-qualifier'
            a-=len('until the ')
            mode='until'
        if mode not in ('at','until') or QUALIFIED.search(text[:a]):
            return 'calendar-qualifier'
        return a,b,dict(kind='anchor',relation=mode,anchor=seal(name),next=nxt)
    m=FIXED.fullmatch(part)
    if not m:return 'unmatched'
    name=m['unit'].lower()
    cue=(m['cue'] or '').lower()
    raw=m['count'].lower()
    # Parenthetical alternative units point to the existing amount.
    if name=='round' and earlier.endswith(' seconds (') and later.startswith(')'):
        return a,b,dict(kind='alias')
    if QUALIFIED.search(earlier.replace('·','')):return 'approximate'
    if name in ('second','round') and raw in ('a','an') and not cue:
        if not re.match(r' (?:goes|passes) by\b',later):
            return 'ambiguous-noun'
    if name not in SCALE and name!='month':return 'unit'
    clock='round' if name=='round' else 'month' if name=='month' else 'second'
    measure=dict(kind='amount',clock=clock,scale=SCALE.get(name,1))
    die=DIE.fullmatch(raw)
    if die:
        if not m['plural']:return 'number-agreement'
        measure.update(dice=int(die[1]),sides=int(die[2]),plus=0)
    else:
        n=int(raw) if raw.isdecimal() else NUMBERS.get(raw)
        if not n or bool(m['plural'])!=(n!=1):return 'number-agreement'
        measure['value']=n
    def prefix(pattern):
        return re.search(r'\b(?:'+pattern+r') $',earlier)
    def suffix(pattern):
        return re.match(' (?:'+pattern+r')\b',later)
    def result(relation,left=None,right=None):
        lo=a if left is None else left.start()
        hi=b if right is None else b+right.end()
        if QUALIFIED.search(text[:lo]):return 'approximate'
        return lo,hi,dict(measure,relation=relation)
    formula=DIE_TERM.search(text[:a])
    if formula:
        if cue or die or not raw.isdecimal():return 'compound'
        pre=re.search(r'\b(lasts for|requires|after|last) $',text[:formula.start()],re.I)
        if not pre:return 'compound'
        # The glyph layer alone cannot convert l/I/o to digits. Optical
        # corroboration and checked boxes are mandatory in recover_formula.
        relation={'lasts for':'interval','requires':'cost','after':'offset','last':'history'}[pre[1].lower()]
        return pre.start(),b,dict(measure,relation=relation,readback=True)
    if earlier.endswith(('+ ','- ','– ')):return 'compound'
    if cue=='at least':return result('minimum')
    if cue=='until' and (u:=suffix('have passed')):return result('elapsed',right=u)
    if cue=='for' and (u:=suffix('or more')):return result('minimum',right=u)
    if cue=='takes' and (u:=suffix('to')):return result('cost',right=u)
    if cue=='in' and die and (u:=suffix('if')):return result('conditional-offset',right=u)
    if cue=='within' and name=='month':return result('calendar-window')
    if cue:return 'cue-scope'
    if die and (u:=prefix('remaining duration of')):return result('remaining',left=u)
    if (u:=prefix('more than|less than|over')):
        direction='below' if u[0].startswith('less') else 'above'
        history=suffix('ago')
        return result(('history-' if history else '')+direction,left=u,right=history)
    if (u:=prefix('past')):return result('lookback',left=u)
    if (u:=prefix('requires')):return result('cost',left=u)
    if (u:=prefix('for the next')):return result('interval',left=u)
    if (u:=prefix('after another')):return result('additional-offset',left=u)
    if (u:=suffix('ago')):return result('history',right=u)
    if (u:=suffix('after')):return result('relative-offset',right=u)
    if name=='round' and (u:=suffix('goes by|passes by')):return result('elapsed',right=u)
    if '\ufffd' in text[a-8:b+4] or '·' in text[a-4:a]:return 'disrupted-context'
    if name=='month':return 'calendar-qualifier'
    return 'no-operator'


def recover_formula(text,unit,start,a,b,measure,index,inventory):
    """Check an original glyph ambiguity against one aligned four-token optical run."""
    m=DIE_TERM.search(text[:a])
    if not m:return None
    glyph=m[1].lower()
    plausible=glyph.replace('l','1').replace('i','1').replace('o','0')
    if not DIE.fullmatch(plausible):return None
    ref=FIXED.fullmatch(text[a:b])
    scan=checked(FOLDER/(unit+'.json'),inventory['units'][unit])
    require(scan['unit']==unit and not scan['permissions'])
    words=scan['layers'][0]['words']
    hits=[i for i,v in enumerate(words) if v[5].lower()==plausible]
    if len(hits)!=1:return None
    i,=hits
    run=words[i:i+4]
    if len(run)!=4 or len({tuple(w[6:]) for w in run})!=1:return None
    if min(w[4] for w in run)<80 or any(not -12<=y[0]-x[2]<=52 for x,y in zip(run,run[1:])):return None
    if run[1][5]!='+' or run[2][5]!=ref['count'] or run[3][5].lower().rstrip('.,;:')!=text[a:b].split()[-1].lower():
        return None
    initial=[v for v in index['spans'] if start<=v[0]<m.start()]
    terms=[v for v in index['spans'] if m.start()<=v[0]<b]
    if len(terms)!=3 or not initial or any(t[5]!='optical' for t in initial):return None
    if terms[0][5]!='glyph' or iou(terms[0][4],run[0])<700:return None
    if [t[6] for t in terms[1:]]!=[i+2,i+3]:return None
    if initial[-1][6]+1!=i:return None
    die=DIE.fullmatch(run[0][5].lower())
    require(die)
    out=measure.copy()
    out.pop('readback')
    out.update(dice=int(die[1]),sides=int(die[2]),plus=out.pop('value'))
    return out,dict(inventory=inventory['units'][unit],span=[i,i+4],proof=seal(run),glyph=seal(glyph))


def optical_operator(text,unit,a,b,proof,index,inventory):
    """Recover one adjacent operator, never a missing number or an activation."""
    if not proof or not proof['proof']['allOptical']:return None
    left,right=proof['proof']['indices']
    refs=index['spans'][left:right]
    if len(refs)!=2 or refs[1][6]!=refs[0][6]+1:return None
    i=refs[0][6]
    if i<1:return None
    layer=checked(FOLDER/(unit+'.json'),inventory['units'][unit])
    require(layer['unit']==unit and not layer['permissions'])
    words=layer['layers'][0]['words']
    if len(words)<i+3:return None
    before,count,unitword,after=words[i-1:i+3]
    if count[6:]!=unitword[6:] or not 0<=unitword[0]-count[2]<=30:return None
    if any(iou(ref[4],word)<700 for ref,word in zip(refs,[count,unitword])):return None
    amount=text[a:b].lower().split()
    if amount!=[count[5].lower(),unitword[5].lower().rstrip('.,;:')]:return None
    if amount[1].rstrip('s') not in ('minute','hour','day'):return None
    n=int(amount[0]) if amount[0].isdigit() else NUMBERS.get(amount[0])
    if not n or (n!=1)!=amount[1].endswith('s'):return None
    prefix=before[5].lower()
    suffix=after[5].lower().rstrip('.,;:')
    if suffix=='ago' and unitword[6:]==after[6:] and 0<=after[0]-unitword[2]<=30:
        first,last=i,i+3
        relation='history'
    elif prefix in ('past','for'):
        if before[6:]==count[6:]:
            if not 0<=count[0]-before[2]<=30:return None
        elif (prefix!='past' or before[6:8]!=count[6:8] or before[8]+1!=count[8]
              or not 15<=count[1]-before[1]<=55 or not re.search(r'\bpast ?- $',text[:a].lower())):
            return None
        first,last=i-1,i+2
        relation='lookback' if prefix=='past' else 'interval'
        if suffix=='every':
            if unitword[6:]!=after[6:] or not 0<=after[0]-unitword[2]<=30:return None
            relation='per-occurrence'
            last+=1
    else:return None
    run=words[first:last]
    if min(w[4] for w in run)<85:return None
    return (dict(kind='amount',clock='second',scale=SCALE[amount[1].rstrip('s')],value=n,relation=relation),
            dict(inventory=inventory['units'][unit],span=[first,last],proof=seal(run),operator=True))


def compile_rows():
    base=checked(BASE/'outcome-sources.json',PINS['outcome-sources'])
    prior=checked(FOLDER/'timing.json',PINS['timing'])
    require(prior['parent']==PINS['outcome-sources'] and prior['revision']==base['revision'])
    require(not prior['permissions'] and not base['permissions'])
    active=set(prior['approved'])|set(prior['prior'])
    held=set(prior['held'])
    rows={q['id']:q for q in base['times']}
    require(len(active)==65 and len(held)==79 and not active&held and held|active==set(rows))
    units,layout,_=L.inputs()
    pages=stored()['pages']
    words=lexicon(units,layout)
    inventory=checked(FOLDER/'inventory.json',INVENTORY)
    require(base['revision']==layout['revision'])
    revised={}
    for name in prior['held']:
        original=rows[name]
        k=original['unit'];e=original['evidence'];body=units[k]['text']
        a,b=e['start'],e['end']
        require(sha256(body[a:b].encode()).hexdigest()==e['digest'] and e['pin']==units[k]['pin'])
        ident=dict(source=seal(original),unit=k,region=original['region'],evidence=e)
        result=bounds(body,a,b)
        if type(result) is str:
            if result in ('compound','disrupted-context','no-operator'):
                proof=span(pages[k],words[k],body,a,b)
                candidate=optical_operator(body,k,a,b,proof,words[k],inventory)
                if candidate:
                    term,other=candidate
                    revised[name]=dict(ident,kind='amount',proof=proof,alternate=other)
                    revised[name].update(term)
                    continue
                if not proof or not proof['proof']['allOptical']:result='alignment'
            revised[name]=dict(ident,kind='held',reason=result)
            continue
        lo,hi,definition=result
        proof=span(pages[k],words[k],body,lo,hi)
        if not proof:
            revised[name]=dict(ident,kind='held',reason='disputed-span')
            continue
        if definition.get('readback'):
            both=recover_formula(body,k,lo,a,b,definition,words[k],inventory)
            if not both:
                revised[name]=dict(ident,kind='held',reason='optical-formula')
                continue
            definition,alternate=both
            ident['alternate']=alternate
        elif not proof['proof']['allOptical']:
            revised[name]=dict(ident,kind='held',reason='operator-proof')
            continue
        if definition['kind']=='alias':
            linked=[j for j in active if rows[j]['unit']==k and rows[j]['evidence']['end']==a-2]
            require(len(linked)==1 and rows[linked[0]]['amount']['clock']=='second')
            definition['existing']=linked[0]
        revised[name]=dict(ident,proof=proof,**definition)
    return dict(format=1,authority='comparison-only',permissions=[],revision=base['revision'],
                base=PINS['outcome-sources'],parent=PINS['timing'],inventory=INVENTORY,rows=revised)


def publish(data):
    raw=encode(data)
    require(sha256(raw).hexdigest()==REVIEW)
    private(BASE,True)
    path=BASE/'outcome-time-review.json'
    if not path.exists():
        with NamedTemporaryFile(dir=BASE,prefix='outcome-time-',delete=False) as f:
            try:
                f.write(raw)
                f.flush()
                os.fsync(f.fileno())
                os.link(f.name,path)
            finally:
                Path(f.name).unlink(missing_ok=True)
    private(path)
    require(path.read_bytes()==raw)
    return sha256(raw).hexdigest()


class Comparisons:
    """Compare supplied observations only. All clocks are independent."""
    def __init__(self, raw, revision):
        require(type(raw) is bytes and sha256(raw).hexdigest()==REVIEW)
        data=json.loads(raw)
        require(type(revision) is str and revision==data['revision'])
        require(data['format']==1 and data['authority']=='comparison-only' and data['permissions']==[])
        require(data['base']==PINS['outcome-sources'] and data['parent']==PINS['timing'] and data['inventory']==INVENTORY)
        prior=checked(FOLDER/'timing.json',data['parent'])
        original=checked(BASE/'outcome-sources.json',data['base'])
        require(revision==prior['revision']==original['revision'])
        require(set(data['rows'])==set(prior['held']))
        ids={row['id']:row for row in original['times']}
        for key,row in data['rows'].items():
            require(row['source']==seal(ids[key]))
            require(all(row[k]==ids[key][k] for k in ('unit','region','evidence')))
        self._rows=MappingProxyType({k:MappingProxyType(v) for k,v in data['rows'].items()})

    def _get(self, key, region, unit, kind):
        require(all(type(x) is str for x in (key,region,unit)))
        row=self._rows.get(key)
        require(row and row['region']==region and row['unit']==unit and row['kind']==kind)
        return row

    def compare(self, key, region, unit, clock, observed, faces=()):
        row=self._get(key,region,unit,'amount')
        require(type(clock) is str and clock==row['clock'])
        require(type(observed) is int and 0<=observed<2**53 and type(faces) is tuple)
        if 'value' in row:
            require(not faces)
            n=row['value']
        else:
            require(len(faces)==row['dice'] and all(type(v) is int and 1<=v<=row['sides'] for v in faces))
            n=sum(faces)+row['plus']
        ticks=n*row['scale']
        require(0<ticks<2**53)
        relation=row['relation']
        # Where the expression only denotes duration, cost or offset, no
        # caller can derive eligibility or a clock origin from equality.
        qualifies={'minimum':observed>=ticks, 'above':observed>ticks,
                   'history-above':observed>ticks, 'below':observed<ticks,
                   'history-below':observed<ticks}.get(relation)
        return dict(relation=relation,position=(observed>ticks)-(observed<ticks),
                    qualifies=qualifies,permissions=[])

    def contrast(self, key, region, unit, anchor, occurrence, position):
        """Keep an attested relative position tied to its exact symbolic boundary."""
        row=self._get(key,region,unit,'anchor')
        require(type(anchor) is str and anchor==row['anchor'])
        require(type(occurrence) is str and occurrence==('next' if row['next'] else 'named'))
        require(type(position) is int and -1<=position<=1)
        return dict(relation=row['relation'],occurrence=occurrence,position=position,permissions=[])

    def alias(self, key, region, unit):
        """Resolve to the original expression without a second calculation."""
        return dict(existing=self._get(key,region,unit,'alias')['existing'],permissions=[])
