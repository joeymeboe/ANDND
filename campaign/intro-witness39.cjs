'use strict';
// Trusted desktop process only. The independent protected reader supplies
// the expected checkpoint. The slot and its predecessor stay on this side.
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {fields,integer,check,digest}=require('./rules-expansion/record.cjs');
const witness=require('./dm-witness.cjs');
const tag=x=>digest(A.canonical(x));
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);

function verify(expected,snapshot){
  const {slot,head}=snapshot,actor=slot.play.actor;
  check(head===tag(slot)&&expected.actor===actor);
  if(Object.hasOwn(expected,'checkpoint')){
    // An arrival authenticates the reader position and play together. A
    // pre-move proposal, board or draft can never substitute for this slot.
    fields(expected,['basis','play','checkpoint','actor']);
    fields(expected.checkpoint,['key','cursor']);
    fields(snapshot,['slot','head','position','before','proof']);
    fields(slot,['area','play','board','draft']);
    const {position,before,proof}=snapshot,{key,cursor}=expected.checkpoint;
    check(slot.board===null&&slot.draft===''&&actor===position.actor);
    check(integer(cursor,1,41)&&[expected.basis,key,before,proof].every(hash));
    const stamp=tag([proof,before,tag({position,play:slot.play})]);
    check(key===tag([expected.basis,expected.play,cursor,stamp]));
  }else{
    // Same frame construction as the two approved signed-game replays.
    fields(expected,['kind','actor','stamp']);
    fields(snapshot,['slot','head','previous','mode']);
    const {previous,mode}=snapshot;
    check(hash(previous)&&['read','board'].includes(mode));
    const view=P.view(slot.area,slot.play);
    check(expected.stamp===tag([previous,expected.kind,head,view,mode]));
  }
  return {slot,actor,head};
}

function bind(role,staged,raw,latest){
  check(role==='editor'&&typeof latest==='function');
  return function capture(expected){
    const snapshot=structuredClone(latest()),before=tag(snapshot);
    const verified=verify(expected,snapshot);
    const reader=witness.bind(role,staged,raw,()=>verified);
    const {paused,receipts,permissions,chart}=reader.capture();
    check(!permissions.length&&chart===null&&(!paused||!receipts.length));
    // Return no discovery addresses, names, turn counters or play data.
    const direct=receipts.map(r=>r.receipt);
    check(before===tag(latest()));
    return {paused,direct};
  };
}
module.exports=Object.freeze({bind});
