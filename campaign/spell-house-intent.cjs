'use strict';
// Private comparison of a replayed, unpaid spell review and the current
// native menu. Only the native owner can open or commit the confirmation.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C,CreatorCasting43:casting}=require('./game-runtime.cjs');
const {edition,describe}=require('./spell-build/bind.cjs');
const {authorize}=require('./spell-decision.cjs');
const {fromSheet}=require('./spell-access.cjs');
const {changes}=require('./spell-world/encounter.cjs');
const {distance}=require('./spell-world/geometry.cjs');
const {count:scale}=require('./spell-engine/cantrips.cjs');
const {start}=require('../game/spell-timing.js');
const attacks=require('./session-room-attacks.cjs');
const check=ok=>{if(!ok)throw Error('No matching native combat intent.')};
const ids=Object.freeze(['fire-bolt','eldritch-blast','sacred-flame','magic-missile',
  'acid-splash','inflict-wounds','scorching-ray']);

// Match the spell, action, base effect, rank and ordered recipient count.
// Resolution still uses native ranged disadvantage and native dice grouping.
function effect(row,level,rank){
  const {id}=row,{definition:d,decision}=describe(row);
  check(ids.includes(id)&&d.id===id&&row.level===d.level&&
    equal(row.casting,[[1,'action']])&&!row.tags.includes('concentration')&&
    Number.isSafeInteger(rank)&&rank>=row.level&&rank<=7&&(row.level>0||rank===0));
  const measured=attacks.handles(id);
  const cmd={action:id==='magic-missile'?'missile':id,key:0,
    ...(measured||id==='magic-missile'&&rank>1?{slot:rank}:{})};
  let packet,count=1;
  if(id==='magic-missile'){
    check(rank<=2&&d.template==='force-darts'&&d.type==='force');
    packet={kind:'automatic',type:d.type,dice:1,sides:4,flat:1};count=rank+2;
  }else if(id==='fire-bolt'||id==='scorching-ray'){
    const bolt=id==='fire-bolt';
    const rule=bolt?require('./spell-levels/0/fire-bolt.cjs'):require('./spell-levels/2/scorching-ray.cjs');
    const {target,hit}=rule.spec({rank,characterLevel:level});
    check(equal(d.hit,hit)&&target.range===d.range);
    count=target.max??1;
    check(bolt?scale(level)===1:target.repeat&&count===rank+1);
    packet={kind:'ranged',type:hit.type,dice:hit.count,sides:hit.sides};
  }else{
    const [base,sides,type,kind]=casting.damageRow(id);
    check(type===d.type&&sides===d.sides&&base===(id==='inflict-wounds'?3:1)&&
      kind===(d.ability??(d.beams?'ranged':'melee')));
    // The legacy cantrips resolve one die or one beam, even above level 4.
    if(!measured)check(scale(level)===1);
    packet={kind,type,dice:rank?base+rank-row.level:scale(level),sides};
  }
  const range=row.range[1]==='touch'?5:row.range[2];
  check(Number.isSafeInteger(range)&&range>0);
  return {cmd,decision,count,range,packet};
}
function match({dm,ordinary,head,library,reader}){
  check(library.edition===edition);
  const base=dm.restore(ordinary,head),h=base.play,{actor,fight:f}=h;
  check(dm.head(base)===head&&f&&!f.board&&!f.reaction&&!f.used&&!f.bonus&&!f.help&&
    !h.aid&&!h.pending&&!h.ending&&!h.withdrawn&&!h.pursuit&&!h.npc?.['active.'+f.slot]&&
    f.hp.length===1&&f.hp[0]>0&&f.origins?.length===1&&f.order[f.index]===actor&&
    f.party.length===2&&['hero','ally'].every(k=>f.party.includes(k)));
  // Use the real host reader. snapshot() replays the original decision and
  // remeasures the target. No client-supplied choice, position or amount.
  const {state:s,revision}=reader.snapshot(),q=s.review?.choice,t=s.review?.ticket;
  check(Number.isSafeInteger(revision)&&revision>=1&&q&&t?.mode==='room'&&t.stamp===s.sceneStamp&&
    t.id===f.place&&s.context==='room'&&s.revision===1&&s.clock===h.clock&&equal(s.roomHost,h)&&
    s.turnNo===3*(f.round-1)+f.index&&!s.last&&!s.effects.length&&!s.pending&&!s.interrupt&&
    !s.focusSave&&!s.counterReview&&!s.pendingFall&&!s.steelWind&&!s.review.boundary);
  const turn=start(actor);
  for(const k of ['hero','ally']){
    const a=h.sheets[k],m=h.members[k],u=s.units[k],{components,...caster}=s.casters[k];
    check(components&&equal(caster,fromSheet(library,C,a))&&m.status==='alive'&&
      m.place===f.place&&u.place===m.place&&u.hp===a.hp&&a.hp>0&&!u.dead&&!u.conditions.length);
    turn.reactions[k]=!f.effects[k].reacted;
  }
  check(equal(s.turn,turn));
  const frame=s.encounter,{foeIds}=frame,prior=changes(s);
  check(frame.source===f.place&&frame.round===f.round&&foeIds.length===1&&
    equal(prior.hp,f.hp)&&!prior.used&&prior.actor===actor);
  const [target]=foeIds,unit=s.units[target],sheet=h.sheets[actor],profile=C.profile(sheet);
  check(!f.party.includes(target)&&unit.reviewed===true&&!unit.hidden&&!unit.dead&&unit.kind!=='object'&&
    unit.place===f.place&&unit.hp===f.hp[0]&&unit.conditions.length===0);
  const {row,grant,debit}=authorize(s,q,library);
  const {cmd,decision,count,range,packet}=effect(row,sheet.level,q.rank);
  const feet=distance(s.units[actor].position,unit.position);
  check(feet>0&&feet<=range&&(packet.kind!=='ranged'||feet>5));
  const rank=q.rank,pool=rank?'slot-'+rank:null,mode=rank?'slot':'cantrip';
  if(decision)check(typeof q.decision==='string'&&/^a-[a-f0-9]{40}$/.test(q.decision));
  check(equal(q,{schema:1,actor,revision:1,id:row.id,targets:Array(count).fill(target),
    provider:'class',rank,mode,trigger:null,...(decision?{decision:q.decision}:{})}));
  const a=t.approval;
  check(typeof a.binding==='string'&&/^[a-f0-9]{64}$/.test(a.binding)&&
    equal(a,{...q,edition,kind:'action',seconds:0,pool,replace:null,ending:null,material:null,
      healing:null,binding:a.binding}));
  check(grant.pool===pool&&debit.pool===pool&&debit.units===Number(!!rank)&&
    (rank?sheet.prepared.includes(q.id)&&sheet.slots[rank-1]>0&&debit.before===sheet.slots[rank-1]&&
      debit.after===debit.before-1:sheet.cantrips.includes(q.id)&&debit.before===null&&debit.after===null));
  if(packet.kind==='dex')check(grant.dc===profile.dc&&Number.isSafeInteger(unit.saves?.dex));
  else if(packet.kind!=='automatic')check(grant.attack===profile.spellAttack);
  const scene=dm.scene(base);
  check(scene.head===head&&scene.actor===actor&&scene.place===f.place&&scene.play===h.play);
  const rows=scene.actions.filter(r=>r.op==='battle'&&r.verb==='tactic'&&equal(r.target,cmd));
  check(rows.length===1&&typeof rows[0].id==='string'&&rows[0].id.length>0);
  return Object.freeze({choice:rows[0].id,actor,spell:q.id,target,rank,mode,pool,count,
    effect:Object.freeze(packet),head,revision,action:'action',units:debit.units});
}
module.exports=Object.freeze({match,ids});
