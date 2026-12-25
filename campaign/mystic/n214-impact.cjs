'use strict';
const {check,fields,integer}=require('../rules-expansion/record.cjs');
const {same,pos,point}=require('./n147-footprint.cjs');
const R=require('../spell-engine/rolls.cjs');
const frail='exp-frailty',pride='exp-hubris',thorns='exp-thorny-briars',modes=[frail,pride,thorns];
const live=(s,r)=>r.until>s.clock&&s.seats[r.owner]?.concentration?.school===r.link&&
 s.units[r.owner]?.hp>0&&!s.units[r.owner].incapacitated&&!s.units[r.owner].dead;

// A receiver can have one live Frailty. Use the damage service's existing
// extra slot, after a save and before type defences, once per damage event.
function extra(s,u,parts,half){
 if(!s?.school?.physical)return null;
 const row=s.school.rows.find(r=>r.mode===frail&&s.units[r.targets[0]]===u&&live(s,r));
 if(!row)return null;
 const totals=new Map();
 for(const d of parts)totals.set(d.type,(totals.get(d.type)??0)+d.sum);
 const types=[...totals].filter(([,sum])=>sum>=(half?2:1)).map(([type])=>type);
 if(!types.length)return null;
 // No rule selects between damage types with different defences.
 if(types.length>1)check(types.every(t=>!u.resist?.includes(t)&&!u.immune?.includes(t)&&!u.vulnerable?.includes(t))&&
    !Object.keys(s.seats).some(k=>s.units[k]===u)&&!s.school.rows.some(r=>r.mode!==frail&&r.targets.some(t=>s.units[t]===u)));
 return {type:types[0],sum:row.amount};
}
function prepare(ctx,s,o,p){
 const A=require('./n184-avatar.cjs'),{X}=A,k=o.actor,m=p.mode,e=p.info.effect;
 fields(o,['actor','verified','allowed','event','revision','kind','id','mode','cost','target','targetApproved','visible','clear','rangeApproved'],
    ['recovery','recoveryAllowed','replacing','dice']);
 const [t]=A.targets(ctx,s,o,p,false),v=s.units[t];
 check(s.school.physical&&p.concentration&&X.active(s,t)&&!X.has(s,t,m)&&!v.native&&!v.concentration&&!v.controller);
 if(m!==frail)check(s.seats[t]&&point(v.position)&&!s.seats[t].trail&&!s.seats[t].spiritWard);
 if(m===pride){
   const start=s.entries.findLast(r=>ctx.offers[r.command.offer].kind==='start');
   check(start&&ctx.offers[start.command.offer].combat===true);
 }
 if(m===thorns)check(!X.ally(s,k,t)&&integer(v.ac,1,100)&&require('./effects.cjs').allowedAttack(s,k,t)&&
   !X.has(s,t,'ogre-form')&&!X.has(s,t,'there-and-back-again'));
 return {choice:{...(m===frail?{perHit:e.additionalDamageTaken}:m===pride?{perTurn:1}:{stepFeet:5})},run(draw){
   if(m===frail){A.record(s,k,p,[t],{amount:e.additionalDamageTaken});return {additional:e.additionalDamageTaken}}
   if(m===pride){A.record(s,k,p,[t],{damage:e.damage});return {affected:1}}
   const hit=X.roll(s,k,{kind:'attack',spell:true,ranged:true,disadvantage:Number(X.near(s,k,t,5)),
      dc:require('./n188-body.cjs').body(s,t).ac,mod:s.seats[k].attack},t,ctx.P,draw);
   if(!hit.passes){ctx.end(s,k);return {hit}}
   const d=e.damage,roll=R.dice(draw,d.sides,d.count,0,hit.crit);
   const damage=X.harm(s,k,t,d.type,roll.sum,false,draw,ctx.checkFocus);
   if(v.hp)A.record(s,k,p,[t],{damage:e.everyFiveFeet.damage});else ctx.end(s,k);
   return {hit,roll,...damage};
 }};
}
function watch(s){
 return s.school.rows.filter(r=>(r.mode===pride||r.mode===thorns)&&live(s,r)).map(r=>{
   const t=r.targets[0],u=s.units[t];
   return {r,t,place:u.place,origin:pos(u.position),acted:s.seats[t].used.includes('action')};
 });
}
function pulse(ctx,s,r,t,draw){
 const d=r.damage,roll=R.dice(draw,d.sides,d.count);
 return {roll,...require('./n184-effects.cjs').harm(s,r.owner,t,d.type,roll.sum,false,draw,ctx.checkFocus)};
}
function step(ctx,s,k,move,draw){
 const r=s.school.rows.find(r=>r.mode===thorns&&r.targets[0]===k&&live(s,r));
 if(!r)return;
 const u=s.units[k],room=ctx.layout.rooms.find(r=>r.id===u.place);
 check(!move.iceSave&&move.cost===move.points.length*5);
 move.briars=[];
 for(const [i,p] of move.points.entries()){
   check(room.links.some(l=>same(l.from,u.position)&&same(l.to,p)&&l.feet===5&&l.walk&&!l.interrupt));
   u.position=p;move.briars.push(pulse(ctx,s,r,k,draw));
   if(!u.hp){move.points=move.points.slice(0,i+1);move.cost=move.points.length*5;break}
 }
}
function finish(ctx,s,o,prior,receipt,draw){
 for(const {r,t,place,origin,acted} of prior){
   if(!live(s,r))continue;
   const u=s.units[t],changed=u.place!==place||!same(origin,u.position);
   if(r.mode===thorns){
     // Other writers may relocate a creature without traversing the path.
     // Do not convert an unexplained relocation into free movement.
     if(changed)check(o.kind==='school-step'&&o.actor===t&&receipt.move?.briars?.length);
   }else if(o.kind==='rest'||o.kind==='arrived'||o.kind==='start'&&o.combat!==true||o.kind==='end'&&o.combatEnded===true){
     ctx.end(s,r.owner);
   }else if(s.active===t&&o.actor===t&&o.kind!=='start'&&r.triggered!==s.serial){
     if(changed&&['school-step','school-traverse','nomad-step'].includes(o.kind)||
        changed&&receipt.quote?.timing==='movement')r.moved=s.serial;
     if(!acted&&s.seats[t].used.includes('action'))r.acted=s.serial;
     if(r.acted===s.serial&&r.moved===s.serial&&u.hp){
       r.triggered=s.serial;receipt.hubris=pulse(ctx,s,r,t,draw);
     }
   }
 }
 s.school.rows=s.school.rows.filter(r=>!modes.includes(r.mode)||live(s,r));
}
module.exports={modes,prepare,extra,watch,step,finish};
