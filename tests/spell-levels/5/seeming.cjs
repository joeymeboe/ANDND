'use strict';
const {assert,point,setup,run,cold,view,paid}=require('../../dm-spell-instant.cjs');
const h=require('../../../campaign/spell-levels/5/seeming.cjs');
const timing=require('../../../game/spell-timing.js');
const {advance}=require('../../../campaign/spell-support.cjs');
function aim(f){
  const {s,q,actor,other}=f;
  Object.assign(q,{targets:[other,'guardian'],decision:'opaque'});
  s.units[other].position=point(6);s.units.guardian.position=point(4);
  s.units[actor].investigation=4;
  s.localChoice.looks=q.targets.map((target,i)=>{
    const u=s.units[target];u.limbPlan='biped';u.willing=!i;u.saves.cha=0;
    return {target,ref:i?'outfit-b':'outfit-a',limbPlan:'biped',deltaInches:i?-12:12,resist:true};
  });
  return f;
}
run(h,aim,({s,actor,other},out)=>{
  assert.equal(out.last.rolls.length,1);assert.deepEqual(out.units,s.units);
  assert.equal(h.current(out,other).ref,'outfit-a');assert.equal(h.current(out,'guardian').ref,'outfit-b');
  const instance=out.last.local.instance;
  out.turn=timing.next(out.turn,actor);
  const e={actor,instance,target:'guardian',revision:out.revision,stamp:out.sceneStamp};
  const fail=h.inspect(out,e,view(out),()=>12),pass=h.inspect(out,e,view(out),()=>13);
  assert.deepEqual(h.current(fail,'guardian').aware,[]);
  assert.deepEqual(h.current(pass,'guardian').aware,[actor]);assert.equal(pass.turn.actions,0);
  assert.throws(()=>h.inspect(pass,e,view(pass),()=>20));
  const touch=cold(out);h.contact(touch,{...e,actor:other,mismatch:true,witnessed:true});
  assert.deepEqual(h.current(touch,'guardian').aware,[other]);
  const dismiss=h.dismiss(out,e);assert.equal(dismiss.turn.actions,0);assert(!dismiss.effects.length);
  assert.deepEqual(dismiss.casters,out.casters);
  advance(pass,28800);assert(!h.current(pass,other));
},()=>{
  const f=aim(setup(h)),{s,q,engine,other}=f;
  const pass=paid(f,()=>20);assert(h.current(pass,other)&&!h.current(pass,'guardian'));
  const quote=engine.quote(s,q);
  for(const edit of [b=>b.units[other].position=point(7),b=>b.units.guardian.hidden=true,
    b=>b.localChoice.looks[0].deltaInches=13,b=>b.localChoice.looks[0].limbPlan='winged',
    b=>b.localChoice.looks[0].ref='another',b=>b.units.guardian.willing=true]){
    const bad=cold(s);edit(bad);assert.throws(()=>engine.commit(bad,q,quote,null,()=>20));
  }
});
