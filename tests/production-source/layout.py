"""Independent shape, review coverage, and denial tests for the layout register."""
from collections import Counter
from copy import deepcopy
import re


def require(ok):
    if not ok:
        raise ValueError('review evidence rejected')


def compare(data,record):
    units=data['citations']['units']
    enabled={k for k,u in units.items() if u['status']=='review-only'}
    groups={g['id']:g for g in data['regions']['regions']}
    require(record['revision']==data['citations']['revision'] and record['authority']=='review-only')
    require(Counter(x['unit'] for x in record['units'])==Counter({k:1 for k in enabled}))
    require(Counter(x['group'] for x in record['groups'])==Counter({k:1 for k in groups}))
    classes={k:','.join(units[k]['risks']) or 'ordinary' for k in enabled}
    require(set(classes.values())==set(record['samples']))
    all_picks={}
    for row in record['groups']:
        g=groups[row['group']]
        require(row['review']==[u for u in g['units'] if u in enabled])
        require(row['blocked']==len(g['blocked']))
        require(row['flags']==sum(len(units[u]['risks']) for u in row['review']))
        require(row['controls']==sum(len(units[u]['checks']) for u in row['review']))
        picks=row['layoutSamples']
        require(set(picks)=={classes[u] for u in row['review']})
        for fmt,k in picks.items():
            require(k in row['review'] and fmt==classes[k])
            all_picks.setdefault(fmt,set()).add(k)
    require(all(k in all_picks[fmt] for fmt,k in record['samples'].items()))
    expected=[ref for g in groups.values() for ref in g['references']]
    require(len(expected)==len(record['links']))
    for a,b in zip(expected,record['links']):
        require(all(a[k]==b[k] for k in ('unit','destination','basis','offset')))
        require(b['review']==a['status'] and a['unit'] in enabled and b['owner']==units[a['unit']]['section'])
        require(b['offset']>=0 and b['basis'] in {'layer','reading','review'})
        if a['status']=='candidate':
            require(b['destination'] in enabled and b['targetGroup']==units[b['destination']]['section'])
        else:
            require(b['destination'] is b['targetGroup'] is None)
    risks=Counter()
    counts=Counter()
    for row in record['units']:
        k=row['unit']
        u=units[k]
        require(row['source']==u['pin'] and row['status']=='pending' and row['group']==u['section'])
        require(row['pdf']==u['pdf'] and sorted(row['flags'])==u['risks'])
        raster=row['raster']
        require(re.fullmatch('[0-9a-f]{64}',raster['pin']) and raster['levels'][0]<raster['levels'][1])
        w,h=raster['size']
        for hit in raster['samples']:
            left,top,right,bottom=hit['box']
            require(0<=left<right<=w and 0<=top<bottom<=h and hit['contrast']>=10)
            counts['glyphSamples']+=1
        if not raster['samples']:
            require(not u['text'] and 'image' in row['inspection'])
        checks={t['offset']:t for t in u['checks']}
        require(len(checks)==len(row['thresholds'])==len(set(t['offset'] for t in row['thresholds'])))
        marked=set()
        for t in row['thresholds']:
            other=t['comparison']
            require(t['offset'] in checks and 0<=other[0]<other[1] and tuple(other) not in marked)
            marked.add(tuple(other))
            wanted=checks[t['offset']]['check']['dc']
            require(t['thresholds']==[wanted-1,wanted] and t['expected']==[False,True] and t['approval']=='withheld')
            counts['repeatedCues']+=int(t['repeat'])
            counts['matchedCues']+=1
        for span in row['disagreements']:
            a,b=span['source']
            require(0<=a<=b<=len(u['text']))
            require(all(a>=x+len(t['cue']) or b<=x for x,t in checks.items()))
            counts['disputedSpans']+=1
        require({r['kind']:r['offsets'] for r in row['review']}=={t:v for t,v in u['markers'].items() if v})
        for r in row['review']:
            require(len(r['required'])>=2 and all(0<=i<len(u['text']) for i in r['offsets']))
            counts['indexedMarkers']+=len(r['offsets'])
        require(bool(row['disagreements'])==bool(set(row['inspection'])&{'text','order'}))
        if 'text' in row['inspection']:
            disputed=row['glyphReview']
            require(disputed['unit']==k and disputed['disposition']=='withhold'
                    and disputed['finding']=='unconfirmed-in-image' and disputed['tag'] in ('digit','letter'))
            counts['withheldGlyphs']+=1
        require(row['method']==('inspect-original' if row['inspection'] else 'compare-ordinary'))
        counts['inspectedUnits']+=1
        counts['matchingOrder']+=int(not row['disagreements'])
        counts['flagsLocated']+=len(row['flags'])
        risks.update(row['inspection'])
    return dict(counts,issues={k.replace('-',''):v for k,v in risks.items()},
                layoutTypes=len(all_picks),groupSamples=sum(len(x) for x in all_picks.values()),
                locatedLinks=len(expected),openGroups=sum(bool(x['review']) for x in record['groups']))


def validate(data):
    record=data['layout']
    summary=compare(data,record)
    # Single-field corruptions must not pass by virtue of other valid evidence.
    denied=0
    for mode in range(13):
        bad=deepcopy(record)
        row=bad['units'][0]
        if mode==0:
            bad['units'].append(row)
        elif mode==1:
            bad['units'].pop()
        elif mode==2:
            row['raster']['pin']='wrong'
        elif mode==3:
            next(x for x in bad['units'] if x['thresholds'])['thresholds'][0]['thresholds'][0]+=1
        elif mode==4:
            next(x for x in bad['groups'] if x['layoutSamples'])['layoutSamples'].clear()
        elif mode==5:
            bad['revision']='wrong'
        elif mode==6:
            bad['links'][0]['owner']='wrong'
        elif mode==7:
            row['status']='approved'
        elif mode==8:
            next(x for x in bad['units'] if x['disagreements'])['disagreements'].clear()
        elif mode==9:
            bad['links'][0]['offset']=-1
        elif mode==10:
            next(x for x in bad['units'] if x['flags'])['flags'].clear()
        elif mode==11:
            next(x for x in bad['units'] if x['review'])['review'].clear()
        else:
            next(x for x in bad['units'] if 'glyphReview' in x)['glyphReview']['disposition']='approve'
        try:
            compare(data,bad)
        except ValueError:
            denied+=1
        else:
            raise AssertionError('invalid layout accepted')
    return dict(summary,refusals=denied)
