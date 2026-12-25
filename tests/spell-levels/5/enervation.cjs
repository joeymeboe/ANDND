'use strict';
const h=require('../../../campaign/spell-levels/5/enervation.cjs');
const {run,assert,cold,point,scene,low,high,next,refuse,event,follow,Links}=require('../../dm-spell-agents.cjs');
run(h,({s,q,a,actor},rank)=>{
  a.target='guardian';q.targets=[a.target];s.units[actor].hp=60;
  if(rank===5)s.units.guardian.resist=['necrotic'];
  if(rank===6)return high;
  if(rank===7)s.units.guardian.temp=12;
},({actor},s,rank)=>{
  const first=s.last.events[0];
  assert.equal(first.save.passes,rank===6);
  assert.equal(first.part.values.length,rank===6?3:rank-1);
  assert.equal(first.delta.damage,rank===7?18:6);
  assert.equal(s.units[actor].hp,rank===7?69:63);
  if(rank===6){assert(!s.effects.length);return s}
  if(rank===5){
    refuse(()=>follow(h.repeat,s,'drain',{target:'guardian'}));
    const out=next(s,actor);out.units.guardian.hidden=true;out.units.guardian.position=point(12);
    const cmd=event(out,'drain',{target:'guardian'});
    const done=h.repeat(out,cmd,scene(out),low);
    assert.equal(done.lastAgent.rolls.length,4);assert.equal(done.units[actor].hp,66);
    assert.equal(done.turn.actions,0);assert.deepEqual(done.casters,out.casters);
    refuse(()=>h.repeat(done,cmd,scene(done),low));
    const covered=cold(done);covered.blocked=true;
    const broken=follow(h.reconcile,covered,'tether',{reason:'geometry'});
    assert(!broken.effects.length);return broken;
  }
  const other=follow(h.reconcile,s,'tether',{reason:'other-action'});
  assert(!other.effects.length);
  const far=cold(s);far.units.guardian.position=point(13);
  const broken=follow(h.reconcile,far,'tether',{reason:'geometry'});
  assert(!broken.effects.length);
  const out=next(s,actor);out.units.guardian.immune=['necrotic'];
  const immune=follow(h.repeat,out,'drain',{target:'guardian'},low);
  assert.equal(immune.lastAgent.events[0].healed,0);assert.equal(immune.lastAgent.rolls.length,6);
  assert(!Links.advance(immune,60).effects.length);
  return immune;
});
