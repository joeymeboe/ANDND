"""Removal-only plan for Bell/Explore dead controls, retaining data-only validation."""
from recheck import *
import subprocess
plans={
'bell-quest':[(1,2,'obsolete writer claim'),(29,34,'retired new game, choices and step API; retain factual constraints','  return Object.freeze({});')],
'bell-ui':[(1,1,'obsolete adventure authority'),(31,34,'separate live state and seed'),(36,49,'alternate resume panel'),(60,90,'combat resource projection, HP display and retreat eligibility'),(120,121,'retired play, route and start hooks',' return {validateBypass};')],
'explore':[(36,42,'unused long-rest gate and event receipt writer'),(102,119,'detached inventory, patrol, visibility and board presentation'),(182,194,'unused hero-only tool plan; retain historical tool roll validation'),(218,219,'saved pending walk is already restricted to exploration','   if(s.scene!=="explore"||s.camp.healing||s.walk)return no;'),(221,223,'remove arrival and stop eligibility, pending has walk null'),(225,227,'retire tool command'),(229,229,'retire street entry command; not a saved socket'),(236,260,'remove detached inventory, patrol, trail and story gate commands; keep all pending path targets'),(345,345,'retire play and choice API; path and eligibility only used by validate',' return {upgrade,validate,copper,transactions};')],
'explore-ui':[(1,2,'obsolete renderer ownership'),(9,12,'obsolete quest selector'),(18,27,'alternate timer and Bell scene hooks'),(29,46,'trail, patrol and bakery controls'),(70,103,'separate scene, marker, walk and control surface',' return Object.freeze({});')],
'party':[(14,17,'detached dice seed advancement'),(36,36,'obsolete old-controller instruction'),(54,63,'fixed wizard or fighter companion, invitation, claim and rest gates'),(65,66,'obsolete live rest claim'),(130,134,'retire play API; keep migration, healing validation and signed formatting',' return {attach,upgrade,validate,signed};')],
'character-ui':[(1,1,'retired draft authority'),(4,7,'separate Bell state and draft'),(14,153,'alternate character sheet, ability choice, pack, preparation and save controls; keep vector crests',' return Object.freeze({});')],
'main':[(77,102,'independent quest, exploration and duel HUD'),(109,121,'Bell new quest, adventure switch, retreat and Mara dialogue command'),(130,170,'alternate door selector, combat and party marker dispatch; preserve facade coordinates')],
'tactics-ui':[(15,174,'retired Bell/Square board, aim and tactical choice controller; retain reusable focus trap')],
'wolf-rules':[(1,2,'obsolete live rules claim'),(7,26,'independent command dice, hit and damage calculations'),(33,38,'detached duel log mutation'),(88,89,'remove combat command API; keep geometry, historical slot, target and capacity checks',' return {target,aimed,inBlast,shieldSlot,speedFor,distance,key,heroMax,wolfMax,ac,capacity,fighter,featureReason,prepared};')],
'wolf-duel':[(1,2,'obsolete controller claim'),(4,6,'retire animation controller binding',' const R=WolfRules;'),(120,264,'alternate spell book, class action, aim, expenditure and save UI'),(276,288,'cancel mutation, command exports and saveBattle hook; keep envelope checks',' return {snapshot,validate};')],
'navigation':[(137,150,'detached route pin, undo and budget writes; preserve map generation and saved geometry')],
'combat':[(3,7,'wizard or fighter-only sheet control'),(57,57,'retire status export, retain passive visual effects',' return {tick,markers,phase,pop};')],
'interiors':[(290,489,'own walk clock, camera, action selector and grid mounting. Preserve mesh, picking geometry and teardown','  return {unmount};')],
'joystick':[(35,36,'remove Bell startup condition, keep inactive free street stick input and preference'),(50,50,'remove obsolete Bell movement save selector'),(52,52,'remove obsolete save call on release')]
}
out=base/'4.1/projected-bell54.jsonl'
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
 result.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=r,kind='mixed',group='guidance',rules=['3','8','13'],preserve='Keep data-only upgrade, pending path and envelope checks, transaction facts, save keys, shared art and tactics. Preserve all sealed originals.',risk='Historical validators cannot grant play. Missing historical replay functions remain unavailable, never approve or rewrite incomplete envelopes. No canonical player changes.',approval=False))
with out.open('w') as f:
 for x in result:rows(f,x)
print(len(result),sum(len(x['ranges']) for x in result),pin(out))
