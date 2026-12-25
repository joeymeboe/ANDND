'use strict';
const {fixture,pay,assert,eq,none,reject,event,change,replay,advance,dismiss,Conditions,p,report,hash,cold}=require('./haste.cjs');
const h=require('../../../campaign/spell-levels/3/gaseous-form.cjs');
const {save}=require('../../../campaign/spell-engine/saves.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const {wall}=require('../../../campaign/spell-world/space.cjs');
function room(actor,rank,counter=false){
  const f=fixture(actor,h.id,rank,counter),{s,other}=f;
  Object.assign(s.units[other],{incorporeal:false,saves:{str:0,dex:0,con:0,wis:0}});
  s.units.watcher.position=p(2,0);
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,a,other}=f;
  a.touch=false;reject(f);a.touch=true;
  s.units[other].willing=false;reject(f);s.units[other].willing=true;
  delete s.units[other].incorporeal;reject(f);
  s.units[other].incorporeal=true;eq(pay(f).next.effects,[]);
  s.units[other].incorporeal=false;
  const r=pay(f),n=r.next;
  const traits=h.traits(n,other);
  assert(traits.onlyFlight&&traits.hover&&!traits.canCast&&!traits.canHandle&&!traits.canDrop&&
    !traits.canAttack&&!Conditions.traits(n,other).canSpeak);
  for(const key of ['str','dex','con','wis'])eq(save(n,other,key,15,0,()=>10).die.length,key==='wis'?1:2);
  const hit=(magical,sum=9)=>{
    const out=cold(n);
    damage(out,{id:other},{type:'fire',sum},{magical},none);
    return out;
  };
  eq(hit(false).units[other].hp,56);eq(hit(true).units[other].hp,51);
  const zero=h.reconcile(n,hit(true,60));zero.units[other].hp=1;assert(!h.traits(zero,other));
  const turn=change(n,other);
  const flight=(t,k)=>h.fly(t,event(t,other,'fly',actor,{turn:t.turnNo,to:p(k,0),reactionsSettled:true}));
  assert.throws(()=>flight(turn,2));
  const links=turn.places.room.links;
  for(const edge of links)Object.assign(edge,{mist:true,liquid:false,walk:false});
  const first=links.find(e=>e.from.q===1&&e.to.q===2);
  first.liquid=true;assert.throws(()=>flight(turn,2));first.liquid=false;
  const block=wall(turn,turn.revision,'barrier',{place:'room',edges:[[p(1,0),p(2,0)]]});
  assert.throws(()=>flight(block,2));
  const shared=replay(turn,t=>flight(t,2));
  eq(shared.units[other].position.q,2);eq(shared.units.watcher,turn.units.watcher);
  eq(shared.units[other].remaining,5);
  const finished=flight(shared,3);
  eq(finished.units[other].remaining,0);
  finished.units[other].remaining=30;assert.throws(()=>flight(finished,4));
  const back=dismiss(finished,actor);eq(back.units[other].items,s.units[other].items);
  assert(!h.traits(back,other)&&Conditions.traits(back,other).canSpeak&&!h.traits(advance(n,3600),other));
  f.room=()=>room(actor,rank,true);
  return report(f,r,{traits:hash(traits),flight:hash(shared)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
