'use strict';
const {check,key,fields}=require('../rules-expansion/record.cjs'),R=require('../spell-engine/rolls.cjs');
const A=require('./n188-immortal.cjs'),B=require('./n188-body.cjs'),{X}=A;
function equip(ctx,s,o){
 const k=o.actor,a=s.seats[k],p=ctx.learned(s,k).profile;
 check(!s.active&&o.accepted===true&&o.allowed===true&&X.active(s,k)&&!a.arsenal&&!a.knives&&!p.equipment.shield&&
  !s.units[k].handsOccupied&&!B.get(s,k,'exp-psychic-bond')&&!s.talentEffects?.some(r=>r.owner===k&&r.id==='blade-meld'));
 const held=p.equipment.inventory.find(i=>i.type==='crossbow'&&i.id===o.item&&i.owner===k);
 check(held&&p.equipment.ammoMax.bolts>0&&typeof o.equip==='boolean'&&o.equip!==!!a.bow?.held);
 if(!o.equip)check(!B.get(s,k,'faithful-archer'));
 a.bow??={bolts:p.equipment.ammoMax.bolts,item:held.id};
 a.bow.held=o.equip;return {held:o.equip,remaining:a.bow.bolts};
}
function prepare(ctx,s,o,p){
 const k=o.actor,a=s.seats[k],m=p.mode;
 fields(o,['actor','kind','revision','id','mode','cost','allowed','verified','targetApproved','target'],
  ['event','replacing','recovery','dice',...(m==='seeking-missile'?['source']:[])]);
 check(a.bow?.held&&o.targetApproved===true&&!s.units[k].handsOccupied);
 if(m==='seeking-missile'){
   const miss=a.miss;
   check(miss&&X.available(s,k)&&miss.target===o.target&&o.source===miss.revision&&s.revision===o.source+1&&
     X.seeing(s,ctx.P,k,o.target,80));
   return {choice:{reroll:true},run:draw=>shot(ctx,s,k,o.target,miss.disadvantage,draw,true)};
 }
 check(a.bow.item===o.target&&a.bow.bolts>0);
 return {choice:{bolts:a.bow.bolts},run(){
   A.record(s,k,p,[k],{item:o.target});return {equipped:true};
 }};
}
function shot(ctx,s,k,t,disadvantage,draw,retry=false){
 const a=s.seats[k],p=ctx.learned(s,k).profile,v=s.units[t];
 check(a.bow?.held&&X.active(s,k)&&!s.units[k].handsOccupied&&key(t)&&v?.hp&&!v.dead&&!v.native&&!v.controller&&
   !X.ally(s,k,t)&&X.seeing(s,ctx.P,k,t,80)&&!X.near(s,k,t,5)&&
   !v.nonmagicalResist&&!v.concentration&&!s.seats[t]?.spiritWard&&Number.isInteger(v.ac)&&
   !s.talentEffects?.some(r=>r.id==='mystic-charm'&&r.target===k&&r.owner===t)&&
   !B.rows(s,k).some(r=>r.mode==='charming-presence'&&r.owner===t)&&require('./effects.cjs').allowedAttack(s,k,t));
 if(!retry){check(a.bow.bolts>0);a.bow.bolts--}
 delete a.miss;
 const hit=X.roll(s,k,{kind:'attack',ranged:true,mod:p.mods.dex+p.proficiency,dc:B.body(s,t).ac,
  disadvantage:Number(disadvantage)},t,ctx.P,draw);
 const result={hit,remaining:a.bow.bolts};
 if(!hit.passes){if(!retry)a.miss={target:t,revision:s.revision,disadvantage};return result}
 const roll=result.roll=R.dice(draw,8,1,p.mods.dex,hit.crit),entries=[{type:'piercing',sum:roll.sum}];
 const dart=B.get(s,k,'speed-dart');
 if(dart){
   result.dart=R.dice(draw,10,dart.cost,0,hit.crit);
   entries.push({type:'psychic',sum:result.dart.sum});s.school.rows=s.school.rows.filter(r=>r!==dart);
 }
 result.damage=B.hurt(s,t,entries);const con=ctx.checkFocus(s,t,result.damage,draw);if(con)result.concentration=con;
 return result;
}
function fire(ctx,s,o,draw){
 const k=o.actor,a=s.seats[k];
 check(s.active===k&&o.allowed===true&&o.attackApproved===true&&typeof o.disadvantage==='boolean');
 if(o.free===true){
   check(B.get(s,k,'faithful-archer')&&s.entries.at(-1)?.command.actor===k&&a.archerStart===s.revision);
   delete a.archerStart;
 }else{check(o.ordinary===true&&!a.used.includes('action'));a.used.push('action')}
 return shot(ctx,s,k,o.target,o.disadvantage,draw);
}
module.exports={equip,prepare,fire};
