"""Independently verify subject attribution. Publish counters only."""
from pathlib import Path
from itertools import product
import argparse,json,sys,traceback
ROOT=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(ROOT),str(ROOT/'campaign'/'production-source')]
import actor_cues as C
from actor_cues import require,g
PIN='76037cddda2de90b53dfd92e1514951e61c00320b7309731374050baa81ac47c'
def run():
    editor=C.Cues('editor')
    data=editor.data
    require(g.checksum(data)==PIN and data['permissions']==[])
    refs=C.trusted('actor-sites-v1',C.SITES)
    names=C.trusted('roster-v2',C.ROSTER)
    us,_,_=C.L.inputs()
    cases={z['id']:(page['unit'],z) for pages in refs['groups'].values() for page in pages for z in page['sites'] if z['lexical']}
    require(len(cases)==len(data['choices'])+sum(data['held'].values()))
    s=dict(screened=len(cases),direct=0,conditional=0,withheld=sum(data['held'].values()),pending=0,
          matched=0,rejected=0,negative=0,placements=0,permissions=0)
    def reject(f):
        try:f()
        except ValueError:s['rejected']+=1
        else:raise RuntimeError()
    reject(lambda:C.Cues('player'))
    cold=C.Cues('editor')
    for site,(k,z) in cases.items():
        if site not in data['choices']:
            reject(lambda:editor.offer(site));continue
        q=data['choices'][site]
        p,=[v for v in names['profiles'] if v['id']==z['lexical']]
        require(p['category']=='individual' and p['unit']!=k and q['unit']==k)
        raw=us[k]['text']
        a,b=q['span']
        require(raw[a:z['evidence']['start']].lower() in ('','the ','a ','an ') and C.pin(raw[a:b])==q['effect'])
        require(z['visual']['status']=='supported' and q['source']==g.checksum(z))
        ticket=editor.offer(site)
        reject(lambda:editor.compare({**ticket,'seal':'0'*64},{}))
        reject(lambda:editor.compare(ticket,{'other':True}))
        reject(lambda:editor.compare({**ticket,'source':p['id']},{}))
        if ticket['origin']:
            s['conditional']+=1
            terms=ticket['origin']['terms']
            require(len(terms)==1)
            variants=[dict(zip(terms,v)) for v in product([None,False,True],repeat=len(terms))]
        else:s['direct']+=1;variants=[{}]
        for inputs in variants:
            result=editor.compare(ticket,inputs)
            require(not result['permissions'] and result==cold.compare(ticket,inputs))
            if any(x is None for x in inputs.values()):
                require(result['status']=='pending' and not result['subject'] and not result['claim'])
                s['pending']+=1
            elif all(inputs.values()):
                require(result['status']=='inspect' and result['subject']==p['id'] and result['claim']==q['effect'])
                s['matched']+=1
            else:
                require(not result['subject'] and not result['claim']);s['negative']+=1
    return s
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--evidence',action='store_true')
    args=parser.parse_args()
    try:
        text=json.dumps(run(),sort_keys=True,indent=2)+'\n'
        if args.evidence:
            path=ROOT/'evidence'/'production'/'21'/'actor-cues.log'
            if path.exists():require(path.read_text()==text)
            else:path.write_text(text)
        print(text,end='')
    except Exception as err:
        location=[(f.name,f.lineno) for f in traceback.extract_tb(err.__traceback__)]
        raise SystemExit('Actor cue failed: '+type(err).__name__+' '+str(location)) from None
