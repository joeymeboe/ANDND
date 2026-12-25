"""Exact alternate draft owner proposals from approved public baseline."""
from recheck import *
import subprocess
def propose():
    f=base/'4.1/projected-drafts.jsonl'
    backup={x['path']:x for x in json.loads((base/'1.5/recovery.json').read_text())['items']}
    spec={}
    for root in ['draft/rebuild/game/','draft/rebuild02/game/']:
        spec[root+'main.js']=('save renderHUD updatePlan menu help journal dialogue approach beginBattle endBattle commit changeMode act tap stickStart stickMove walkFrame tick hook init','init();')
        spec[root+'navigation.js']=('encounter pin undo plan',None)
    spec['draft/rebuild02/game/travel.js']=('start cancel tap handle','window.Travel = ')
    spec['draft/rebuild02/game/combat.js']=('setup status commands sync phase finish recover resolve enemy handle tick','return {setup,status,commands,sync,handle,tick,markers,moves,distance};')
    count=0
    proposals=[]
    for path,(names,registration) in spec.items():
        m,b=current(path);assert digest(b)==backup[path]['sha256']
        lines=b.decode().splitlines(True);ranges=[]
        def add(a,e,name):
            l,r=len(''.join(lines[:a]).encode()),len(''.join(lines[:e+1]).encode())
            ranges.append(dict(start=l,end=r,unit='byte',line=a+1,endLine=e+1,symbol=name,sha256=digest(b[l:r])))
        for name in names.split():
            i,=[j for j,s in enumerate(lines) if re.match(r'\s*function '+name+r'\(',s)]
            indent=lines[i].split('function')[0]
            end=i if lines[i].rstrip().endswith('}') else next(j for j in range(i+1,len(lines)) if lines[j].rstrip()==indent+'}')
            add(i,end,name)
        if registration:
            i,=[j for j,s in enumerate(lines) if s.strip().startswith(registration)]
            add(i,i,'dispatch or registration')
        z=b;last=len(b)
        ranges.sort(key=lambda q:-q['start'])
        for x in ranges:
            assert x['end']<=last
            z=z[:x['start']]+z[x['end']:];last=x['start']
        subprocess.run(['node','--check'],input=z,check=True)
        count+=len(ranges)
        proposals.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=ranges,group='legacy draft',kind='partial',approval=False,rules=['3','5','6','8','32'],preserve='All historical source sealed. Keep save reader, layout editor, mesh and renderer assets and neutral geometry helpers. No signing identity changes.',risk='Tests assuming Briarwick or 0.2 auto-boot, draft combats and separate route selection must fail closed.',producer=path.rsplit('/',1)[0]+'/build.cjs:19'))
    with f.open('w') as dest:
        for x in proposals:rows(dest,x)
    print(pin(f),count)
if __name__=='__main__':propose()
