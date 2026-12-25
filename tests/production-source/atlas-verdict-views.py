"""Only the new role joins are exercised. Prior source and writer tests stay sealed."""
from collections import Counter
from pathlib import Path
import json
import re
import subprocess
import sys
import traceback

root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import atlas_verdict_views as R
import atlas_heading_cases as headings
from atlas import PINS,g,require,trusted

def run():
    W=R.W;D=W.D;V=R.V
    doc=R.joins()
    reg=V.outcomes.verified()
    require(g.checksum(doc)==R.INDEX and len(doc['entries'])==25)
    stats=Counter()
    def refuse(fn,*args):
        try:fn(*args)
        except ValueError:stats['editorDenials']+=1;return
        raise AssertionError
    roles=('source','story')
    rev=doc['revision'];editor=R.Reader(rev);base=D.B.Curator(rev);changes=D.Supplement(rev)
    allTickets={};gateReceipts=set();markers=set();unresolved=Counter();contexts=set()
    new={x['previous'] for x in headings.verified()['rows'].values()}
    repaired={k for v in W.verified()['rows'].values() for k in v['prior']}
    earlier=W.P.verified()['held']
    require(not new.intersection(repaired))
    for r in reg['records']:
        require(r['eligibility'] is None and r['priority'] is None and not r['permissions'])
        if r['scope']=='unresolved':stats['unresolvedScopes']+=1
        stats['priorGates']+=len(r['gates'])
        for x in r['held']:
            i=x['id'];k=g.checksum(['cue-condition',r['unit'],i])
            require(k not in new and k not in markers and x['source']==g.checksum(earlier[i]))
            markers.add(k)
            if k in repaired:continue
            unresolved[earlier[i]['reason']]+=1;contexts.add(r['id'])
    require(len(markers)==15 and len(markers.intersection(repaired))==2 and len(contexts)==10)
    require(sum(unresolved.values())==13 and stats['priorGates']==5)
    groups={r['group'] for r in reg['records'] if r['held']}|{r['group'] for r in doc['entries'].values()}
    for n in sorted(groups):
        for role in D.B.ROLES:
            scope=[D.B.BUNDLE,rev,role,n]
            raw=base.export(role,n);supp=changes.export(raw,role,n)
            view=editor.bind(role,n,raw,supp)
            refuse(editor.bind,role,n,raw+b' ',supp)
            refuse(editor.bind,role,n,raw,supp+b' ')
            refuse(editor.bind,role,(n+1)%25,raw,supp)
            expected={q['token'] for q in json.loads(raw)['records'] if q['kind']=='cue-outcome'}
            offers=view.verdicts()
            require(len(offers)==len(expected) and {q['token'] for q in offers}==expected)
            if role not in roles:require(not offers and not view.gates())
            for q in offers:
                require(q['comparison'] not in allTickets and q['permissions']==[])
                require(set(q)=={'token','comparison','permissions','authority'})
                allTickets[q['comparison']]=q
            for gate in view.gates():
                require(gate['comparison'] not in gateReceipts)
                gateReceipts.add(gate['comparison'])
                term,=gate['terms']
                if role=='story':
                    for value,status in ((None,'pending'),(False,'unwritten'),(True,'inspect')):
                        ans=view.compare(gate,{term:value})
                        require(ans['status']==status and ans['scope'] in ('excluded','withheld'))
                        require(bool(ans['comparison'])==(value is True) and not ans['terminal'] and not ans['permissions'])
                        stats['scopeArms']+=1
                refuse(view.compare,gate,{term:1})
                refuse(view.compare,gate,{})
                refuse(view.compare,{**gate,'permissions':['story']},{term:True})
                refuse(view.compare,{**gate,'comparison':'bad'},{term:True})
    require(len(allTickets)==50 and len(gateReceipts)==4 and stats['scopeArms']==6)
    stats.update(scopedTickets=len(allTickets),wrappedGates=2,holds=sum(unresolved.values()),heldContexts=len(contexts))
    pair=Counter((v['lane'],v['decision']) for v in doc['entries'].values() if v['lane']=='regional')
    require(len(pair)==12 and sorted(pair.values())==[1,1]+[2]*10)
    require(sum(v['lane']=='repeat' for v in doc['entries'].values())==1)
    known={q['decision'] for q in trusted('actor-specials-v1',V.outcomes.SPECIAL)['cases']}
    missing=set(V.resolution.verified()['held'])-known
    missing-=set(D.F.verified()['rows'])
    overlap=[v for v in doc['entries'].values() if v['decision'] in missing]
    require(len(missing)==8 and len(overlap)==4 and len({v['decision'] for v in overlap})==3)
    stats.update(unresolvedEffects=len(overlap),unresolvedEffectDecisions=3)
    sources=trusted('outcome-sources',V.outcomes.SOURCE)
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2',V.outcomes.ROSTER),('regional','regions-v2',V.resolution.REGIONS),
        ('rules','rules',PINS['rules'])]}
    actors={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('fields','actor-fields-v1','6351945ec7439bda9a289a5b8c19ffdf950f7a5e7563795961a7e9204fae7ff9'),
        ('profiles','profiles','8958fa24191fb997b162774525c59ea1f432b41c004060a6e503077efd5cd804'),
        ('specials','actor-specials-v1',V.outcomes.SPECIAL)]}
    actors['cast']=files['cast']
    transfer=dict(files=files,actors=actors,branches=g.encode(V.resolution.read()).decode(),
              verdict=g.encode(V.verified()).decode(),index=g.encode(doc).decode(),outcomes=g.encode(reg).decode(),
              source=g.encode(sources).decode(),offers=allTickets)
    child=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
        input=g.encode(transfer),capture_output=True,timeout=40)
    if child.returncode:
        raise SystemExit('STOP '+str(re.findall(r'atlas[_-]verdict[_-]views.cjs:\d+',child.stderr.decode())[:5]))
    require(not child.stderr)
    result=json.loads(child.stdout)
    require(set(result)==set('paired independent repeat hostDenials'.split()))
    require(all(type(v) is int and v>0 for v in result.values()))
    require(result['paired']==result['independent']==2 and result['repeat']==1)
    print('PASS',json.dumps(dict(stats,**result,reasons=unresolved,permissions=0,liveCalls=0),sort_keys=True))

if __name__=='__main__':
    try:run()
    except Exception as error:
        print('STOP',type(error).__name__,[x.lineno for x in traceback.extract_tb(error.__traceback__)])
        raise SystemExit(1) from None
