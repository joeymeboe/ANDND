'use strict';
const {check,key,integer}=require('../rules-expansion/record.cjs');
const {same,point,pos}=require('./n147-footprint.cjs');
const X=require('./n184-effects.cjs'),R=require('../spell-engine/rolls.cjs');
const mode='exp-mark-of-dishonor',stop='dishonor-stop';
function prepare(ctx,s,o,p,t){
 const A=require('./n184-avatar.cjs'),k=o.actor,u=s.units[t],e=p.info.effect;
 check(p.id==='exp-crown-of-regret'&&p.cost===3&&p.timing==='bonus'&&!p.concentration&&
   p.info.duration===60&&e.save==='cha'&&e.trigger==='target-ally-drops-to-zero'&&e.speed===0&&
   e.speedTurns===1&&o.event===false&&key(u.side)&&point(u.position)&&!u.concentration&&
   !s.seats[t]?.spiritWard&&!s.school.rows.some(r=>r.mode===mode));
 return {choice:{count:1,seconds:p.info.duration},run(draw){
   const save=A.saving(ctx,s,k,t,e.save,draw);
   if(save.passes)return {save};
   const r=A.record(s,k,p,[t],{damage:e.damage});
   return {save,until:r.until};
 }};
}
// Only a local transition may trigger damage. No submitted ally list,
// reported knockout, removal, already-fallen unit or inferred allegiance.
function watch(ctx,s){
 const r=s.school.rows.find(x=>x.mode===mode&&x.until>s.clock);
 if(!r)return null;
 const t=r.targets[0],u=s.units[t];
 if(!u?.hp||u.dead||!point(u.position)||!key(u.side))return null;
 const allies=[];
 for(const [id,v] of Object.entries(s.units)){
   if(id===t||v.kind==='object'||v.dead||!integer(v.hp,1,v.maxHp)||!X.ally(s,t,id)||
      v.place!==u.place||v.native||v.controller||!point(v.position))continue;
   // Use a single pre-event view for both subjects. An outside or hidden
   // combatant cannot become a source of information through this effect.
   if(![r.owner,t].some(k=>s.seats[k]&&X.active(s,k)&&s.units[k].place===u.place&&
       X.seeing(s,ctx.P,k,t)&&X.seeing(s,ctx.P,k,id)))continue;
   allies.push({id,position:pos(v.position)});
 }
 return {r,t,allies,place:u.place,side:u.side,active:s.active,position:pos(u.position)};
}
function finish(ctx,s,o,before,receipt,draw){
 const {r,t,allies,place,side,active,position}=before,u=s.units[t];
 if(!s.school.rows.includes(r)||r.until<=s.clock||!u?.hp||u.dead||
    u.place!==place||u.side!==side||!same(position,u.position))return;
 const falls=allies.filter(({id,position})=>{
   const v=s.units[id];
   return v?.hp===0&&v.place===place&&v.side===side&&same(v.position,position);
 });
 for(const fall of falls){
   if(!u.hp)break;
   const d=r.damage,roll=R.dice(draw,d.sides,d.count);
   const hit=X.harm(s,r.owner,t,d.type,roll.sum,false,draw,ctx.checkFocus);
   const current=active===t||s.active===t;
   (receipt.dishonor??=[]).push({target:t,ally:fall.id,roll,...hit,current});
   // The school finish hook runs before this observer. If the loss was
   // at the end of this target's turn there is no remaining movement.
   if(o.kind==='end'&&o.actor===t||X.has(s,t,stop))continue;
   s.school.rows.push({mode:stop,owner:r.owner,targets:[t],serial:s.serial,duration:'marked-turn-end'});
 }
}
module.exports={mode,prepare,watch,finish};
