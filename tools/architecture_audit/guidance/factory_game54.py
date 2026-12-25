"""Dry-run only. No newly accessible functions on modules previously failing at import."""
from recheck import *
import subprocess
plans={
'area-store':[(406,406,'No newly exposed vault or dead board API'," throw Error('Retired area board. Original vault and backups require a compatible reader.');")],
'area-ui':[(313,313,'Use lexical historical callback only',"     if(!ok)areaDocument(id,'error','');"),(317,317,'Avoid live document receiver',"   input.oncancel=()=>areaDocument(id,'cancel','');"),(322,323,'Avoid live document receiver',"       areaDocument(id,'ok',text);\n     }catch{areaDocument(id,'error','')}"),(327,327,'Do not register dormant receiver over current build-imports.js'," const areaDocument=(id,status,text)=>{"),(379,384,'Retired selector and registration references missing boot and select'," throw Error('Retired area selector');")],
'dm-tactics-ui':[(1,3,'Retire dead tactical UI factory','(()=>{'),(4,82,'Missing compose, open and resume. No command or transaction exposed.'," return Object.freeze({});"),(83,83,'End retired panel','})();')],
'dm-tactics':[(49,49,'Missing tactical options'),(67,102,'Retire unavailable command generation and execution'),(105,109,'No replay without prior tactical owner',"   throw Error('Tactical evidence requires the original replay reader.');"),(111,111,'Preserve owner and rejecting evidence check',' return {owner,verify};')],
'dm-world':[(292,295,'Preserve input hash, format and history checks without replay',"      list(v.history,0,4096);\n      throw Error('World history requires the original replay reader.');")],
'encounter':[(169,176,'Keep encounter shape and origins, refuse unsupported playback',"    throw Error('Encounter history requires the original replay reader.');"),(178,178,'No new exports after removing missing encounter commands',"  throw Error('Retired encounter controller');")],
'trials-ui':[(1,54,'Remove unavailable old practice launch and command UI',"(()=>{throw Error('Retired practice panel');")],
'trials':[(67,67,'Retire dead launch, step, save and proposal exports, keep envelope and dual slot checks',"  throw Error('Retired practice controller');")],
'world':[(73,73,'Keep independent duplicate checks without a replay engine','    const requests=new Set(), fights=new Set();'),(81,81,'No execution of commands'),(83,84,'Refuse original replay with no engine',"    throw Error('World history requires the original replay reader.');"),(99,99,'No newly exported gameplay API',"  throw Error('Retired world controller');")]
}
out=base/'4.1/projected-factory-game54-v2.jsonl'
result=[]
for name,spans in plans.items():
 path='game/'+name+'.js';m,b=current(path);s=b.splitlines(True);z=b;r=[]
 for i,j,label,*replacement in reversed(spans):
    a=len(b''.join(s[:i-1]));c=len(b''.join(s[:j]))
    assert 1<=i<=j<=len(s)
    repl=replacement[0]+'\n' if replacement else ''
    z=z[:a]+repl.encode()+z[c:]
    r.append(dict(start=a,end=c,line=i,endLine=j,unit='byte',sha256=digest(b[a:c]),operation='replace',replacement=repl,symbol=label))
 subprocess.run(['node','--check'],input=z,check=True)
 result.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=r,kind='mixed',group='guidance',rules=['3','8','14','15','17'],preserve='Keep data-only upgrade, pending path and envelope checks, transaction facts, save keys, shared art and tactics. Preserve all sealed originals.',risk='Historical validators cannot grant play. Missing historical replay functions remain unavailable, never approve or rewrite incomplete envelopes. No canonical player changes.',approval=False))
with out.open('w') as f:
 for x in result:rows(f,x)
print(len(result),sum(len(x['ranges']) for x in result),pin(out))
