'use strict';
const {check,key,integer,fields}=require('../rules-expansion/record.cjs');
const X=require('./n184-effects.cjs'),R=require('../spell-engine/rolls.cjs');
const {same}=require('./n147-footprint.cjs');
const commands=['coordinated-movement','mindless-charge','command-to-strike'];
const auras=['aura-of-victory','unsettling-aura','aura-of-bloodletting','aura-of-jubilation'];
const sustained=['commanders-sight','comforting-aura','incite-fury','exp-seething-ire','exp-vendetta','exp-redoubled-effort',...auras];
const blows=['visions-of-disgust','crowned-in-sorrow','visions-of-despair','eye-of-horror','exp-lassitude','exp-crowned-in-shame'];
const controls=['dolorous-mind','overwhelming-fury','exp-incite-apathy'];
const groups=['soothing-presence','incite-courage','comforting-aura','incite-fury'];
const mark=require('./n225-mark.cjs');
const modes=[...new Set([mark.mode,...require('./n214-impact.cjs').modes,'acid-spray','exp-singing-weapon','primal-fury',...commands,...sustained,...blows,...controls,...groups,'exp-abate'])];
const focuses=['crown-of-disgust','crown-of-rage','mantle-of-command','mantle-of-courage','mantle-of-fury',
  'exp-crown-of-apathy','exp-crown-of-regret','exp-crown-of-suffering','exp-mantle-of-serenity'];
const alive=(s,k)=>key(k)&&Object.hasOwn(s.units,k)&&s.units[k].hp>0&&!s.units[k].dead&&!s.units[k].controller&&
  !s.units[k].native&&s.units[k].kind!=='object';
