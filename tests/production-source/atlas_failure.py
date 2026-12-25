"""Verify one positive condition whose premise is a failed regional save."""
import json
from pathlib import Path
import re
import sys
import traceback
import subprocess
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'campaign/production-source'),str(root)]
import atlas_failure as F
from atlas import g,pin,trusted,require,PINS


def run():
    doc=F.verified()
    require(doc==F.build() and doc['permissions']==[] and doc['authority']=='comparison-only')
    base=F.B.verified();old=F.R.read()
    earlier=F.R.verified();special=trusted('actor-specials-v1',F.B.SPECIAL)
    units,layout,_=F.L.inputs()
    lex=F.P.lexicon(units,layout)
    actions=trusted('atlas',F.R.ATLAS)['rules']
    claims=trusted('atlas-claims',F.P.CLAIMS)['markers']
    missing=set(earlier['held'])-{v['decision'] for v in special['cases']}
    require(missing==set(doc['held'])|set(doc['rows']) and len(doc['held'])==8)
    # Independently start with check positions, not the compiled clause map.
    found=[]
    for action in actions:
        i=action['id']
        if i not in missing:continue
        k=action['unit'];body=units[k]['text']
        for marker in claims:
            if marker['unit']!=k or marker['kind']!='condition' or marker.get('related')!=[i]:continue
            first,last=marker['span'];x=action['offset'];y=action['end']
            lead=body[first:x].split()
            if len(lead)!=5 or lead[:2]!=['If','the'] or lead[-2:]!=['fails','a']:continue
            if body[y:y+2]!=', ' or body[last-1]!='.':continue
            found.append(i)
            row=doc['rows'][i];gnum=row['group'];m=marker['id']
            require(row['marker']==m and row['unit']==k and row['record']==old['rows'][i]['record'])
            require(old['rows'][i]['saving'] and not old['rows'][i]['formula'])
            require(len(old['rows'][i]['branches'])==2 and
                    all(x['type']=='flag' for x in old['rows'][i]['branches']))
            require(marker['sentence']==pin(body[first:last]))
            for name,a,b in [('proof',first,last-1),('term',first+3,y),('consequence',y+2,last-1)]:
                evidence=row[name];verify=evidence['proof']
                lo,hi=verify['indices'];spans=lex[k]['spans'][lo:hi]
                require(evidence['pin']==pin(body[a:b]) and verify['span']==[a,b])
                require(verify['identity']==g.checksum(spans) and all(v[5]=='optical' for v in spans))
                require(verify['allOptical'] and verify['matches']==len(spans)>0)
            # Positive refers to the failure proposition. The opposite branch
            # has no extra claimed consequence. The prior flags stay intact.
            engine=F.P.Interpreter('editor',doc['revision'],gnum)
            ticket=engine.offer(row['context'])
            term,=ticket['terms']
            require(term==row['term']['pin'])
            for passed,status in [(False,'inspect'),(True,'unwritten'),(None,'pending')]:
                value=None if passed is None else not passed
                out=engine.decide(ticket,{term:value})
                require(out['status']==status and out['permissions']==[])
                require(out['comparison']==(row['consequence']['pin'] if passed is False else None))
            group=base['groups'][str(gnum)]
            for name,role,kind,ident in [('entry','rule','decision',i),('story','story','cue-condition',m)]:
                ref,=[e for e in group['records'] if e['id']==g.checksum([kind,k,ident])]
                require(ref['id']==row[name] and ref['role']==role and ref['state']=='comparison')
    require(found==list(doc['rows']))
    files={k:g.encode(trusted(name,p)).decode() for k,name,p in [
        ('cast','roster-v2','c763de72a8cbd84ba88fb50f2889a1467cd784df364b852e35cd6dda3b027357'),
        ('regional','regions-v2',F.R.REGIONS),('rules','rules',PINS['rules'])]}
    data=dict(files=files,branches=g.encode(old).decode(),raw=g.encode(doc).decode())
    result=subprocess.run(['node',str(Path(__file__).with_suffix('.cjs'))],cwd=root,
        input=g.encode(data),capture_output=True,timeout=40)
    if result.returncode:
        raise SystemExit('STOP '+str(re.findall(r'atlas_failure.cjs:\d+',result.stderr.decode())[:6]))
    require(not result.stderr)
    stats=json.loads(result.stdout)
    require(set(stats)==set('rejections restores confirmed failed unspecified refusedCases leaks'.split()))
    require(all(type(v) is int for v in stats.values()) and stats['leaks']==0)
    require(stats['confirmed']==stats['restores']==2 and stats['failed']==stats['unspecified']==1)
    require(stats['refusedCases']==2*len(doc['held']))
    print('PASS',json.dumps(dict(stats,remaining=len(doc['held']),permissions=0,liveCalls=0),sort_keys=True))
    print('One additional failure reference. No new predicate, extra success consequence, health, flag or audience change.')


if __name__=='__main__':
    try:run()
    except Exception as e:
        print('STOP',type(e).__name__,[x.lineno for x in traceback.extract_tb(e.__traceback__)])
        raise SystemExit(1) from None
