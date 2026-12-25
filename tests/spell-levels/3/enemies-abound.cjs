'use strict';
const {fixture,pay,assert,eq,reject,event,replay,dismiss,advance,report,p,hash,scene,none}=require('./catnap.cjs');
const h=require('../../../campaign/spell-levels/3/enemies-abound.cjs');
function test(actor,rank){
  const f=fixture(actor,h.id,rank),{s,other}=f;
  s.units[other].position=p(25,0);reject(f);s.units[other].position=p(1,0);
  s.units[other].hidden=true;reject(f);s.units[other].hidden=false;
  s.units[other].saves.wis=20; // The initial save and repeats must use INT.
  const r=pay(f,()=>1),n=r.next;
  eq(h.enemies(n,other,scene(n,other)),[actor,'watcher']);
  const pick=event(n,other,'random-target',actor,{serial:1,range:20,complete:true,legal:{[actor]:true,watcher:true}});
  const select=(t,q,draw)=>h.choose(t,q,scene(t,other),draw);
  assert.throws(()=>select(n,{...pick,legal:{watcher:true}},()=>1));
  assert.throws(()=>select(n,pick,()=>3));
  const a=replay(n,x=>select(x,pick,()=>1)),b=select(n,pick,()=>2);
  eq([a.lastInfluence.target,b.lastInfluence.target],[actor,'watcher']);
  eq(a.lastInfluence.rolls,[{sides:2,value:1}]);
  assert.throws(()=>select(a,{...pick,revision:a.revision},()=>2));
  eq(select(n,{...pick,range:15},none).lastInfluence.target,actor);
  const hidden=structuredClone(n);hidden.units.watcher.hidden=true;
  eq(select(hidden,pick,none).lastInfluence.target,actor);
  const oa=event(n,other,'opportunity',actor,{target:actor,able:true,provokes:true});
  assert(h.opportunity(n,oa,scene(n,other)));
  assert(!h.opportunity(n,{...oa,able:false},scene(n,other)));
  const spent=structuredClone(n);spent.turn.reactions[other]=false;
  assert(!h.opportunity(spent,oa,scene(spent,other)));
  const hurt=event(a,other,'damage',actor,{serial:1,amount:3,attempt:true});
  const failed=h.damage(a,hurt,()=>1);
  assert.throws(()=>h.damage(failed,{...hurt,revision:failed.revision},()=>20));
  const off=h.damage(failed,{...hurt,serial:2,revision:failed.revision},()=>20);
  for(const x of [off,dismiss(n,actor),advance(n,60)])eq(h.enemies(x,other,scene(x,other)),[]);
  if(rank===3){
    const immune=fixture(actor,h.id,rank);
    immune.s.units[other].conditionImmunities=['frightened'];
    const no=pay(immune,none).next;
    eq(no.effects,[]);assert(no.last.events[0].save.automatic);
    eq(pay(fixture(actor,h.id,rank),()=>20).next.effects,[]);
  }
  return report(f,r,{targetChoice:hash(a.lastInfluence),damageSave:off.lastInfluence.save.passes});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
