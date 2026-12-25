"""Independent review of the restricted atlas against frozen readings and glyphs."""
from pathlib import Path
import sys, json, re
from tempfile import TemporaryDirectory
from collections import Counter
from hashlib import sha256
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas as a
from atlas import g, require
from atlas_images import inspect

def check_edges(d,units):
    keys={k:(v['kind'],v['page']) for k,v in g.read(g.STAGE/'register.json')['keys'].items()}
    refs=[r for group in a.get('regions')['regions'] for r in group['references']]
    groups={u:v['section'] for u,v in units.items()}
    reverse={}
    for target,obj in d['targets'].items():
        kind,_,name=target.partition('/')
        require(kind==obj['kind'] and obj['unit'] in units)
        if kind in ('location','crypt','overland','plan-key'):
            require(keys[name]==(kind,units[obj['unit']]['pdf']))
        for ref in obj['uses']:
            require(ref not in reverse)
            reverse[ref]=target
    counts=Counter()
    for r,e in zip(refs,d['edges'],strict=True):
        require(r['unit']==e['unit'] and r['offset']==e['offset'] and r['type']==e['type'] and e['unit'] in groups)
        if r['status']!='candidate' or r['type']=='area-tag':
            require(e['target'] is None and e['destination'] is None and e['state']=='withheld' and e['id'] not in reverse)
            counts['withheld']+=1
            continue
        require(e['state']=='linked' and e['target']==reverse.pop(e['id']))
        dest=d['targets'][e['target']]
        require(dest['unit']==e['destination']==r['destination'] and e['end']>e['offset'])
        kind={'area':'overland','crypt':'crypt','heading':'location','chapter':'chapter','appendix':'appendix',
              'printed-page':'page'}[r['type']]
        require(dest['kind']==kind and e['target'].split('/',1)[1]==(r['destination'] if kind=='page' else r['key']))
        if kind=='page': require(units[dest['unit']]['pdf']==int(r['key'])+1)
        counts['crossGroup' if groups[e['unit']]!=groups[dest['unit']] else 'sameGroup']+=1
    require(not reverse and counts['withheld']==115 and sum(counts.values())==1276)
    return counts

def check_anchors(d,units,layout,path):
    expected={(k,c['offset']):c for k,u in units.items() for c in u['checks']}
    readings={(k['unit'],c['offset']):c for k in layout['units'] for c in k['thresholds']}
    seen=set()
    counts=Counter()
    with a.L.pdf.PdfDocument(path) as book:
        for r in d['rules']:
            k=r['unit']; pos=r['offset']; u=units[k]; check=expected.pop((k,pos))
            require(check['reviewed']==r['id'] and r['id'] not in seen and r['state']=='bounded')
            seen.add(r['id'])
            read=readings.pop((k,pos))
            page=book[u['pdf']-1]
            text=page.get_textpage()
            try:
                original=text.get_text_bounded()
                start,end=read['comparison']
                token=a.L.clean(original[start:end])[0]
                require(token==a.L.clean(u['text'][pos:r['end']])[0])
                value,=re.findall('[0-9]+',token)
                require(r['checks'][0]['dc']==int(value))
                for i,test in enumerate(r['checks']):
                    if i and r['options'].get('variantGate'):
                        l,h=r['options']['alternateSpan']
                        require(str(test['dc'])==u['text'][l:h])
                        require(a.L.clean(u['text'][pos:h])[0] in a.L.clean(original[start:start+180])[0])
                        counts['alternate']+=1
                    else:
                        require(test['dc']==int(value))
                        require(read['thresholds']==[int(value)-1,int(value)])
                    require(test['kind']==check['check']['kind'] and test['ability']==check['check']['ability'])
                    if 'skill' in test:
                        require(test['skill'] in check['check']['skill'].split(' or '))
                    counts['checks']+=1
                counts['sourceDecisions']+=1
            finally:
                text.close()
                page.close()
    require(not expected and not readings and counts['sourceDecisions']==164 and counts['alternate']==1)
    return counts

def projections():
    refusals=0
    with TemporaryDirectory(dir=g.WORK) as tmp:
        for role in a.ROLES:
            data=a.project(role)
            f=Path(tmp)/(role+'.json')
            with f.open('xb') as out:
                f.chmod(0o600)
                out.write(data)
            view=a.accept(role,f.read_bytes())
            require(view['permissions']==[] and view['role']==role)
            if role in ('source','map','story'):
                require(len(view['references'])==sum(len(t['uses']) for t in view['targets'].values()))
                for key,row in view['references'].items():
                    require(key in view['targets'][row['target']]['uses'])
            if role=='map': require(not view['checks'])
            if role in ('encounter','rule'):
                require(not view['references'] and all('success' not in c for c in view['checks'].values()))
            if role=='story':
                require(all('requires' not in c and 'checks' not in c for c in view['checks'].values()))
            bad=[(r,data) for r in a.ROLES if r!=role]
            for field,value in [('permissions',['play']),('setup',{}),('revision','mismatch'),
                                ('issues',[] if view['issues'] else ['added']),('authority','player')]:
                bad.append((role,g.encode(dict(view,**{field:value}))))
            bad.extend([(role,b'{"role":"source",'+data[1:]),(role,data[:-1]),('player',data)])
            for field in ('checks','references'):
                if view[field]:
                    altered=json.loads(data)
                    next(iter(altered[field].values()))['offset']+=1
                    bad.append((role,g.encode(altered)))
            for name,raw in bad:
                try: a.accept(name,raw)
                except ValueError: refusals+=1
                else: raise AssertionError('Unexpected authority')
    return refusals

def run():
    d=a.prepare()
    require(sha256(g.encode(d)).hexdigest()==a.ATLAS)
    a.publish('atlas',d)
    units,layout,path=a.L.inputs()
    totals=check_edges(d,units)
    totals.update(check_anchors(d,units,layout,path))
    media=inspect()
    require(sha256(g.encode(media)).hexdigest()==a.IMAGES)
    a.publish('atlas-images',media)
    rows=media['records']
    require(all(not r['allow'] and r['render']['meanMilli']<10000 for r in rows))
    totals.update(x for r in rows for x in r['roles'])
    markers=Counter(m['state'] for r in rows for m in r['marker'])
    require(markers=={'withheld':1,'located':1} and totals['control']==99 and totals['image']==9)
    totals.update(reopened=len(rows),markerLocated=markers['located'],markerHeld=markers['withheld'],
                  roles=len(a.ROLES),refusals=projections(),runtime=0,setup=0)
    print('PASS',json.dumps(totals,sort_keys=True))
if __name__=='__main__':
    try: run()
    except Exception as ex:
        import traceback
        print('STOP',type(ex).__name__,[(f.name,f.lineno) for f in traceback.extract_tb(ex.__traceback__)])
        sys.exit(1)
