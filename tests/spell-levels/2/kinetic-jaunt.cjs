'use strict';
const {site,point:p,cold,sha,assert}=require('../../dm-spell-ceremony.cjs');
const {paid}=require('../../dm-spell-instant.cjs');
const {area}=require('../../../campaign/spell-world/movement.cjs');
const {clear}=require('../../../campaign/spell-world/transition.cjs');
const {leg}=require('../../../campaign/spell-world/motion.cjs');
const stride=require('../../../campaign/spell-world/stride.cjs');
const h=require('../../../campaign/spell-levels/2/kinetic-jaunt.cjs');
const eq=assert.deepStrictEqual,none=()=>assert.fail('unexpected draw');
function test(actor,rank){
  const f=site(h,actor,rank,'room'),{s,a,other}=f;
  s.turnNo=3;s.areas={};a.kind='self';
  s.units[other].position=p(2);s.units.guardian.position=p(3);
  f.s=stride.begin(s,actor,30);
  const n=paid(f);eq(h.mobility(n,actor),{extra:10,preventsOpportunity:true});
  const step=(x,z,kind='walk')=>leg(x,{actor,revision:x.revision,stamp:x.sceneStamp,kind,
    reviewed:true,to:p(z),feet:5,turn:x.turnNo},{},none);
  const walk=(x,z)=>step(x,z).world;
  eq(stride.refresh(n).units[actor].remaining,40);assert(!n.turn.bonus);eq(n.turn.actions,1);
  const free=walk(n,1),first=walk(free,2),second=walk(first,3),through=walk(second,4);
  assert(!through.jauntPassage);eq(through.units[actor].remaining,20);eq(through.stride.spent,20);
  eq(through.units[other].position,p(2));eq(through.units.guardian.position,p(3));
  eq(second.jauntPassage.anchor,p(1));eq(walk(cold(first),3),second);
  assert.throws(()=>clear(second,0));
  const e={actor,stamp:n.sceneStamp,turn:3,kind:'end',revision:second.revision,reviewed:true,
    endConfirmed:true,contactFree:true,instance:2};
  const finish=x=>h.end(x,e,(d,i)=>{eq(d,i===0?8:20);return i?20:5});
  const final=finish(second);eq(finish(cold(second)),final);assert(!final.jauntPassage);
  eq(final.units[actor].hp,115);eq(final.units[actor].position,p(1));eq(final.stride.spent,15);
  assert.throws(()=>finish(final));
  if(rank===2){
    const expired=cold(free);expired.clock=60;
    eq(h.mobility(expired,actor),{extra:0,preventsOpportunity:false});
    eq(stride.refresh(expired).units[actor].remaining,25);assert.throws(()=>walk(expired,2));
    const stopped=step(free,2,'forced');eq(stopped.events[0].reason,'stopped');
    const blocked=cold(free);blocked.units[other].kind='object';assert.throws(()=>walk(blocked,2));
    const rough=cold(free);rough.areas.rubble=area([p(2)],{difficult:true});eq(walk(rough,2).stride.spent,15);
    const moved=cold(second);moved.units[other].position=p(1);
    assert.throws(()=>finish(moved));assert.throws(()=>h.end(second,{...e,endConfirmed:false},none));
    const departed=cold(second);departed.units.guardian.position=p(6);
    eq(h.end(departed,e,none).units[actor].hp,120);
  }
  return {actor,rank,cast:sha(n),through:sha(through),end:sha(final)};
}
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[2,3,4,5,6,7].map(r=>test(k,r)))));

