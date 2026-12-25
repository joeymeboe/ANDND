'use strict';
// AI 76. A host-stamped speaking event supplies exactly the witnessed speech
// slice. Never infer a six-second interval by scanning remembered prose.
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {stamp,sync}=require('../../spell-rulings/host.cjs');
const {text,remember}=require('../../spell-rulings/knowledge.cjs');
const Timing=require('../../../game/spell-timing.js');
const {distance}=require('../../spell-world/geometry.cjs');
const id='gift-of-gab';
function inspect(s,q,o){
  const {royalty:r,actor}=o,u=subject(s,actor);
  check(o.event===q.trigger&&o.speaker===actor&&s.turn.prompt?.event===o.event&&
    s.turnSerial===o.turn&&o.spokenAt===s.clock&&o.justSpoke===true&&o.completeWindow===true&&
    q.targets.length===0&&Array.isArray(o.listeners)&&o.listeners.length>0&&
    new Set(o.listeners.map(w=>w.id)).size===o.listeners.length&&Conditions.traits(s,actor).canSpeak&&
    r?.reviewed===true&&r.settled===true&&stamp(r.receipt)&&Number.isSafeInteger(r.copper)&&r.copper>0&&
    !s.gabReceipts?.includes(r.receipt));
  const edits=o.listeners.map(w=>{
    const v=subject(s,w.id),log=s.witnesses?.[w.id];
    check(w.id!==actor&&!v.dead&&v.kind!=='object'&&v.place===o.place&&distance(v.position,u.position)<=5&&
      w.perceived===true&&w.memoryApproved===true&&w.permitted===true&&Array.isArray(w.lines)&&w.lines.length&&
      Array.isArray(log)&&Number.isSafeInteger(w.first)&&w.first>=0&&log.length===w.first+w.lines.length);
    for(const [i,line] of w.lines.entries())check(line.speaker===actor&&Number.isSafeInteger(line.at)&&
      line.at>=s.clock-6&&line.at<=s.clock&&line.words===log[w.first+i]&&text(line.words)&&
      (i===0||w.lines[i-1].at<=line.at)&&log.indexOf(line.words)===w.first+i);
    check(w.lines.at(-1).at===s.clock&&w.lines.at(-1).event===o.event);
    return {id:w.id,first:w.first,position:v.position};
  });
  return {edits,position:u.position,replacement:o.replacement===null?null:text(o.replacement),receipt:r.receipt};
}
function apply(s,c,d){
  for(const w of d.edits){
    s.witnesses[w.id].splice(w.first);
    if(d.replacement!==null)remember(s,w.id,d.replacement);
  }
  (s.gabReceipts??=[]).push(d.receipt);
  delete s.offeredReactions;
}
function trigger(s,e){
  sync(s,e);
  check(!s.turn.prompt&&!s.offeredReactions&&!s.localChoice&&!s.interrupt&&!s.pending&&!s.focusSave&&
    !s.pendingFall&&!s.barbsVerdict&&!s.shuntVerdict&&e.spell===id&&e.reviewed===true&&
    ['hero','ally'].includes(e.actor)&&e.rank>=2&&e.rank<=7&&stamp(e.token)&&
    e.place===subject(s,e.actor).place&&s.places?.[e.place]?.authorized===true);
  const out=structuredClone(s);
  out.turn=Timing.trigger(s.turn,e.actor,e.event,e.rank);
  out.offeredReactions=[id];
  out.localChoice={...structuredClone(e),revision:++out.revision};
  inspect(out,{trigger:e.event,targets:[]},out.localChoice);
  return out;
}
function decline(s,e){
  sync(s,e);
  const o=s.localChoice;
  check(o?.spell===id&&o.token===e.token&&o.actor===e.actor&&o.event===e.event&&o.revision===e.revision);
  const n=structuredClone(s);
  n.turn=Timing.pass(n.turn,e.actor,e.event);
  delete n.localChoice;delete n.offeredReactions;n.revision++;
  return n;
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'reaction'],range:['point','self',null],
  target:{kind:'self',range:0},components:'VSR',inspect,apply}),trigger,decline});