function cleanse(s,t,list){
  const v=s.units[t];
  for(const c of list)if(v[c]===true)v[c]=false;
  if(list.includes('charmed')&&s.talentEffects)
    s.talentEffects=s.talentEffects.filter(r=>r.id!=='mystic-charm'||r.target!==t);
}
function command(ctx,s,k,who,mode,o){
  const {P,layout,offers}=ctx;
  check(k!==who&&X.ally(s,k,who)&&X.available(s,who)&&!s.seats[who].trail&&X.seeing(s,P,k,who,mode==='mantle-of-command'?30:60));
  const grant={kind:'school',actor:who,owner:k,mode,source:s.revision};
  if(mode==='command-to-strike'){
    check(o.attackApproved===true&&alive(s,o.against)&&!X.ally(s,who,o.against)&&
      X.seeing(s,P,k,o.against)&&X.seeing(s,P,who,o.against,5)&&o.path===undefined);
    const p=ctx.learned(s,who).profile;
    check(!s.seats[who].arsenal&&!s.seats[who].knives&&p.equipment.inventory.some(i=>i.owner===who&&
      i.equipped&&['spear','mace'].includes(i.type))&&integer(s.units[o.against].ac,1,100));
    grant.against=o.against;
  }else{
    const charge=mode==='mindless-charge';
    check(o.pathApproved===true&&o.against===undefined);
    const move=X.path(s,who,o.path,X.speed(s,who)/(charge?1:2),layout,P,charge);
    check(move.points.every(p=>P.footprint(s,k,10000).cells.some(q=>same(p,q))));
    grant.move=move;
  }
  for(const accept of [false,true])check(Object.values(offers).some(r=>{
    try{answerShape(r,grant,accept);return true}catch{return false}
  }));
  return grant;
}
function answerShape(o,g,accept){
  fields(o,['actor','kind','revision','verified','allowed','source','accept'],['event','dice','against']);
  check(o.kind==='school-answer'&&o.verified===true&&o.allowed===true&&!o.event&&o.actor===g.actor&&
    o.against===g.against&&o.revision===g.source+1&&o.source===g.source&&typeof accept==='boolean'&&o.accept===accept&&
    (accept&&g.against||!o.dice?.length));
}
function answer(ctx,s,o){
  const g=s.pending,k=o.actor,a=s.seats[k];
  check(g?.kind==='school'&&X.available(s,k));answerShape(o,g,o.accept);
  const quote={actor:k,id:g.mode,mode:o.accept?'accept':'decline',paid:0,asPsi:0,recovery:false,
    timing:o.accept?'reaction':'none',before:a.psi,after:a.psi,replacing:null,
    school:{source:g.source,...(g.move?{move:g.move}:{})}};
  return {quote,apply(draw){
    delete s.pending;
    if(!o.accept)return {quote,result:{accepted:false}};
    a.used.push('reaction');
    if(g.move){
      const charge=g.mode==='mindless-charge';
      const move=X.path(s,k,g.move.points,X.speed(s,k)/(charge?1:2),ctx.layout,ctx.P,charge);
      check(move.cost===g.move.cost);s.units[k].position=move.points.at(-1);
      check(!a.trail);
      return {quote,result:{accepted:true,move}};
    }
    return {quote,result:{accepted:true,...X.attack(s,k,g.against,ctx.P,ctx.learned,draw,ctx.checkFocus)}};
  }};
}
function targets(ctx,s,o,p,many){
  const k=o.actor,spec=p.info.target;
  const ids=many?o.targets:[o.target];
  check(o.targetApproved===true&&o.clear===true&&o.visible===true&&Array.isArray(ids)&&
    integer(ids.length,1,spec.max??1)&&new Set(ids).size===ids.length);
  const range=Number.isInteger(spec.range)?spec.range:10000;
  for(const t of ids){
    check(alive(s,t)&&X.seeing(s,ctx.P,k,t,range));
    if(t===k)check(spec.mayIncludeSelf||spec.kind==='self');
    if(spec.kind==='ally')check(X.ally(s,k,t));
    if(spec.range===undefined)check(o.rangeApproved===true&&X.near(s,k,t,5));
    if(p.info.effect.save)check(Number.isSafeInteger(s.units[t].saves?.[p.info.effect.save]));
  }
  return ids;
}
function record(s,k,p,ids,details={}){
  const row={owner:k,mode:p.mode,targets:ids,cost:p.cost,serial:s.serial,duration:p.info.duration,...details};
  if(Number.isInteger(row.duration))row.until=s.clock+row.duration;
  if(p.concentration)row.link=s.revision;
  s.school.rows.push(row);return row;
}
function saving(ctx,s,k,t,stat,draw,dc){
  return X.roll(s,t,{kind:'save',dc:dc??s.seats[k].dc,mod:s.units[t].saves[stat]},stat,ctx.P,draw);
}
function prepare(ctx,s,o,p){
  const k=o.actor,m=p.mode,e=p.info.effect,focus=p.kind==='focus';
  if(require('./n214-impact.cjs').modes.includes(m))return require('./n214-impact.cjs').prepare(ctx,s,o,p);
  if(m==='acid-spray'||m==='exp-singing-weapon')return require('./n211-nearby.cjs').prepare(ctx,s,o,p);
  if(m==='primal-fury')return require('./n208-avatar.cjs').fury(ctx,s,o,p);
  const group=groups.includes(m),self=focus||auras.includes(m);
  if(o.recovery!==undefined)check(typeof o.recovery==='boolean');
  check(focus?focuses.includes(p.id)&&s.seats[k].focus!==p.id:modes.includes(m));
  const base=['verified','allowed','actor','kind','revision','id','mode','cost'];
  const optional=['event','replacing','recovery','recoveryAllowed','dice'];
  if(!self){
    base.push('targetApproved','visible','clear',group?'targets':'target');
    if(p.info.target.range===undefined)base.push('rangeApproved');
  }
  if(commands.includes(m))base.push(...(m==='command-to-strike'?['against','attackApproved']:['path','pathApproved']));
  fields(o,base,optional);
  if(auras.includes(m)||commands.includes(m))check(key(s.units[k].side));
  const ids=self?[k]:targets(ctx,s,o,p,group),t=ids[0];
  if(m===mark.mode)return mark.prepare(ctx,s,o,p,t);
  const grant=commands.includes(m)?command(ctx,s,k,t,m,o):null;
  return {choice:{count:ids.length,...(grant?.move?{move:grant.move}:{})},run(draw){
    if(focus){
      s.seats[k].focus=p.id;
      return {focus:p.id};
    }
    if(grant){s.pending=grant;return {offered:true}}
    if(m==='soothing-presence'){
      return {temporary:ids.map(t=>s.units[t].temp=Math.max(s.units[t].temp??0,e.temp))};
    }
    if(m==='incite-courage'||m==='exp-abate'){
      for(const t of ids)cleanse(s,t,e.cleanseAndPrevent??[e.remove]);
      if(m==='exp-abate')record(s,k,p,ids);
      return {cleansed:ids.length};
    }
    if(sustained.includes(m)){record(s,k,p,ids);return {affected:ids.length}}
    const save=saving(ctx,s,k,t,e.save,draw),result={save};
    if(e.damage){
      const {sides,count,type}=e.damage,roll=R.dice(draw,sides,count);
      Object.assign(result,{roll},X.harm(s,k,t,type,roll.sum,save.passes,draw,ctx.checkFocus));
    }
    if(!save.passes&&s.units[t].hp&&!(e.condition&&X.immune(s,t,e.condition))){
      record(s,k,p,ids,{stat:e.save,dc:s.seats[k].dc});
      if(m==='dolorous-mind'){ctx.end(s,t);if(s.seats[t])s.seats[t].focus=null}
      result.rider=m;
    }else if(p.concentration)ctx.end(s,k);
    return result;
  }};
}
function finish(ctx,s,o,result,draw){
  const k=o.actor,b=s.school;
  const start=o.kind==='start',end=o.kind==='end';
  if(start){
    b.moved=[];b.origin=s.units[k].position??null;
    b.fast=o.combat===true&&Object.keys(s.seats).some(t=>X.focus(s,t)==='mantle-of-fury'&&
      X.ally(s,k,t)&&X.near(s,k,t,10))?k:null;
  }
  if(end&&o.command){
    check(X.focus(s,k)==='mantle-of-command'&&X.available(s,k)&&o.stationary===true&&
      !b.moved.includes(k)&&same(b.origin,s.units[k].position));
    s.pending=command(ctx,s,k,o.command.target,'mantle-of-command',o.command);
    s.seats[k].used.push('reaction');
  }
  b.rows=b.rows.filter(r=>{
    const a=s.seats[r.owner],t=r.targets[0],later=r.serial<s.serial;
    if(end&&t===k&&r.mode==='dishonor-stop')return false;
    if(r.link!==undefined&&a.concentration?.school!==r.link||r.until<=s.clock)return false;
    if(r.duration==='next-turn-start'&&start&&k===r.owner&&later){if(!b.elemental||r.link!==undefined)ctx.end(s,k);return false}
    if(r.duration==='target-next-turn-start'&&start&&k===t&&later||
       r.duration==='target-next-turn-end'&&end&&k===t&&later||
       r.duration==='next-turn-end'&&end&&k===r.owner&&later)return false;
    if(end&&t===k&&['dolorous-mind','overwhelming-fury'].includes(r.mode)&&s.units[k].hp){
      const roll=saving(ctx,s,r.owner,k,r.stat,draw,r.dc);
      (result.repeats??=[]).push(roll);
      if(roll.passes){ctx.end(s,r.owner);return false}
    }
    return true;
  });
}
function witness(ctx,s,o,draw){
  const k=o.actor,u=s.units[k],a=s.seats[k];
  check(o.allowed===true&&o.ordinary===true&&X.active(s,k)&&a&&s.active===k);
  if(o.kind==='school-attack'){
    check(!a.used.includes('action')&&o.attackApproved===true&&alive(s,o.target));
    a.used.push('action');
    return X.attack(s,k,o.target,ctx.P,ctx.learned,draw,ctx.checkFocus);
  }
  if(o.kind==='school-step'){
    check(o.pathApproved===true&&o.movementPaid===true&&!s.school.moved.includes(k)&&!hasRestriction(s,k));
    const dash=s.school.physical?X.rows(s,k).find(r=>r.dash)?.dash??0:0;
    const limit=X.has(s,k,'there-and-back-again')?Math.floor(X.speed(s,k)/2):X.speed(s,k)+dash;
    const move=X.path(s,k,o.path,limit,ctx.layout,ctx.P);
    if(move.iceSave){
      const {index,owner,dc}=move.iceSave;
      const roll=move.save=saving(ctx,s,owner,k,'dex',draw,dc);
      if(!roll.passes&&!X.immune(s,k,'prone')){
        move.points=move.points.slice(0,index+1);
        move.cost=X.path(s,k,move.points,limit,ctx.layout,ctx.P).cost;
        u.prone=true;
      }
    }
    if(X.has(s,k,'exp-thorny-briars'))require('./n214-impact.cjs').step(ctx,s,k,move,draw);
    u.position=move.points.at(-1);s.school.moved.push(k);
    check(!a.trail);
    return {move};
  }
  if(o.kind==='school-save'){
    check((['paralyzed','frightened','charmed','rage','asleep','surprised'].includes(o.condition)||
      s.school.awake&&['blinded','confusion','domination'].includes(o.condition))&&
      integer(o.dc,1,100)&&Number.isSafeInteger(u.saves[o.stat])&&o.triggerApproved===true);
    if(X.immune(s,k,o.condition))return {immune:true};
    const ability=s.school.awake&&['int','wis','cha'].includes(o.stat);
    const advantage=ability&&X.modifiers(s,k,'save',o.condition,ctx.P).advantage||0;
    return {save:X.roll(s,k,{kind:'save',mod:u.saves[o.stat],dc:o.dc,advantage},ability?o.stat:o.condition,ctx.P,draw)};
  }
  throw Error('Unsupported measured event');
}
function hasRestriction(s,k){return X.has(s,k,'overwhelming-fury')||X.has(s,k,'dolorous-mind')}
module.exports={X,commands,modes,focuses,guard:X.guard,answer,targets,prepare,record,saving,finish,witness};
