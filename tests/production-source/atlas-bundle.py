"""Check a sealed join against independent denominators and every role packet."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json,sys,traceback
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root),str(root/'campaign/production-source')]
import atlas_bundle as M
from atlas import g,L,require
counts=Counter()
def deny(func,*args):
    try:func(*args)
    except ValueError:counts['denials']+=1;return
    raise AssertionError
def run():
    book=M.verified()
    require(book==M.build())
    graph=M.graph()
    reader=M.Curator(book['revision'])
    deny(M.Curator,'stale')
    deny(reader.export,'player',0)
    deny(reader.export,'source',True)
    deny(reader.export,'source',9999)
    us,layout,_=L.inputs()
    edition=g.read(g.SOURCE/'package.json')
    # The original inventory deliberately has a narrower review scope.
    required={v['id'] for v in edition['units'] if v['status']=='reviewed'}
    groups={frozenset(b['review']) for b in layout['groups'] if b['review']}
    require(len(groups)==25 and sum(map(len,groups))==237)
    require(set().union(*groups)==set(us) and len(required)==21 and len(edition['units'])==258)
    table=M.trusted('atlas-tables',M.T.TABLES)
    codes={};seen=set();summaries=Counter();issues=set();references={}
    for group,batch in book['groups'].items():
        group=int(group)
        groups.remove(frozenset(batch['units']))
        for k,v in batch['units'].items():
            require((k in required)==v['reviewed'] and us[k]['pin']==v['pin'] and k not in seen)
            seen.add(k)
        items={v['id']:v for v in batch['records']}
        require(len(items)==len(batch['records']))
        for e in batch['issues']:
            require(e['identity'] not in issues and e['owner']==items[e['entry']]['role'])
            issues.add(e['identity'])
        summaries.update(v['kind'] for v in items.values())
        for i,q in items.items():
            require(q['unit'] in batch['units'] and i not in codes)
            codes[i]=q
        for role in M.ROLES:
            raw=reader.export(role,group)
            with TemporaryDirectory() as d:
                p=Path(d)/'view.json'
                p.write_bytes(raw)
                other=reader.import_view(p.read_bytes(),role,group)
            rows=other['records'];counts['views']+=1
            require(not other['permissions'] and len(rows)==sum(role=='source' or q['role']==role for q in items.values()))
            require(len({v['token'] for v in rows})==len(rows))
            for item in rows:
                require(set(item)<=set('token kind owner state citation issue reason peer group'.split()))
                require(role=='source' or item['owner']==role)
                require(item['state'] in ('reference','withheld','comparison'))
                if 'peer' in item:
                    require(role=='source' and item['token'] not in references)
                    references[item['token']]=(group,item['peer'],item['group'])
            candidate=next((v for v in rows if v['state']!='withheld'),None)
            if candidate:
                demo=reader.cite(role,group,candidate)
                require(not demo['permissions'])
                deny(reader.cite,role,group,{**candidate,'citation':'edited'})
                deny(reader.cite,role,group,{**candidate,'owner':'other'})
            blocked=next((v for v in rows if v['state']=='withheld'),None)
            if blocked:deny(reader.cite,role,group,blocked)
            for edit in [dict(authority='allow'),dict(permissions=['play']),dict(revision='stale'),
                         dict(role='other'),dict(group=True),dict(setup='untrusted')]:
                deny(reader.import_view,g.encode({**other,**edit}),role,group)
            if rows:
                rows[0]['state']='execute'
                deny(reader.import_view,g.encode(other),role,group)
    require(not groups and len(seen)==237)
    for token,(n,target,m) in references.items():
        require(references[target]==(m,token,n))
        if n!=m:counts['crossEnds']+=1
    require(len(references)==2*len(graph['links']) and counts['crossEnds']==442)
    for source in graph['links']:
        a,b=book['edges'][source['id']]
        require(codes[a]['unit']==source['source'] and codes[b]['unit']==source['destination'])
        require(codes[a]['source']==codes[b]['source']==g.checksum(source))
    require(summaries['declaration']==len(edition['records'])==204)
    for k,v in Counter('cue-'+m['kind'] for m in M.trusted('atlas-claims',M.CLAIMS)['markers']).items():require(summaries[k]==v)
    require(summaries['cell']==sum(len(d['rows']) for s in table['sections'] for d in s['dice'] if d['state']=='intervals'))
    require(summaries['decision']==164 and summaries['extra']==33 and summaries['timing']==144)
    require(summaries['figure']==536 and summaries['assignment']==29 and summaries['association']==57)
    require(len(book['recipients'])==3)
    require(sum(1 for b in book['groups'].values() for r in b['issues'] if r['reason']=='unresolved-save')==9)
    print('PASS restricted bundle',json.dumps(dict(counts,groups=25,units=len(seen),origins=len(required),
        records=len(codes),issues=len(issues),paired=len(references)//2,productionGrants=0),sort_keys=True))
    print('Five editor roles, common source validation, every cross-reference checked in both directions.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
