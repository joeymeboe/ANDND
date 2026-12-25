"""Count literal profile spellings without using the roster's regular expressions."""
from collections import Counter, defaultdict
from copy import deepcopy
from hashlib import sha256
from pathlib import Path

import pypdfium2 as pdf
import guide as g
import roster


def require(ok):
    if not ok:
        raise ValueError('invalid occurrence evidence')


def occurrences(key,text):
    at=0
    while True:
        i=text.find(key,at)
        if i<0:
            break
        end=i+len(key)
        edges=(text[i-1:i] if i else '')+text[end:end+1]
        if not any(c.isalnum() or c in '_-' for c in edges):
            yield i,end
        at=i+1


def fold(text):
    return ''.join(ch.lower() if ch.isascii() else "'" if ch=='’' else ch for ch in text)


def independently(data,entries):
    path=Path(g.read(g.SOURCE/'manifest.json')['sources'][0]['locator'])
    require(g.digest(path)==data['layout']['source'])
    units=data['citations']['units']
    controls={r['unit']:r for r in data['layout']['units']}
    labels={}
    for row in entries:
        for names,kind in (([row['title']],'title'),(row['plural'],'plural'),(row['ambiguous'],'short')):
            for name in names:
                require(fold(name) not in labels)
                labels[fold(name)]=(row['id'],kind,row['unit'])
    result={}
    doc=pdf.PdfDocument(path)
    try:
        for key,u in units.items():
            if u['status']=='reserved':
                require('text' not in u and key not in controls)
                continue
            primary=fold(u['text'])
            require(key in controls and controls[key]['pdf']==u['pdf'])
            page=doc[u['pdf']-1]
            tp=page.get_textpage()
            try:
                raw=tp.get_text_bounded()
                require(sha256(raw.encode()).hexdigest()==controls[key]['comparison'])
                secondary=fold(' '.join(raw.split()))
            finally:
                tp.close()
                page.close()
            by_position={}
            for literal,(identifier,kind,owner) in labels.items():
                primary_hits=list(occurrences(literal,primary))
                if not primary_hits:
                    continue
                agree=len(primary_hits)==len(list(occurrences(literal,secondary)))
                for pos in primary_hits:
                    require(pos not in by_position)
                    by_position[pos]=(identifier,kind,owner,agree)
            occupied=defaultdict(set)
            for start,end in by_position:
                for i in range(start,end):
                    occupied[i].add((start,end))
            for (a,b),(identifier,kind,owner,agree) in by_position.items():
                overlaps=set().union(*(occupied[i] for i in range(a,b)))-{(a,b)}
                if any(stop-start>=b-a for start,stop in overlaps):
                    kind='nested'
                elif kind!='short':
                    if primary.startswith("'s",b):
                        kind='possessive'
                    elif not agree:
                        kind='layer'
                literal_owner=owner if kind in ('title','plural') else None
                result[(key,a,b)]=(identifier,kind,agree,literal_owner)
    finally:
        doc.close()
    return result


