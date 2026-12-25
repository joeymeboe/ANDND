"""Verify source-only placement references against pilot and independent figure claims."""
import sys,json
from collections import Counter
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_assignments as ass
from atlas_ocr import seal
from atlas import get,require,g,L,trusted
from atlas_identities import key,inputs,graph
from atlas_scope import source_index
from atlas_conditions import checked

def verify():
    d=ass.establish()
    require(seal(ass.FOLDER,'assignments.json',d)==ass.ASSIGNMENTS)
    r=d['revision']
    reader=ass.Index(r)
    stats=Counter()
    def deny(fn,*args):
        try:fn(*args)
        except ValueError:stats['denials']+=1
        else:raise AssertionError
    deny(ass.Index,'old')
    rec,log,mentions,inventory=inputs()
    by={q['id']:q for q in rec}
    ids={n:key(v['kind'],n) for n,v in by.items()}
    places={ids[x['target']]:x for x in inventory if x['kind']=='map-key'}
    source=source_index()
    anchors={x['id']:x for x in get('anchors')['keys'] if x['kind']=='plan-key'}
    require(len(places)==len(anchors)==len(d['places'])==57)
    labels={x['mapKey'].lower() for x in get('intro')['places'] if x['mapKey']}
    tags={p['tag'].split('.')[-1].lower() for p in d['places'].values()}
    require(len(tags)==57 and not labels.intersection(tags))
    origins=set()
    declared={ids[n] for n,m in by.items() if m['kind'] in ('npc','encounter','faction')}
    require(declared==d['declarations'].keys())
    for name,p in d['places'].items():
        row=places.pop(name)
        f,t=p['figure'],p['tag']
        anchor=anchors.pop(t)
        require(t.lower().endswith('.'+row['observed'].lower()) and anchor['unit']==row['unit'])
        require(source['approved'][t]['figure']==f and g.checksum(row)==p['identity'])
        public=reader.project('map-citation',f,t)
        cast=reader.project('cast-citation',f,t)
        require(public['place']==cast['place']==name and 'records' not in public)
        require(not public['permissions'] and not cast['permissions'])
        require(reader.accept('cast-citation',f,t,cast) and reader.accept('map-citation',f,t,public))
        deny(reader.project,'play',f,t)
        deny(reader.project,'cast-citation','other',t)
        deny(reader.project,'map-citation',f,'wrong')
        deny(reader.accept,'map-citation',f,t,cast)
        deny(reader.accept,'cast-citation',f,t,public)
        deny(reader.accept,'cast-citation',f,t,dict(cast,permissions=['enter']))
        deny(reader.accept,'map-citation',f,t,dict(public,coordinates=[0,0]))
        for field in ('identity','level','place','source','revision','tag'):
            deny(reader.accept,'map-citation',f,t,dict(public,**{field:'wrong'}))
        entries={v['identity'] for v in cast['records']}
        for k in p['associations']:
            x=d['associations'][k]
            require(x['coordinates'] is None and x['trigger']=='unresolved' and x['place']==name)
            if x['kind'] in ('npc','encounter'):entries.remove(x['id'])
            origins.add((x['id'],x['place']))
            for mate in x['participants']:
                require(d['declarations'][mate]['place']==name)
                stats['participants']+=1
            stats[x['kind']]+=1
        require(not entries)
    require(not anchors and not places and len(origins)==len(d['associations']))
    holds={h['id'] for h in d['holds']}
    for name,m in by.items():
        at=m['data'].get('at')
        if not at:
            if m['kind']=='npc':holds.remove(ids[name])
            continue
        for dest in at if isinstance(at,list) else [at]:
            if ids[dest] in d['places']:origins.remove((ids[name],ids[dest]))
            else:holds.remove(ids[name])
    require(not origins and not holds)
    sites=trusted('actor-sites-v1',ass.SITES)
    conditions=checked()
    catalog=graph()['records']
    records={s['id']:(p['unit'],s) for pages in sites['groups'].values() for p in pages for s in p['sites']}
    for sid,rec in d['references'].items():
        k,s=records[sid]
        require(rec['source']==g.checksum(s) and k==rec['unit'])
        if rec['declaration']:
            require(rec['supported'] and rec['declaration'] in declared and rec['local']==1)
            require(any(m['choices']==[rec['declaration']] and m['unit']==k for m in catalog['mentions']))
            stats['mentionCitations']+=1
        if rec['conditions']:
            stats['contextSites']+=1
            if not rec['supported']:stats['unclearSites']+=1
        for cid,mid,role in rec['conditions']:
            ctx=conditions['contexts'][cid]
            require(ctx['unit']==k and mid in ctx['markers'] and conditions['rows'][mid]['context']==cid)
            if role in ('cause','effect'):
                span=conditions['rows'][mid][role]
                require(span['start']<=s['evidence']['start']<s['evidence']['end']<=span['end'])
            stats[role]+=1
    require(stats['encounter']==8 and stats['npc']==5 and stats['participants']==2)
    print('PASS',json.dumps(dict(stats,places=len(d['places']),associations=len(d['associations']),
           deferred=len(d['holds']),physical=0,intro=0,permissions=0),sort_keys=True))
    print('PASS private source assignments',ass.ASSIGNMENTS)
if __name__=='__main__':
    try:verify()
    except Exception as e:
        import traceback
        print('STOP',type(e).__name__,[(x.name,x.lineno) for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
