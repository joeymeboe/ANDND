"""Plan removal-only spans. Never write an inventoried source."""
from recheck import *
import subprocess
def run():
 plans={
 'campaign/expedition-clock.cjs':[
 (1,2,'detached clock claims',''),
 (16,24,'independent readiness, party state and long-rest gate',''),
 (25,74,'writes actor resources, RNG, elapsed time, rewards, travel and cancellations','  return Object.freeze({});\n')],
 'campaign/expedition.cjs':[
 (1,2,'obsolete independent play-head contract',''),
 (22,24,'retired board startup and opening projection',"    throw Error('Grid validation requires a data-only replacement');\n"),
 (60,105,'orphaned save writer, visibility, state owner, routes and tactical entry','  const world=digest(spec);\n'),
 (113,120,'missing clock/gameplay replay cannot validate imports',"    throw Error('Historical save requires a verified reader');\n"),
 (122,122,'remove dead launch exports','  return Object.freeze({world,load});\n')],
 'campaign/player-settlement.cjs':[
 (3,3,'obsolete journal claim',''),(5,5,'detached character data loader',''),
 (9,31,'class and level-specific resource owner',''),
 (40,40,'detached party creation',''),
 (60,76,'local movement, settlement writer and resource projection',"  throw Error('Retired settlement journal');\n")],
 'campaign/player37.cjs':[
 (26,32,'independent default class and scores',''),(52,52,'local play-head cache',''),
 (54,120,'independent build, rolls, class effects, sheet and running checkpoints',''),
 (126,130,'removed turn replay cannot authorize a legacy promotion',"    throw Error('Unverified historical rehearsal');\n"),
 (132,169,'independent view, level and club gating, portable game creation','  return Object.freeze({restore});\n')],
 'game/area-play.js':[(125,137,'independent elapsed, scheduled effects and closure writer','')],
 'game/square.js':[
 (61,67,'detached concentration writer',''),
 (105,114,'Beacon-only Mage Hand eligibility',''),
 (117,195,'detached fatigue, concentration, entrance victory gate, seat and timing writers',''),
 (248,248,'retire missing control exports'," throw Error('Retired square gameplay');\n")],
 'game/area-ui.js':[(133,162,'standalone draft game creation and alternate adventure selector'," function shelf(){throw Error('Retired adventure selector')}\n")],
 'game/square-ui.js':[(659,740,'alternate board mount, session and controls',' return {unmount};\n')],
 'campaign/production-source/introductory.cjs':[
 (93,93,'retired party projection',''),(97,98,'fixed wizard and fighter roster',''),
 (102,345,'independent command loop, doors, battle, quest, transfers, clock, controls and outcomes',''),
 (351,355,'missing alternate replay cannot validate a historical checkpoint',"      throw Error('Unverified historical rehearsal');\n"),
 (357,367,'retire independent play surface','    return Object.freeze({restore});\n')],
 'campaign/production-source/intro-next.cjs':[(106,129,'retired filtered command writer, crossing and update','  return Object.freeze({begin,validate,prepare,basis});\n')],
 'campaign/production-source/intro-next-named.cjs':[(86,112,'named command writer and independent limited allowlist','  return Object.freeze({basis,begin,restore});\n')],
 'campaign/room-decision31.cjs':[(46,54,'retire independent movement commit; preserve proposed seat checks',' return {preview};\n')]
 }
 plans['game/area-play.js']=[(1,1,'retire source authority claim',''),(96,114,'retired grid, HP override and independent links',''),*plans['game/area-play.js'],(199,227,'standalone campaign view, inventory and command list',''),(280,281,'remove retired executable and invalid unbound exports'," throw Error('Retired Area gameplay');\n")]
 plans['game/atlas.js']=[(1,2,'retired route authority claim',''),(7,102,'independent selection, path timing, cancellation and walk acknowledgement',' return {unmount};\n')]
 plans['game/dm-tactics.js']=[(1,4,'retire alternate command guidance',''),(20,43,'detached command pricing',''),(102,102,'reject empty or unrecorded command acceptance without replay','   const commands=rows[expected.choice].commands;\n   requireTurn(Array.isArray(recorded)&&commands.length>0);\n')]
 plans['campaign/dm-encounter40.cjs']=[(2,3,'retire tactical fork claim',''),(16,42,'independent admission, wizard-specific reduced combat and detached board presentation',"  throw Error('Retired encounter projection');\n")]
 plans['campaign/dm-session40.cjs']=[(2,3,'retire writer guidance',''),(35,35,'historical edition only',''),(37,38,'class and pack fields retained for original envelope digest only',''),(45,45,'retire detached board wiring',''),(91,118,'reduced actor, journal and controls with stale alternate start and choose exports','  return Object.freeze({revision,head:guarded(head),restore:guarded(restore)});\n')]
 result=[]
 for path,spans in plans.items():
    m,b=current(path);z=b;lines=b.splitlines(True);r=[]
    for i,j,label,replacement in reversed(spans):
        a=len(b''.join(lines[:i-1]));c=len(b''.join(lines[:j]))
        assert 1<=i<=j<=len(lines)
        z=z[:a]+replacement.encode()+z[c:]
        r.append(dict(start=a,end=c,line=i,endLine=j,unit='byte',sha256=digest(b[a:c]),operation='replace',replacement=replacement,symbol=label))
    subprocess.run(['node','--check'],input=z,check=True)
    result.append(dict(path=path,id=m['id'],dev=m['dev'],ino=m['ino'],mode=m['mode']&0o777,before=digest(b),after=digest(z),ranges=r,kind='mixed',group='guidance',rules=['3','8','13'],preserve='Keep reviewed data, geometry, legacy envelope fields, receipt checks, non-authoritative observations, all saves and sealed originals. Never accept a historical envelope as proof of a valid replay.',risk='No canonical game imports these gameplay writers. Disabled legacy callers and validators require explicit 5.4 replacements. Never restores retired projectors or accepts unverifiable imports.',approval=False))
 out=base/'4.1/projected-remnants54-v2.jsonl'
 with out.open('w') as f:
    for item in result:rows(f,item)
 print(len(plans),sum(len(x['ranges']) for x in result),pin(out))
if __name__=='__main__':run()
