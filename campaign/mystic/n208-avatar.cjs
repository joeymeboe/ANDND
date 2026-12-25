'use strict';
const {fields,check,key}=require('../rules-expansion/record.cjs');
const X=require('./n184-effects.cjs'),R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const {point,same,pos}=require('./n147-footprint.cjs');

// The affected actor owns the path and reaction. The caster cannot pick a
// preferred opponent or learn about a tie between concealed creatures.
function fury(ctx,s,o,p){
 fields(o,['actor','kind','revision','verified','allowed','id','mode','cost','target','targetApproved','clear','visible',
    'complete','pathApproved','uninterrupted','path'],['event','dice','recovery','recoveryAllowed']);
 const A=require('./n184-avatar.cjs'),[t]=A.targets(ctx,s,o,p,false),k=o.actor,u=s.units[t],e=p.info.effect;
 check(o.complete===true&&o.pathApproved===true&&o.uninterrupted===true&&X.available(s,t)&&!s.seats[t].trail&&
   !u.prone&&!u.restrained&&!u.grappled&&!u.stunned&&!u.paralyzed&&!u.anchored&&!u.immovable&&!u.airborne&&
   !u.mounted&&key(u.side)&&point(u.position)&&!X.rows(s,t).some(r=>['ogre-form','exp-lassitude','there-and-back-again',
    'overwhelming-fury','ego-whip','id-insinuation','eye-of-horror','visions-of-despair','grasp','frozen-rain'].includes(r.mode)));
 const foes=[];
 for(const [id,v] of Object.entries(s.units)){
   if(id===t||v.place!==u.place||v.dead||!v.hp||v.kind==='object')continue;
   check(key(v.side)&&point(v.position));
   if(X.ally(s,t,id))continue;
   check(X.seeing(s,ctx.P,t,id)&&X.seeing(s,ctx.P,k,id));
   foes.push({id,feet:G.distance(u.position,v.position)});
 }
 foes.sort((a,b)=>a.feet-b.feet);
 check(foes.length&&foes[0].feet!==foes[1]?.feet);
 const enemy=s.units[foes[0].id],speed=X.speed(s,t);
 check((u.position.z??0)===(enemy.position.z??0)&&speed>0&&speed%5===0);
 const move=X.path(s,t,o.path,speed,ctx.layout,ctx.P,true);
 const room=ctx.layout.rooms.find(r=>r.id===u.place),view=ctx.P.footprint(s,k,10000);
 const last=move.points.at(-1);
 check(!move.iceSave&&view&&move.points.every(c=>view.cells.some(v=>same(c,v))&&
   room.cells.some(x=>x.open&&same(x.position,c)&&x.ground===true&&!x.hazard&&!x.passage))&&
   move.cost===move.points.length*5&&(move.cost===speed||G.distance(last,enemy.position)===5)&&
   move.points.every((c,i)=>G.distance(c,enemy.position)===foes[0].feet-5*(i+1)));
 return {choice:{move},run(draw){
   const save=X.immune(s,t,e.autoSaveIfImmune)?{automatic:true,passes:true}:A.saving(ctx,s,k,t,e.save,draw);
   if(save.passes)return {save};
   const d=e.damage,roll=R.dice(draw,d.sides,d.count);
   const result={save,roll,...X.harm(s,k,t,d.type,roll.sum,false,draw,ctx.checkFocus)};
   if(X.active(s,t)){
     s.seats[t].used.push('reaction');
     u.position=pos(last);result.move=move;
   }
   return result;
 }};
}
// Capture the caster’s verified sight before damage. Evaluate against the
// same live effect and unchanged endpoints after every writer has settled.
function watch(ctx,s){
 const snapshots=[];
 for(const r of s.school.rows){
   if(r.mode!=='aura-of-victory'||s.seats[r.owner]?.concentration?.school!==r.link)continue;
   const k=r.owner,u=s.units[k];
   if(!X.active(s,k)||!point(u.position)||!key(u.side))continue;
   const foes=[];
   for(const [t,v] of Object.entries(s.units)){
     if(!v.hp||v.dead||v.kind==='object'||!key(v.side)||X.ally(s,k,t)||!point(v.position)||v.place!==u.place)continue;
     if(X.seeing(s,ctx.P,k,t))foes.push({t,position:pos(v.position)});
   }
   if(foes.length)snapshots.push({k,link:r.link,place:u.place,from:pos(u.position),foes,temp:r.cost*2});
 }
 return snapshots;
}
function award(s,snapshots,receipt){
 for(const {k,link,place,from,foes,temp} of snapshots){
   if(!X.active(s,k)||s.seats[k]?.concentration?.school!==link||s.units[k].place!==place||
      !same(from,s.units[k].position)||!s.school.rows.some(r=>r.owner===k&&r.link===link&&r.mode==='aura-of-victory'))continue;
   const fell=foes.some(({t,position})=>{
     const v=s.units[t];
     return v?.hp===0&&v.place===place&&same(position,v.position)&&!X.ally(s,k,t);
   });
   if(!fell)continue;
   const allies=[];
   for(const t of Object.keys(s.seats)){
     const v=s.units[t];
     if(!X.active(s,t)||!X.ally(s,k,t)||!X.near(s,k,t,30)||(v.temp??0)>=temp)continue;
     v.temp=temp;allies.push(t);
   }
   if(allies.length)(receipt.victory??=[]).push({actor:k,allies,temp});
 }
}
module.exports={fury,watch,award};
