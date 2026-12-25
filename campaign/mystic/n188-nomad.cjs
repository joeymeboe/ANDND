'use strict';
const A=require('./n188-immortal.cjs'),{X}=A,B=require('./n188-body.cjs'),travel=require('./n188-travel.cjs'),arrow=require('./n188-arrow.cjs');
const {check,integer,key,fields}=require('../rules-expansion/record.cjs');
const {display}=require('./n149-perception.cjs'),{same}=require('./n147-footprint.cjs'),K=require('../spell-rulings/knowledge.cjs');
const focuses=['nomadic-arrow','nomadic-step','nomadic-mind','third-eye'],shots=['speed-dart','faithful-archer','seeking-missile'];
const targeting=['exp-restore-memory','exp-nomads-mark','exp-gale-slash','exp-panacea','exp-friend-of-the-forest','exp-philosophers-touch','exp-bestow-knowledge','exp-blessing-of-the-winds'];
const senses=['tremorsense','piercing-sight','truesight'];
const modes=[...travel.modes,...shots,...targeting,...senses,'unwavering-eye','psychic-speech','exp-nimble-fingers',
 'exp-bestial-speech','step-from-sight','chameleon'];
function prepare(ctx,s,o,p){
 const k=o.actor,m=p.mode,a=s.seats[k],u=s.units[k],focus=p.kind==='focus',t=o.target,v=s.units[t];
 if(!(focus?focuses.includes(p.id):modes.includes(m)))return A.prepare(ctx,s,o,p);
 if(travel.modes.includes(m))return travel.prepare(ctx,s,o,p);
 if(shots.includes(m))return arrow.prepare(ctx,s,o,p);
 const base=['actor','kind','revision','id','mode','cost','verified','allowed'];
 if(targeting.includes(m))base.push('target','visible','clear','targetApproved','rangeApproved');
 if(m==='step-from-sight')base.push('targets','targetApproved','visible','clear');
 if(m==='chameleon')base.push('dc','hideApproved');
 if(focus&&p.id==='nomadic-mind')base.push('skill');
 if(m==='exp-gale-slash')base.push('attacksApproved');
 if(m==='exp-philosophers-touch')base.push('disposalApproved');
 fields(o,base,['event','dice','replacing','recovery','recoveryAllowed']);
 if(focus){
  check(a.focus!==p.id);
  if(o.skill!==undefined){
    const p=ctx.learned(s,k).profile;
    check(Object.hasOwn(p.skillBonuses,o.skill)&&!p.training.skills.includes(o.skill)&&!a.temporary?.skills.includes(o.skill));
  }
  return {choice:o.skill?{skill:o.skill}:{},run(){
    a.focus=p.id;if(o.skill)a.mindSkill=o.skill;
    return {focus:p.id};
  }};
 }
 if(m==='step-from-sight'){
   check(Array.isArray(o.targets)&&integer(o.targets.length,0,p.info.target.max)&&o.visible===true&&o.clear===true&&
     o.targetApproved===true&&new Set(o.targets).size===o.targets.length&&o.targets.every(t=>t!==k&&s.seats[t]&&
     X.active(s,t)&&X.seeing(s,ctx.P,k,t,60)&&!s.units[t].outlined));
   check(!u.outlined);
   return {choice:{others:o.targets.length},run(){
     A.record(s,k,p,[k,...o.targets]);return {affected:1+o.targets.length};
   }};
 }
 if(m==='chameleon'){
   check(o.hideApproved===true&&integer(o.dc,1,100));
   return {choice:{hide:true},run(draw){
    const roll=X.roll(s,k,{kind:'check',dc:o.dc,mod:ctx.learned(s,k).profile.skillBonuses.Stealth},'Stealth',ctx.P,draw);
    if(roll.passes)A.record(s,k,p,[k]);return {roll};
   }};
 }
 if(!targeting.includes(m))return {choice:{},run(){A.record(s,k,p,[k]);return {active:true}}};
 check(key(t)&&t!==k&&v&&o.targetApproved===true&&o.rangeApproved===true&&o.visible===true&&o.clear===true&&X.near(s,k,t,5));
 if(m==='exp-philosophers-touch'){
   check(o.disposalApproved===true&&v.kind==='object'&&v.owner===k&&v.portable===true&&v.tradable===true&&v.currency===false&&
     v.container===false&&v.bottomlessFlask===false&&v.loose===true&&v.single===true&&integer(v.valueCopper,1,1000000)&&
     !v.carriedBy&&!v.heldBy&&!v.wornBy&&!v.suspended&&!v.concealed&&!v.native&&!v.quest&&!v.trapped&&
     ctx.P.footprint(s,k,5)?.objects.includes(t)&&!ctx.learned(s,k).profile.equipment.inventory.some(x=>x.id===t));
   const copper=3*v.valueCopper;
   return {choice:{destroy:true,copper},run(){
     a.proceedsCopper=(a.proceedsCopper??0)+copper;delete s.units[t];return {copper};
   }};
 }
 check(X.active(s,t)&&X.seeing(s,ctx.P,k,t,5)&&!v.controller&&!v.native);
 if(m==='exp-restore-memory'){
   // A non-Mystic companion's sole ordinary sheet stays inside the host
   // journal. No caller-provided pool, rank, capacity or transferred grant.
   const sheet=v.ordinarySheet,rank=p.info.effect.restoreSlot;
   check(p.id==='exp-nomadic-legend'&&p.timing==='action'&&integer(rank,1,3)&&
     (t==='hero'||t==='ally')&&!s.seats[t]&&X.ally(s,k,t)&&v.kind!=='object'&&
     !v.slots&&sheet?.id===t&&sheet.creator===2&&integer(sheet.level,1,5)&&
     ['bard','cleric','druid','sorcerer','wizard'].includes(sheet.cls));
   const C=require('../game-runtime.cjs').Characters;
   C.validate(sheet);
   const profile=C.profile(sheet),before=sheet.slots[rank-1],max=profile.maxSlots[rank-1];
   check(v.maxHp===profile.maxHp&&v.hp===sheet.hp&&integer(before,0,max-1));
   return {choice:{rank,before,after:before+1},run(){
     sheet.slots[rank-1]++;
     C.validate(sheet);
     return {restored:{rank,before,after:sheet.slots[rank-1]}};
   }};
 }
 if(m==='exp-nomads-mark'){
   quarry(ctx,s,k,t);
   return {choice:{},run(){A.record(s,k,p,[t]);return {marked:true}}};
 }
 if(m==='exp-gale-slash'){
   const weapon=B.held(ctx,s,k),profile=ctx.learned(s,k).profile;
   check(o.attacksApproved===true&&integer(v.ac,1,100)&&!X.ally(s,k,t)&&X.active(s,t)&&!v.nonmagicalResist&&
    !v.concentration&&!s.seats[t]?.spiritWard&&!B.get(s,k,'augmented-weapon')&&!B.get(s,k,'exp-energy-infusion')&&
    !B.get(s,k,'exp-blessing-of-the-winds')&&!B.get(s,k,'lethal-strike')&&!B.get(s,k,'ogre-form')&&
    a.focus!=='psionic-weapon'&&!s.talentEffects?.some(r=>r.id==='mystic-charm'&&r.owner===t&&r.target===k)&&
    require('./effects.cjs').allowedAttack(s,k,t));
   return {choice:{weapon:weapon.type,attacks:2},run(draw){
    const R=require('../spell-engine/rolls.cjs'),hits=[];
    for(let n=0;n<2&&v.hp;n++){
      const hit=X.roll(s,k,{kind:'attack',mod:a.attack,dc:B.body(s,t).ac,ranged:true,spell:true,disadvantage:1},t,ctx.P,draw);
      const r={hit};hits.push(r);
      if(!hit.passes)continue;
      const slash=r.slash=R.dice(draw,6,1,0,hit.crit),base=r.base=R.dice(draw,6,1,profile.mods.str,hit.crit);
      r.damage=B.hurt(s,t,[{type:'slashing',sum:slash.sum},{type:weapon.type==='spear'?'piercing':'bludgeoning',sum:Math.max(0,base.sum)}]);
      const con=ctx.checkFocus(s,t,r.damage,draw);if(con)r.concentration=con;
    }
    return {hits};
   }};
 }
 if(m==='exp-bestow-knowledge'){
  const b=s.seats[t];
  check(a.elegy&&b&&!b.elegy&&require('./routes.cjs').nested(a.elegy,b.level));
  return {choice:{transfer:true},run(){b.elegy=a.elegy;delete a.elegy;return {transferred:true}}};
 }
 if(m==='exp-friend-of-the-forest'){
   check(!v.summonedBy&&!v.petOf&&v.type==='beast'&&integer(v.scores?.int,1,3)&&Number.isSafeInteger(v.saves?.int)&&!v.owner);
   return {choice:{},run(draw){
     const save=A.saving(ctx,s,k,t,'int',draw),charmed=!save.passes&&!X.immune(s,t,'charmed');
     if(charmed)A.record(s,k,p,[t]);return {save,charmed};
   }};
 }
 if(m==='exp-blessing-of-the-winds')check(s.seats[t]&&B.held(ctx,s,t)&&!s.school.rows.some(r=>r.mode===m&&(r.owner===k||r.targets.includes(t))));
 return {choice:{},run(){
   if(m==='exp-panacea'){
    for(const name of p.info.effect.cleanseAndPrevent)if(v[name]===true)v[name]=false;
    s.school.rows=s.school.rows.filter(r=>r.mode!=='venom-strike'||!r.targets.includes(t));
   }
   A.record(s,k,p,[t]);return {affected:1};
 }};
}
function observation(ctx,s,o){
 const k=o.actor,u=s.units[k],room=ctx.layout.rooms.find(r=>r.id===u.place),t=o.subject;
 const view=room.views.find(v=>v.actor===k&&v.revision===s.revision&&v.verified===true&&same(v.from,u.position));
 const facts=view?.nomadFacts?.filter(x=>x.ref===o.ref&&x.actor===k&&x.subject===t&&x.revision===s.revision);
 check(key(o.ref)&&o.allowed===true&&X.active(s,k)&&facts?.length===1);
 const f=facts[0],v=s.units[t];
 check(key(t)&&v&&v.place===u.place&&f.reviewed===true&&f.permitted===true&&f.place===u.place&&
  integer(f.at,0,s.clock)&&integer(f.until,s.clock+1,1000000000)&&display(s,f,f.publicWords));
 if(senses.includes(f.mode)||f.mode==='third-eye'){
   const dark=f.mode==='third-eye',feet=dark?(u.darkvision>=60?u.darkvision+10:60):30;
   check(X.near(s,k,t,feet)&&(dark?X.focus(s,k)==='third-eye':B.get(s,k,f.mode)));
   if(f.mode==='tremorsense')check(f.connectedSurface===true&&f.vibration===true&&!v.airborne);
   else {
    check(!K.localSenses(s,k).blinded&&!u.blinded&&f.lineApproved===true);
    if(f.mode==='piercing-sight')check(integer(f.thicknessInches,0,12)&&f.barrierApproved===true);
    if(dark)check(f.darkness==='ordinary'&&!v.hidden&&!v.invisible);
   }
 }else{
   check(B.get(s,k,f.mode)&&['psychic-speech','exp-bestial-speech'].includes(f.mode));
   if(f.mode==='exp-bestial-speech')check(v.type==='beast'&&f.channel==='sound');
   if(f.channel==='sound')check(f.audible===true&&!K.localSenses(s,k).deafened&&!u.deafened&&!v.silenced);
   else check(f.channel==='writing'&&f.visible===true&&!K.localSenses(s,k).blinded&&
     ctx.P.footprint(s,k,10000)?.objects.includes(t));
 }
 K.remember(s,k,f.publicWords);return {observed:true};
}
function quarry(ctx,s,k,t){
 const v=s.units[t];
 check(key(t)&&X.active(s,t)&&!s.seats[t]&&!v.native&&!v.controller&&!v.concentration&&v.kind!=='object'&&
  X.seeing(s,ctx.P,k,t,5)&&v.side&&s.units[k].side&&!X.ally(s,k,t));
}
function witness(ctx,s,o,draw){
 if(o.kind==='school-retarget'){
  const k=o.actor,a=s.seats[k],row=s.school.rows.find(r=>r.owner===k&&r.mode==='exp-nomads-mark');
  check(o.allowed===true&&o.rangeApproved===true&&o.targetApproved===true&&o.clear===true&&o.visible===true&&
   X.active(s,k)&&s.active===k&&!a.used.includes('bonus')&&row&&row.fell<s.serial&&row.targets[0]===o.previous&&
   a.concentration?.school===row.link&&o.target!==o.previous&&o.accepted===true);
  quarry(ctx,s,k,o.target);row.targets=[o.target];delete row.fell;a.used.push('bonus');
  return {moved:true,paid:0};
 }
 if(o.kind==='school-bow')return arrow.equip(ctx,s,o);
 if(o.kind==='school-shot')return arrow.fire(ctx,s,o,draw);
 if(o.kind==='school-observe')return observation(ctx,s,o);
 return A.witness(ctx,s,o,draw);
}
function guard(s,o){
 A.guard(s,o);
 const k=o.actor;
 if(s.seats[k]?.bow?.held)check(!['school-attack','school-throw','blade-loadout','knife'].includes(o.kind));
 if(['school-shot','school-retarget'].includes(o.kind))check(!['daze','dolorous-mind','ego-whip','id-insinuation','overwhelming-fury','exp-lassitude'].some(m=>B.get(s,k,m)));
 if(['nomad-step','school-step','school-traverse'].includes(o.kind))check(!B.get(s,k,'step-of-a-dozen-paces')&&!B.get(s,k,'transposition'));
 if(B.get(s,k,'there-and-back-again'))check(!['nomad-step','school-traverse'].includes(o.kind));
 if(['damage','school-attack','school-throw','school-shot','power'].includes(o.kind))
  check(!B.rows(s,k).some(r=>r.mode==='exp-friend-of-the-forest'&&r.owner===o.target));
}
function finish(ctx,s,o,result,draw){
 const k=o.actor,a=s.seats[k],b=s.school;
 if(o.kind==='start'){
  delete b.stepBonus;delete b.relocated;
  if(a)a.archerStart=s.revision+1;
 }
 if(o.kind==='end'&&B.get(s,k,'chameleon')&&o.hideRechecked!==undefined){
   check(o.hideRechecked===true&&typeof o.canStayHidden==='boolean');
   if(o.canStayHidden)check(o.hideApproved===true&&u.hp&&!u.dead&&!u.outlined);
   result.remainsHidden=o.canStayHidden;
 }
 if(o.kind==='end'&&o.returnApproved===true)Object.assign(result,travel.back(ctx,s,o));
 const hit=result.result?.damage??result.damage;
 // One attributable packet against one ordinary adversary. No invented
 // sharing, extra lethal damage on a downed creature or recursive triggers.
 for(const row of b.rows.filter(r=>r.mode==='exp-nomads-mark')){
   const t=row.targets[0],v=s.units[t];
   if(o.target===t&&row.owner===k&&row.fell===undefined&&s.seats[k].concentration?.school===row.link){
     const packets=result.result?.hits?.map(h=>h.damage)??[hit];
     for(const part of packets)if(part?.damage&&v?.hp){
       check(packets.length===1);
       const roll=require('../spell-engine/rolls.cjs').dice(draw,6,1);
       result.quarry={roll,damage:B.hurt(s,t,[{type:'psychic',sum:roll.sum}])};
     }
   }
   if(v?.hp===0&&row.fell===undefined)row.fell=s.serial;
 }
 for(const r of b.rows)if(r.mode==='step-from-sight'&&r.serial<=s.serial){
   if(o.kind==='power'&&o.mode==='step-from-sight'&&r.owner===k&&r.link===s.revision)continue;
   if(hit?.damage||o.kind==='power'&&(o.target&&s.units[o.target]?.kind!=='object'||o.targets?.length)||
      o.kind==='school-attack'&&result.hit?.passes)r.targets=r.targets.filter(t=>t!==k);
 }
 b.rows=b.rows.filter(r=>{
  if(r.mode==='step-from-sight'&&!r.targets.length){if(s.seats[r.owner].concentration?.school===r.link)ctx.end(s,r.owner);return false}
  if(r.mode==='exp-friend-of-the-forest'&&(hit?.damage||result.result?.hits?.some(x=>x.damage?.damage))&&r.targets.includes(o.target)&&X.ally(s,k,r.owner))return false;
  return true;
 });
 A.finish(ctx,s,o,result,draw);
 if(o.kind==='end'){delete b.stepBonus;delete b.relocated}
}
module.exports={...A,focuses:[...A.focuses,...focuses],modes:[...A.modes,...modes],prepare,witness,guard,finish};
