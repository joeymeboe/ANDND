'use strict';
const assert=require('node:assert/strict');
const {host,each,cold,Timing,damage,confirm}=require('../3/feign-death.cjs');
const rule=host('spell-levels/6/fizbans-platinum-shield');
const {field}=host('spell-world/targets');
function scene(s,actor,clear=true){
  const entities=Object.entries(s.units).map(([id,u])=>({id,kind:'creature',team:'ally',position:u.position}));
  const cells=entities.map(e=>e.position);
  const rays=cells.flatMap(from=>cells.map(to=>({from,to,clear,visible:false,cover:clear?0:null})));
  return field({id:'transfer',revision:s.revision,feet:5,cells,entities,rays,
    observers:{[actor]:{ids:Object.keys(s.units),cells}}});
}
each(rule,(s,{engine,state,q,other},actor)=>{
  const scale=s.casters[actor].components.items.at(-1);
  assert.equal(scale.quantity,1);
  const cheap=cold(state);cheap.casters[actor].components.items.at(-1).copper--;
  assert.throws(()=>engine.quote(cheap,q));
  const self=confirm({state,engine,q:{...q,targets:[actor]},other});
  assert(rule.active(self,actor));
  assert.deepEqual(rule.light(s,other),{origin:s.units[other].position,dim:5});
  assert.deepEqual([0,2,5].map(n=>rule.cover(s,other,n)),[2,2,5]);
  assert.deepEqual(rule.resist(s,other),['acid','cold','fire','lightning','poison']);
  const unit=s.units[other];unit.saves={dex:0,wis:0};
  const save=(key,half,value)=>rule.save(s,other,{key,half,dc:14,cover:0},()=>value);
  assert(save('dex',true,12).negated);
  const failed=save('dex',true,11);
  assert(!failed.negated&&failed.savedHalf);
  assert.equal(damage({...unit,resist:rule.resist(s,other)},[{type:'fire',sum:11}],failed).damage,2);
  assert(!save('dex',false,11).savedHalf);
  assert(!save('wis',true,14).negated);
  const cmd={actor,revision:s.revision,instance:2,turn:s.turnNo,target:'guardian'};
  assert.throws(()=>rule.move(s,cmd,scene(s,actor)));
  s.turn=Timing.next(s.turn,actor);cmd.turn=++s.turnNo;
  // 60 feet from the current field, 120 from the original caster.
  s.units[actor].position={q:0,r:0,z:0};unit.position={q:12,r:0,z:0};
  s.units.guardian.position={q:25,r:0,z:0};
  assert.throws(()=>rule.move(s,cmd,scene(s,actor)));
  s.units.guardian.position.q=24;
  assert.throws(()=>rule.move(s,cmd,scene(s,actor,false)));
  const moved=rule.move(s,cmd,scene(s,actor));
  assert.throws(()=>rule.move(moved,cmd,scene(moved,actor)));
  assert.equal(moved.turn.bonus,false);
  assert.equal(moved.turn.bonusCast,false);
  assert.deepEqual(moved.casters,s.casters);
  assert.equal(rule.light(moved,other),null);
  assert.equal(rule.cover(moved,'guardian',0),2);
  assert.equal(rule.active(moved,'guardian').until,s.effects[0].until);
  moved.effects[0].suppressed=true;
  assert.equal(rule.cover(moved,'guardian',0),0);
});
