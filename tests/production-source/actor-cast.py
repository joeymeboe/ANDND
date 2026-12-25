"""Cross-check cast against independent explicit event program and reader records."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
from subprocess import PIPE,Popen,run
import argparse,json,os,sys,traceback

ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_bindings as B
from actor_bindings import g,require
from roster_v2 import private
CAST='c4e7cb427f9c5db8f6d27919f7bcf5057672f85a9373a77f1dac75e9f4838487'
PROGRAM='da32bcdc43c4e85b7aa7c9a9184b7135a66c02ecec271cdf55e13cfe74b5648c'
def load(name,pin):
    path=g.WORK/name
    private(path.parent,True);private(path)
    raw=path.read_bytes()
    require(sha256(raw).hexdigest()==pin and g.encode(json.loads(raw))==raw)
    return json.loads(raw)

def independent():
    cast=load(B.RECORD,CAST)
    events=load('outcome-program.json',PROGRAM)
    require(not cast['permissions'] and not events['permissions'] and cast['revision']==events['revision'])
    require(cast==B.build())
    rows=events['records']
    people={p['id']:p for p in cast['actors']}
    places={p['id']:p for p in cast['places']}
    groups={p['id']:p for p in cast['encounters']}
    require(set(people)=={k for k,x in rows.items() if x['kind']=='npc'})
    require(set(groups)=={k for k,x in rows.items() if x['kind']=='encounter'})
    stats=Counter()
    for key,q in {**people,**groups,**places}.items():
        p=rows[key];terms=p['terms']
        require(q['source']==p['source'] and g.checksum(q['proof'])==p['citations'])
        if key in places:continue
        require(q['at']==terms.get('at'))
        if q['at']:
            where=places[q['at']]
            ids={c['unit'] for c in where['proof']}
            require(sorted(ids&{z['unit'] for z in q['proof']})==q['shared'] and q['shared'])
            if q['placement']:
                entry,=p['assignments']
                require(q['placement']==entry['id'] and entry['place']==q['at'] and where['map'])
                stats['mappedRecords']+=1
            else:
                require(not where['map'] and not p['assignments'])
                stats['recordOnlyLocations']+=1
        if key in groups:
            require(all(terms[k]==q[k] for k in ('count','participants','trigger','resolution','subject')))
            require(q['combat'] is None)
            if not q['participants']:stats['unnamedGroups']+=1
            for k in q['participants']:require(people[k]['at']==q['at'])
            continue
        stats['actors']+=1
        stats['explicitLocations']+=bool(q['at'])
        stats['unplaced']+=not q['at']
        require(set(q['traits'])==set(terms)-{'at'})
        for k,v in q['links'].items():
            require(terms[k]==v and all(i in p['refs'] for i in (v if isinstance(v,list) else [v])))
            stats['relationshipFields']+=1
        for k,v in q['traits'].items():
            if k in q['links']:continue
            value=terms[k]
            if type(value) is not list:require((value if type(value) is str else g.checksum(value))==v)
        for other in q['references']:
            require(sum(any(t['site']==other['site'] for t in x['references']) for x in people.values())==1)
    for r in cast['speakers']:
        local,alias=people[r['actor']],people[r['other']]
        require(local['id']!=alias['id'] and r['unit'] in local['shared'] and r['unit'] not in alias['shared'])
        require(local['traits']['name']==alias['traits']['alias'] and local['links']['represents']==alias['id'])
        require(local['links']['creator']!=alias['id'] and local['at']!=alias['at'])
        stats['distinctAliases']+=1
    for k,other in [('begin','presence'),('attempt','attempt'),('release','matches')]:
        local=cast['chain'][k]
        require(local['source']==rows[local['id']]['source'])
        for name,v in events[other].items():
            if name not in local:continue
            if name=='dismiss':
                require(v=={k:local[name][k] for k in ('action','dc')})
            else:require(local[name]==v)
    watch=cast['watch']
    require(watch['actor']==events['alert']['subject'] and watch['triggers']==events['alert']['triggers'])
    require(watch['guard']==events['alert']['guard'] and watch['result']==events['alert']['investigate'])
    wake=cast['wake']
    terms=rows[wake['actor']]['terms']
    require(all(wake[k]==terms[k] for k in ('recognition','limit','at','initial')))
    original,=[v for v in B.inputs()[0] if v['kind']=='npc' and 'awakens' in v['data']]
    for raw,prop,canonical in zip(original['data']['awakens'],wake['alternatives'],terms['awakens'],strict=True):
        require(g.checksum(raw)==prop)
        if prop==canonical:continue
        require(raw in original['refs'] and B.key('event',raw)==canonical and canonical in events['quest']['choices'])
        require(rows[canonical]['terms']['subject']==wake['actor'])
        stats['activationLinks']+=1
    refs=B.sources()['roster']['references']
    stats['referenceClasses']=dict(Counter(x['method'] for x in refs))
    return dict(stats)

def journals():
    js=str(Path(__file__).with_suffix('.cjs'))
    read,write=os.pipe()
    try:
        with Popen(['node',js,'--produce',str(write)],pass_fds=(write,),stdout=PIPE,stderr=PIPE) as producer:
            os.close(write);write=None
            with os.fdopen(read,'rb') as src:
                read=None
                consume=run(['node',js,'--verify'],stdin=src,capture_output=True,timeout=60)
            out,err=producer.communicate(timeout=30)
            require(not producer.returncode and not out and not err and not consume.returncode and not consume.stderr)
            stats=json.loads(consume.stdout)
            require(all(type(n) is int and 0<=n<=100000 for n in stats.values()))
            require(stats['continued']==stats['interruptions']==32 and stats['eventReceipts']==14 and
                    stats['liveChanges']==0 and stats['seats']==16 and stats['encounters']==8)
            return stats
    finally:
        if read is not None:os.close(read)
        if write is not None:os.close(write)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        report=dict(independent=independent(),journal=journals())
        text=json.dumps(report,indent=2,sort_keys=True)+'\n'
        if args.evidence:
            target=ROOT/'evidence'/'production'/'21'/'actor-cast.log'
            if target.exists():require(target.read_text()==text)
            else:target.write_text(text)
        print(text,end='')
    except Exception as err:
        location=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Actor program failed: '+type(err).__name__+' '+str(location)) from None