def validate(data,record,expected,entries):
    require(set(record)==set('format authority sourceRevision profiles headings checked appearances unassigned references revision'.split()))
    require(record['authority']=='review-only' and record['format']==1 and
            record['profiles']==data['profiles']['revision'] and record['headings']==roster.REVIEW and
            record['sourceRevision']==data['citations']['revision'])
    units=data['citations']['units']
    enabled={k for k,u in units.items() if u['status']=='review-only'}
    require(record['checked']==sorted(enabled))
    cases=record['appearances']
    require(len(cases)==len(expected))
    visited=set()
    other,groups,pairs,matched=set(),set(),set(),set()
    per_page=defaultdict(list)
    stats=Counter()
    for hit in cases:
        require(set(hit)==set('start end pattern candidates second unit source owner evidence authority'.split()))
        k,a,b=hit['unit'],hit['start'],hit['end']
        pos=k,a,b
        require(k in enabled and pos not in visited and pos in expected)
        visited.add(pos)
        per_page[k].append((a,b))
        ident,kind,agreed,origin=expected[pos]
        require(hit['candidates']==[ident] and hit['source']==units[k]['pin'] and hit['owner']==units[k]['section'])
        require(hit['pattern']==kind and hit['second'] is agreed and hit['evidence']==origin)
        require(hit['authority']=='review-only')
        if origin is None:
            stats['held']+=1
            stats[kind]+=1
        else:
            require(agreed and origin in enabled and kind in ('title','plural'))
            matched.add(ident)
            stats['exact']+=1
            stats[kind]+=1
            if origin!=k:
                stats['otherPage']+=1
                other.add(ident)
                pairs.add((ident,k))
                if units[origin]['section']!=units[k]['section']:
                    stats['otherGroup']+=1
                    groups.add(ident)
    require(matched=={r['id'] for r in entries})
    refs=record['references']
    profiles={p['id']:p for p in data['profiles']['profiles']}
    expected_defs={(e['unit'],profiles[e['id']]['source']['offset']) for e in entries}
    definitions=set()
    refs_seen=set()
    for r in refs:
        require(set(r)==set('unit start end method authority'.split()))
        k,a,b=r['unit'],r['start'],r['end']
        require(k in enabled and 0<=a<b<=len(units[k]['text']) and r['authority']=='review-only')
        require((k,a,b) not in refs_seen)
        refs_seen.add((k,a,b))
        if r['method']=='definition':
            definitions.add((k,a))
        else:
            require(r['method'] in ('stats','role','external'))
            stats['unresolvedReferences']+=1
    require(definitions==expected_defs)
    labels=set()
    for row in record['unassigned']:
        require(set(row)=={'label','occurrences','authority'} and row['authority']=='review-only')
        require(row['label'] not in labels)
        labels.add(row['label'])
        names=set()
        for x in row['occurrences']:
            require(set(x)=={'unit','start','end','method'} and x['method'])
            k,a,b=x['unit'],x['start'],x['end']
            require(k in enabled and 0<=a<b<=len(units[k]['text']) and (k,a,b) not in names)
            require(row['label']==fold(units[k]['text'][a:b]))
            require(not any(left<b and a<right for left,right in per_page[k]))
            names.add((k,a,b))
        require(len({p[0] for p in names})>=2 or any(x['method']!=['multi'] for x in row['occurrences']))
        stats['unassignedMentions']+=len(names)
    require(g.checksum({k:v for k,v in record.items() if k!='revision'})==record['revision'])
    return dict(stats,units=len(enabled),profileCores=len(definitions),allMentions=len(cases),
                distinctOtherPagePairs=len(pairs),profilesOnOtherPages=len(other),profilesAcrossGroups=len(groups),
                unassignedLabels=len(labels),runtimeIdentities=0,approvedAppearances=0)


def test(data):
    record=data['roster']
    entries=g.read(g.WORK/'roster-review.json')['entries']
    expected=independently(data,entries)
    totals=validate(data,record,expected,entries)
    # Synthetic cases test collisions even when the pinned titles happen to be distinct.
    a=dict(id='red',classOf='individual',title='Red Kite',ambiguous=['Kite'],plural=[])
    b=dict(a,id='blue',title='Blue Kite')
    c=dict(a,id='other')
    def patterns(source,secondary,*rows):
        return [x['pattern'] for x in roster.candidates(source,secondary,roster.surfaces(rows))]
    require(patterns('RED KITE','red kite',a)==['title','nested'])
    require(patterns('Kite','Kite',a,b)==['collision'])
    require(patterns('Red Kite','Red Kite',a,c)==['collision','collision'])
    require(patterns('Kite-tail kite2 1kite','',a)==[])
    require(patterns("Red Kite’s","Red Kite's",a)==['possessive','nested'])
    require(patterns('Red Kite','Red',a)==['layer','nested'])
    require(patterns('Kite','Kite',a)==['short'])
    denied=0
    for i in range(14):
        bad=deepcopy(record)
        exact=next(x for x in bad['appearances'] if x['evidence'])
        uncertain=next(x for x in bad['appearances'] if not x['evidence'])
        if i==0:
            bad['checked'].append(next(k for k,u in data['citations']['units'].items() if u['status']=='reserved'))
        elif i==1:
            bad['profiles']='different'
        elif i==2:
            exact['start']+=1
        elif i==3:
            exact['owner']='different'
        elif i==4:
            exact['candidates']=['different']
        elif i==5:
            uncertain['evidence']=exact['evidence']
        elif i==6:
            bad['appearances'].append(exact)
        elif i==7:
            bad['appearances'].pop()
        elif i==8:
            bad['unassigned'][0]['approved']=True
        elif i==9:
            bad['references']=[r for r in bad['references'] if r['method']!='definition']
        elif i==10:
            exact['authority']='active'
        elif i==11:
            exact['second']=False
        elif i==12:
            bad['unassigned'][0]['occurrences'][0]['end']+=1
        else:
            bad['authority']='active'
        bad['revision']=g.checksum({k:v for k,v in bad.items() if k!='revision'})
        try:
            validate(data,bad,expected,entries)
        except ValueError:
            denied+=1
        else:
            raise AssertionError('roster mutation accepted')
    return dict(totals,negativeControls=denied,syntheticCases=7)
