"""Independent reciprocal evidence for the 0.31 map handoff. Never operate a save."""
import json,sys,traceback
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import connection_scene as c
from connection_records import seal
from atlas import require

def run():
    d=c.verified()
    require(c.build()==d and not d['permissions'])
    scene,models,limits,index,reader=c.sources()
    assets={m['id']:m['place'] for m in models['models']}
    locations={j:q['staged'] for j,q in index['places'].items() if q['staged']}
    mapping={(row['origin'],row['destination']):k for k,row in d['rows'].items()}
    require(len(mapping)==144)
    totals=Counter()
    def reject(f,*args):
        try:f(*args)
        except ValueError:totals['refused']+=1;return
        raise AssertionError
    audit=c.Audit(d['revision'])
    reject(c.Audit,'0'*64)
    reject(c.read,'scene.json',c.LIMITS)
    reject(c.read,'exceptions.json',c.SCENE)
    buttons=set()
    for name,l in index['links'].items():
        for start,end in [(l['a'],l['b']),(l['b'],l['a'])]:
            key=mapping[seal(index['places'][start]),seal(index['places'][end])]
            row=d['rows'][key]
            require(row['edge']==seal(l) and row['condition']==l['gate'])
            n=(start in locations)+(end in locations)
            if n<2:
                require(not row['observed'])
                require(row['status']==('external-seam' if n else 'inferred'))
            else:
                a,b=locations[start],locations[end]
                control,=[q for q in reader['routes'] if {q['from'],q['to']}=={a,b}]
                frames=[q for q in scene['frames'] if assets[q['asset']]==a and assets[q['goto']]==b]
                require(frames and [seal(q) for q in frames]==row['observed'])
                require(all(q['route']==control['id'] and (control['from']==b)==q['reverse'] for q in frames))
                model,=[q for q in models['models'] if q['place']==a]
                shown=any(t['route']==control['id'] for t in model['targets'])
                require(shown==bool(not control['needs']))
                if not shown:require(row['status']=='discovery-required')
                elif control['id'] in limits['routes']:require(row['status']=='reader-only')
                else:require(row['status']=='staged')
                totals['frames']+=len(frames)
                buttons.update((q['place'],q['portal']) for q in frames)
            totals[row['status']]+=1
            q=audit.inspect(key,'editor');t=audit.inspect(q['opposite'],'editor')
            require(audit.pair(q,t,'editor')==dict(status=row['status'],permissions=[]))
            reject(audit.pair,q,q,'editor')
            reject(audit.inspect,key,'player')
            reject(audit.pair,dict(q,pin=t['pin']),t,'editor')
            reject(audit.pair,q,dict(t,status='admitted'),'editor')
            reject(audit.pair,dict(q,permissions=['go']),t,'editor')
            reject(audit.pair,dict(q,observed=False),t,'editor')
            reject(audit.pair,q,t,'map')
    require(totals['frames']==82 and len(buttons)==32)
    print('PASS',json.dumps(dict(totals,buttons=len(buttons),physicalAuthorizations=0),sort_keys=True))
    print('144 directed claims paired. Reader observations establish no new inter-region, occupancy, payment, sight or tactical authority.')
if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        sys.exit(1)
