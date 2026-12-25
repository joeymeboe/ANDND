'use strict';
const {fixture,pay,assert,eq,none,reject,event,change,replay,advance,p,report,hash}=require('./haste.cjs');
const h=require('../../../campaign/spell-levels/3/blink.cjs');
function room(actor,rank,counter=false){
  const f=fixture(actor,h.id,rank,counter),{s,q,a}=f;
  q.targets=[];delete a.touch;delete a.subject;
  s.places.hall.plane='ethereal';s.places.room.ethereal=a.ethereal='hall';
  return f;
}
function test(actor,rank){
  const f=room(actor,rank),{s,a,q,other}=f;
  q.targets.push(other);reject(f);q.targets=[];
  a.ethereal='room';reject(f);a.ethereal='hall';
  s.places.hall.authorized=false;reject(f);s.places.hall.authorized=true;
  const r=pay(f),n=r.next;
  const end=event(n,actor,'end-turn',actor,{turn:n.turnNo,ethereal:'hall'});
  const stayed=h.endTurn(n,end,()=>10);
  assert(!h.senses(stayed,actor));assert.throws(()=>h.endTurn(stayed,{...end,revision:stayed.revision},none));
  const away=replay(n,t=>h.endTurn(t,end,()=>11));
  eq(away.units[actor].place,'hall');
  eq(h.senses(away,actor),{observe:'room',visionFeet:60,gray:true,hearing:true,interact:'hall'});
  const back=t=>event(t,actor,'return',actor,{turn:t.turnNo,visible:true,position:p(2,0)});
  assert.throws(()=>h.arrive(away,back(away),none));
  const intervening=change(away,other);
  assert.throws(()=>h.arrive(intervening,back(intervening),none));
  const next=change(intervening,actor);
  for(const bad of [{visible:false},{position:p(1,0)},{position:p(3,0)}])
    assert.throws(()=>h.arrive(next,{...back(next),...bad},none));
  const returned=replay(next,t=>h.arrive(t,back(t),none));
  eq(returned.units[actor].position.q,2);assert(!h.senses(returned,actor));
  assert.throws(()=>h.arrive(returned,back(returned),none));
  const dismissed=h.dismiss(returned,event(returned,actor,'dismiss',actor),none);
  eq(dismissed.turn.actions,0);eq(dismissed.effects,[]);
  const expired=advance(intervening,60);
  eq(h.arrive(expired,back(expired),none).units[actor].place,'room');
  if(rank===3){
    const eth=room(actor,rank);
    eth.s.places.room.plane='ethereal';
    const failed=pay(eth).next;
    assert(failed.last.events[0].failed&&!failed.effects.length);
    const tie=room(actor,rank);
    tie.s.units[actor].position=p(5,0);tie.s.units.watcher.position=p(0,0);
    const b=pay(tie).next;
    const shifted=change(h.endTurn(b,end,()=>20),actor);
    for(let i=3;i<8;i++)shifted.units['guest-'+i]={...shifted.units[other],position:p(i,0)};
    const offer=event(shifted,actor,'return',actor,{turn:shifted.turnNo});
    const equal=h.arrive(shifted,offer,sides=>{eq(sides,2);return 2});
    eq(equal.units[actor].position.q,8);
  }
  f.room=()=>room(actor,rank,true);
  return report(f,r,{shift:hash(away.lastBlink),returned:hash(returned)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',3)));
