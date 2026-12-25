'use strict';
// Strict host tape for a new isolated reader. No alternative choice is
// computed after a die is known. An unsupported result aborts the step.
const {fields,integer,check}=require('../rules-expansion/record.cjs');
const {surges}=require('../character-build/mystic/expansion/tables.cjs');
function bind(packets,g,actor){
  check(Array.isArray(packets)&&packets.length<=512&&surges.length===50&&
    surges.every((r,i)=>r.roll===i+1)&&new Set(surges.map(r=>r.id)).size===50);
  let prior=-1;
  return packets.map(p=>{
    fields(p,['actor','revision','turn','mode','trigger','outcome']);
    check(p.actor===actor&&integer(p.revision,prior+1,511)&&integer(p.turn,1,512)&&
      Object.hasOwn(g.minimumD20ByState,p.mode)&&['discipline','repeat'].includes(p.trigger));
    prior=p.revision;
    const e=p.outcome;
    if(p.trigger==='repeat')check(e.forced===true&&!Object.hasOwn(e,'d20')&&integer(e.roll,2,50));
    else{
      check(integer(e.d20,1,20)&&!Object.hasOwn(e,'forced'));
      if(e.d20<g.minimumD20ByState[p.mode])fields(e,['d20']);
      else check(integer(e.roll,1,50));
    }
    return e;
  });
}
function verify(p,s,forced){
  check(p.revision===s.revision&&p.turn===s.turn&&p.mode===s.chaos&&
    p.trigger===(forced?'repeat':'discipline'));
}
module.exports={bind,verify};
