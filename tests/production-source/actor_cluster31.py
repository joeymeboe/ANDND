"""Compare frozen authoring definitions and their restored identity views."""
from collections import Counter
from pathlib import Path
from subprocess import PIPE,Popen,run
import argparse,json,os,re,sys,traceback
ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_cluster31 as C
from actor_cluster31 import g,require

def verify():
    packet=C.verified()
    require(packet==C.build() and packet['permissions']==[] and packet['physicalPlacement'] is None)
    docs=C.data()
    original=docs['source'];review=docs['review'];area=docs['staged'];actors=docs['cast']['actors']
    index={g.checksum(v['id']):v for v in original['people']}
    roles={q for room in review['places'] for q in room['roles']}
    declared={v['id']:v for v in actors}
    statuses=Counter()
    require(len(packet['roles'])==len(roles)==2)
    observed=set()
    for person in packet['actors']:
        key=person['id']
        origin=index.pop(person['reader'])
        record=declared[key]
        require(g.checksum(origin['text'])==person['reply'])
        require(record['traits']['name']==g.checksum(origin['name']))
        require(record['links']['represents']==person['aliasExcluded']!=key)
        require(person['id'] not in observed and person['roles']==packet['roles'])
        observed.add(key)
        require(person['knowledge']==g.checksum(sorted(f['id'] for f in original['facts'] if origin['id'] in f['knows'])))
        require(person['states']==['initial','waiting','removed'] and person['trust']=='fixed')
        require(set(q['phase'] for q in packet['policies'] if q['owner']==key)=={'contact','talk'})
    require(not index)
    role=packet['cohort']
    require(set(q['phase'] for q in packet['policies'] if q['owner']==role)=={'persuade','remove'})
    map=original['encounter']['map'];enemy=map['encounter']
    require(packet['tactical']['map']==g.checksum(map) and packet['tactical']['guideEncounter'] is None)
    require({q for r in review['places'] for q in r['encounters']}=={enemy['template']})
    owner=packet['tactical']['id']
    combat=[r for r in packet['policies'] if r['owner']==owner]
    require({r['phase'] for r in combat}=={'entry',*['settle-'+status for status in enemy['effects']]})
    for record,trial in zip(packet['cases'],docs['trials'],strict=True):
        s=trial['snapshot'];b=s['board']
        require(record['board']==g.checksum(b) and record['template']==owner)
        require(record['status']==b['effects'][0]['outcome']==b['outcome'])
        require(b['effects'][0]['id']==enemy['effects'][b['outcome']])
        require(type(b['seed']) is int and trial['seed']==b['startSeed'])
        require(record['operations']==len(b['history']) and len(b['history'])>0)
        statuses[b['outcome']]+=1
    sources={key:0 for key in observed|{owner,role}}
    for p in packet['policies']:
        sources[p['owner']]+=1
        require(p['writer']=='introductory' and all(p[k] for k in ('trigger','target','rule','consequence','limit','expiry','charge')))
    require(sorted(sources.values())==[2,2,2,4])
    require(area['encounter']==original['encounter'] and packet['tactical']['scope']=='reader-only')
    require(not set(sources).intersection(z['id'] for z in docs['cast']['encounters']))
    return dict(people=len(observed),roleBindings=len(roles),templateCount=1,policyOwners=len(sources),
                policies=len(packet['policies']),statuses=statuses,unclassified=0,unboundRequired=0,
                namedOnly=len(docs['exceptions']['routes']),sceneReceipts=len(docs['scene']['frames']),
                widerCombatAssignments=0,productionPermissions=0)

def histories():
    js=str(Path(__file__).with_suffix('.cjs'))
    read,write=os.pipe()
    try:
        with Popen(['node',js,'--produce',str(write)],pass_fds=(write,),stdout=PIPE,stderr=PIPE) as producer:
            os.close(write);write=None
            with os.fdopen(read,'rb') as src:
                read=None
                out=run(['node',js,'--restore'],stdin=src,capture_output=True,timeout=120)
            data,err=producer.communicate(timeout=60)
            if out.returncode or producer.returncode:
                lines=re.findall(rb'[a-z0-9_-]+\.cjs:\d+',err+out.stderr)
                raise SystemExit('Reader check failed. '+' '.join(v.decode() for v in lines[:8]))
            require(not data and not err and not out.stderr)
            result=json.loads(out.stdout)
            require(all(type(n) is int and 0<=n<10000 for n in result.values()))
            require(result['commands']==131 and result['cold']>=30 and result['cases']==5)
            require(result['contacts']==result['repeats']==8 and result['moves']==2 and result['removals']==4)
            require(result['denied']>0 and result['credits']==3 and result['retreats']==result['defeats']==1)
            return result
    finally:
        if read is not None:os.close(read)
        if write is not None:os.close(write)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        def writers():
            return {k:g.digest(ROOT/'game'/(k+'.js')) for k in [*C.ENGINES,'area-play','area-store','characters']}
        tested=writers()
        result=dict(manifest=verify(),writer=histories())
        require(tested==writers())
        packet=C.verified()
        policy=[dict(owner=x['owner'],case=g.checksum(x),status='verified-rehearsal') for x in packet['policies']]
        receipts=dict(catalog=C.REGISTER,engines=tested,authority='comparison-only',
                  permissions=[],policies=policy,tests=g.checksum(result),physicalPlacement=None)
        text=json.dumps(result,indent=2,sort_keys=True)+'\n'
        if args.evidence:
            C.seal(g.WORK,'actor-cluster31-verdicts-'+g.checksum(tested)[:16]+'.json',receipts)
            target=ROOT/'evidence/production/21/actor-cluster31.log'
            if target.exists():require(target.read_text()==text)
            else:target.write_text(text)
        print(text,end='')
    except Exception as err:
        frames=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Actor review failed. '+type(err).__name__+' '+str(frames)) from None
