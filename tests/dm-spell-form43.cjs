'use strict';
// One paid transformation and a verified hit after a cold restore.
const assert=require('node:assert/strict');
const {pilot,scene,library}=require('./spell-engine/pilot.cjs');
const {caster}=require('./dm-spell-mage.cjs');
const {handler}=require('../campaign/dm-spell-local.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const Focus=require('../campaign/spell-focus.cjs');
const P=require('../campaign/spell-levels/4/polymorph.cjs');
const cold=x=>JSON.parse(JSON.stringify(x)),none=()=>assert.fail('unexpected die');
const {state:s,choice}=pilot('hero');
s.casters.hero=caster('hero',P.id);
s.sceneStamp='trial';
s.places={room:{authorized:true,cells:scene(s).cells}};
for(const u of Object.values(s.units))u.place='room';
Object.assign(s.units.ally,{level:1,shapechanger:false,items:['pack']});
const q={...choice,id:P.id,rank:4,targets:['ally'],decision:'intent'};
const sample={type:'beast',maxHp:9,ac:12,cr:1,conSave:1,conditions:[],resist:['fire']};
const local=handler(P.id,state=>({intent:{stamp:state.sceneStamp,revision:state.revision,actor:'hero',
  spell:P.id,rank:4,subjects:['ally'],authority:{reviewed:true,place:'room',templateVerified:true,
    form:'sample',beasts:{sample}}}}));
const engine=create(library,scene,[local]);
const paid=engine.commit(s,q,engine.quote(s,q),null,none);
assert.equal(paid.casters.hero.pools['slot-4'].remaining,s.casters.hero.pools['slot-4'].remaining-1);
assert.equal(paid.units.ally.mayCast,false);
// The separate, reviewed incoming frame includes one temporary point on
// the beast and a new position. Neither modifies its original sheet.
paid.units.ally.temp=1;
paid.units.ally.position={q:1,r:0};
paid.places.room.cells.push(paid.units.ally.position);
paid.revision++;
const e={kind:'injury',reviewed:true,actor:'ally',revision:paid.revision,stamp:paid.sceneStamp,
  formInstance:paid.transforms.ally.instance,reversionApproved:true,place:'room',part:{type:'fire',sum:24}};
const before=cold(paid);
assert.throws(()=>P.injury(paid,{...e,formInstance:99},none),/Invalid transformation/);
assert.throws(()=>P.injury(paid,{...e,reversionApproved:false},none),/Invalid transformation/);
const out=cold(P.injury(cold(paid),e,none));
assert.deepEqual(before,cold(paid));
assert.equal(out.revision,paid.revision+1);
assert.equal(out.lastDamage.delta.damage,12);
assert.equal(out.lastDamage.delta.afterHP,0);
assert.equal(out.lastDamage.reversion.excess,2);
assert.equal(out.lastDamage.hp,13);
assert.deepEqual(out.units.ally,{...s.units.ally,hp:13,position:paid.units.ally.position});
assert.deepEqual(out.casters,cold(paid.casters));
assert.deepEqual(out.turn,cold(paid.turn));
assert(!out.transforms&&!Focus.current(out,'hero'));
assert.throws(()=>P.injury(out,e,none));
console.log(JSON.stringify({edition:library.edition,id:P.id,caster:'hero',recipient:'ally',rank:4,
  cost:1,raw:e.part.sum,mitigated:out.lastDamage.delta.damage,temporary:paid.units.ally.temp,
  formHp:paid.units.ally.hp,originalHp:s.units.ally.hp,reversion:out.lastDamage.reversion,
  focus:Focus.current(out,'hero'),revisionChange:out.revision-paid.revision,staleRefused:true},null,2));
