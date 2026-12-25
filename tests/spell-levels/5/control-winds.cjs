'use strict';
const h=require('../../../campaign/spell-levels/5/control-winds.cjs');
const {paid,invalid,commit,scene,low,high,no,event,turn,assert,point,cold,Focus}=require('../../dm-spell-nature.cjs');
const gusts={mode:'gusts',strength:'strong',direction:{q:1,r:0}};
function make(f,mode='gusts'){
  f.a.selection=mode==='gusts'?cold(gusts):{mode};
  Object.assign(f.site,{volumeVisible:true,air:true});
  return f;
}
const apply=(s,mode)=>h.change(s,event(s,'change',{selection:{mode}}),scene(s));
const project=s=>h.project(s,scene(s),2);
function verify(f,s){
  const p=project(s);
  assert.equal(p.until,3600);
  assert.equal(p.extraCost('guardian',point(9)),5);assert.equal(p.extraCost('guardian',point(11)),0);
  assert(p.rangedWeapon([15,16,17,18].map(point)));
  assert.throws(()=>apply(s,'downdraft'));
  const up=apply(turn(s),'updraft');
  assert.equal(up.turn.actions,0);assert.deepEqual(up.casters,s.casters);
  assert.equal(project(up).fallDamage(point(10),15),7);assert.equal(project(up).fallDamage(point(18),15),15);
  assert.equal(project(up).verticalBonus('guardian'),10);
  const down=apply(turn(up),'downdraft');
  const flyer=turn(down,'guardian');flyer.units.guardian.flying=true;
  const e=event(flyer,'start');
  const result=h.flight(flyer,e,scene(flyer),low);
  assert.deepEqual(result,h.flight(cold(flyer),e,scene(flyer),low));
  assert(result.lastNature.events[0].reviewFall);
  assert.equal(result.units.guardian.conditions.at(-1).kind,'prone');
  assert.throws(()=>h.flight(result,event(result,'start'),scene(result),no));
  assert(!h.flight(flyer,e,scene(flyer),high).lastNature.events[0].prone);
}
paid(h,make,verify,one=>{
  invalid(one(),(s,a)=>a.selection.strength='storm',(s,a)=>a.selection.direction.q=8,
    (s,a,q,z)=>z.volumeVisible=false,(s,a,q,z)=>z.side=90);
  const down=commit(one('downdraft')),f=turn(down,'guardian');
  const e=event(f,'enter',{from:point(17),entryReviewed:true});
  f.units.guardian.position=point(16);
  assert.throws(()=>h.flight(f,e,scene(f),no));
  f.units.guardian.flying=true;
  assert.throws(()=>h.flight(f,{...e,entryReviewed:false},scene(f),no));
  assert(h.flight(f,e,scene(f),low).lastNature.events[0].prone);
  const start=turn(down),halted=h.change(start,event(start,'halt'),scene(start));
  assert.equal(project(halted),null);
  const later=turn(halted),again=h.change(later,event(later,'restart'),scene(later));
  assert.equal(project(again).mode,'downdraft');
  const expired=cold(again);expired.clock=3600;assert.equal(project(expired),null);
  const hidden=cold(again);hidden.effects[0].suppressed=true;assert.equal(project(hidden),null);
  const changed=cold(again);changed.natureSites.plot.side=1;assert.throws(()=>project(changed));
  Focus.release(again,again.turn.active);assert.equal(project(again),null);
  for(const strength of ['calm','moderate']){
    const f=one();f.a.selection.strength=strength;
    const p=project(commit(f));
    assert.equal(p.rangedWeapon([point(16),point(17)]),strength==='moderate');
    assert.equal(p.extraCost('guardian',point(9)),0);
  }
});
