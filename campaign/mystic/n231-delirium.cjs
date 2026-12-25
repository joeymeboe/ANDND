'use strict';
const {check}=require('../rules-expansion/record.cjs');
const X=require('./n184-effects.cjs');
const mode='exp-delirium';
function prepare(ctx,s,o,p,t){
 const k=o.actor,u=s.units[t],e=p.info.effect,A=require('./n184-avatar.cjs');
 check(p.id==='exp-mantle-of-insanity'&&p.timing==='action'&&p.cost===2&&p.concentration&&
   p.info.duration===60&&e.save==='cha'&&e.canStand===false&&e.advantageOnRepeat==='on-damage'&&
   X.active(s,t)&&!u.concentration&&!u.airborne&&!u.mounted&&!u.suspended&&
   !X.has(s,t,mode)&&e.conditions.every(c=>!X.immune(s,t,c)));
 return {choice:{count:1,seconds:p.info.duration},run(draw){
   const dc=s.seats[k].dc,save=A.saving(ctx,s,k,t,e.save,draw,dc);
   if(save.passes){ctx.end(s,k);return {save}}
   const row=A.record(s,k,p,[t],{dc,stat:e.save,otherIncapacity:false});
   u.prone=true;u.incapacitated=true;
   return {save,until:row.until};
 }};
}
// Retain the prior row even if the ordinary concentration sweep unlinks it.
// Keep independent incapacity and leave standing to the movement owner.
function watch(s){
 return s.school.rows.filter(r=>r.mode===mode).map(r=>{
   const t=r.targets[0],u=s.units[t];
   return {r,t,hp:u.hp,temp:u.temp??0};
 });
}
function hit(s,u,packet){
 if(!packet?.damage)return;
 for(const r of s.school.rows)if(r.mode===mode&&s.units[r.targets[0]]===u)
   r.hits=(r.hits??0)+1;
}
function finish(ctx,s,o,prior,receipt,draw){
 for(const {r,t,hp,temp} of prior){
   const u=s.units[t],a=s.seats[r.owner],hits=r.hits??0;
   delete r.hits;
   if(o.kind==='incapacity'&&o.actor===t)r.otherIncapacity=o.value;
   let live=a.concentration?.school===r.link&&s.school.rows.includes(r)&&r.until>s.clock&&u.hp>0&&!u.dead;
   if(live){
     // A transfer or unrecognized HP writer cannot silently stand in for
     // damage. Ambiguous multi-hit sequencing needs individual commands.
     check(hits<=1&&(hits||u.hp>=hp&&(u.temp??0)>=temp));
     const save=damage=>{
       const roll=X.roll(s,t,{kind:'save',mod:u.saves[r.stat],dc:r.dc,advantage:Number(damage)},r.stat,ctx.P,draw);
       (receipt.delirium??=[]).push({target:t,reason:damage?'on-damage':'target-turn-end',roll});
       if(roll.passes)live=false;
     };
     if(hits)save(true);
     if(live&&o.kind==='end'&&o.actor===t)save(false);
   }
   if(!live){
     if(a.concentration?.school===r.link)ctx.end(s,r.owner);
     s.school.rows=s.school.rows.filter(x=>x!==r);
   }
   u.incapacitated=live||r.otherIncapacity;
 }
}
module.exports={mode,prepare,watch,hit,finish};
