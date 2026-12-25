"""Independently reconcile all issue dispositions from a freshly opened consumer."""
from collections import Counter
import json,sys,traceback
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_edition as E
from atlas import require,g,L,pin
from atlas_lexicon import norm

def run():
    data=E.verified();require(data==E.build())
    older=E.B.verified();revision=older['revision']
    stats=Counter();supp=Counter();byrole=Counter();seen=set();paired={}
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:stats['denials']+=1;return
        raise AssertionError
    deny(E.Editor,'old')
    first=E.Editor(revision);other=E.Editor(revision)
    original=E.B.Curator(revision)
    head=E.bound('title-bounds',E.LABELS);require(E.labels()==head)
    units,layout,path=L.inputs();pages=E.P.stored()['pages'];read=E.T.cropboxes(path)
    for k,p in pages.items():
        for j,h in enumerate(p['headings']):
            if h['status']=='located':continue
            token=g.checksum(['heading',k,j])
            require((token in head['labels'])!=(token in head['held']))
            if token in head['held']:continue
            r=head['labels'][token];u=units[k]
            line,tag=u['headings'][j]
            require(line==h['line'] and pin(tag)==h['token'])
            sections=read(u['pdf'])[r['start']:r['start']+r['length']]
            require(g.checksum(sections)==r['bounds'] and norm(' '.join(q for _,q in sections))==norm(tag))
            stats['corroboratedTitles']+=1
    require(len(head['held'])+stats['corroboratedTitles']==87)
    samples=[]
    for n,batch in older['groups'].items():
        group=int(n)
        expected={q['entry']:q for q in batch['issues']}
        units0=data['groups'][n]
        require(expected.keys()==units0['issues'].keys() and g.checksum(batch)==units0['parent'])
        for role in E.B.ROLES:
            raw=first.export(role,group)
            doc=other.restore(raw,role,group)
            refs=doc['original']['records']
            require(original.export(role,group)==g.encode(doc['original']))
            require(doc['role']==role and doc['group']==group and doc['permissions']==[])
            keys=[v['token'] for v in refs]
            require(not seen.intersection(keys) and len(keys)==len(set(keys)))
            seen.update(keys)
            if role=='source':
                stats['originalRecords']+=len(refs);stats['units']+=len(batch['units'])
                for r in refs:
                    if 'peer' in r:paired[r['token']]=r['peer']
            issues={q['token']:q for q in doc['issues']}
            require(len(issues)==len(doc['issues']) and {t['token'] for t in refs if 'issue' in t}==issues.keys())
            for q in refs:
                if 'issue' not in q:continue
                ticket=issues[q['token']]
                require(q['issue']==ticket['issue'] and ticket['owner']==q['owner']
                    and ticket['permissions']==[] and ticket['state']==q['state'])
                if role=='source':
                    stats['issues']+=1
                    stats['withSupplement']+=bool(ticket['evidence'])
                for item in ticket['evidence']:
                    what=item['reading']
                    if role=='source':supp[what]+=1
                    byrole[role]+=1
                    require(role=='source' or (role==q['owner'] and what not in ('title-bounds','first-subject-only','confirmed-witness-only')))
                    require(set(item)=={'reading','proof'} and len(item['proof'])==64)
                    if what in ('condition','instruction-limit'):
                        samples.append((role,group,q['token'],raw))
                    if what=='direction':require(q['kind']=='cue-outcome')
                    if what=='single-frame':require(q['kind']=='figure')
            stats['views']+=1
            deny(other.restore,raw,role,(group+1)%25)
            deny(other.restore,raw,'source' if role!='source' else 'map',group)
            deny(other.restore,raw,role,True)
            deny(other.restore,g.encode({**doc,'permissions':['apply']}),role,group)
            deny(other.restore,g.encode({**doc,'edition':E.B.BUNDLE}),role,group)
            deny(other.restore,g.encode({**doc,'setup':True}),role,group)
            if issues:
                item=next(iter(issues.values()))
                item['state']='authorized'
                deny(other.restore,g.encode(doc),role,group)
                item['evidence']=[]
                item['receipt']='0'*64
                deny(other.restore,g.encode(doc),role,group)
    require(len(paired)==2396 and all(a!=b and paired[b]==a for a,b in paired.items()))
    require(len(samples)==254 and stats['units']==237 and stats['issues']==2313 and stats['originalRecords']==6178)
    require(stats['views']==125 and supp['single-frame']==111 and supp['title-bounds']==33 and supp['direction']==25)
    # Exercise one ticket of each role and each actual comparison kind at
    # the new loader. Individual branch truth tables already have receipts.
    checked=set()
    for role,group,token,raw in samples:
        doc=json.loads(raw)
        match,=[v for v in doc['issues'] if v['token']==token]
        kind=role,match['evidence'][0]['reading']
        if kind in checked:continue
        checked.add(kind)
        editor,offer=other.condition(raw,role,group,token)
        require(editor.decide(offer,{t:None for t in offer['terms']})==dict(status='pending',comparison=None,permissions=[]))
        deny(other.condition,raw,role,group,token+'0')
        deny(editor.decide,{**offer,'authority':'read'},dict.fromkeys(offer['terms'],True))
    require(len(checked)==4)
    print('PASS',json.dumps(dict(stats,paired=len(paired)//2,distinctEvidence=supp,roleEvidence=byrole),sort_keys=True))
    print('One editor edition',E.EDITION,'No new executable claim. Original permission and issue inventory unchanged.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
