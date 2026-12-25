'use strict';
const {assert,setup,run,paid,cold}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/4/raulothims-psychic-lance.cjs');
const C=require('../../../campaign/spell-engine/conditions.cjs');
function aim(){
  const f=setup(h);f.q.targets=[];f.q.decision='opaque';
  f.s.units.guardian.hidden=true;
  Object.assign(f.s.localChoice,{kind:'name',recognized:true,unique:true,key:'guardian',distant:false,feet:50});
  return f;
}
run(h,f=>{f.q.decision='visible'},({other,actor,q},out)=>{
  assert.equal(out.units[other].hp,120-3*(q.rank+3));
  const traits=C.traits(out,other);
  assert(!traits.canAct&&traits.canMove);
  assert(!C.traits(h.start(out),other).canAct);
  out.turnSerial++;out.turn.active=other;assert(!C.traits(h.start(out),other).canAct);
  out.turn.active=actor;assert(C.traits(h.start(out),other).canAct);
},()=>{
  const f=aim(),out=paid(f);
  assert.equal(out.units.guardian.hp,99);
  assert(!JSON.stringify(f.engine.quote(f.s,f.q)).includes('guardian'));
  const q=f.engine.quote(f.s,f.q);
  f.s.localChoice.unique=false;
  assert.throws(()=>f.engine.commit(f.s,f.q,q,null,()=>1));
  const gone=aim();delete gone.s.localChoice.key;
  Object.assign(gone.s.localChoice,{feet:125,distant:true});
  assert.equal(paid(gone,()=>assert.fail()).last.events.length,0);
  const blocked=aim();blocked.s.blocked=true;
  assert.throws(()=>blocked.engine.quote(blocked.s,blocked.q));
  const visible=setup(h);visible.q.decision='visible';
  visible.s.units[visible.other].hidden=true;
  assert.throws(()=>visible.engine.quote(visible.s,visible.q));
  visible.s.units[visible.other].hidden=false;
  const save=paid(visible,n=>n===20?20:3);
  assert.equal(save.units[visible.other].hp,110);assert(C.traits(save,visible.other).canAct);
  const state=cold(visible.s);state.units[visible.other].immune=['psychic'];
  state.effects=[{spell:'detect-magic',caster:visible.other,instance:1,rank:1,start:0,until:60,
    target:visible.other,concentration:true}];
  const lost=paid({...visible,s:state});
  assert.equal(lost.units[visible.other].hp,120);
  assert(!lost.effects.some(e=>e.concentration));
  state.units[visible.other].conditionImmunities=['incapacitated'];
  const protectedCast=paid({...visible,s:state});
  assert(C.traits(protectedCast,visible.other).canAct);
  assert(protectedCast.effects.some(e=>e.concentration));
});
