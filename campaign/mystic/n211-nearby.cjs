'use strict';
const {fields,check,key,integer}=require('../rules-expansion/record.cjs');
const {point,same}=require('./n147-footprint.cjs'),X=require('./n184-effects.cjs');
const R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const visions='visions-of-disgust',song='exp-singing-weapon';
const names=['actor','verified','allowed','kind','revision','id','mode','cost','targetApproved','visible','clear'];
// Host-only roster at the trigger, never the population at cast time.
// A complete census must include friends and the owner if in range.
function nearby(ctx,s,k,center,mode,radius){
 const u=s.units[center],room=ctx.layout.rooms.find(r=>r.id===u.place);
 check(room&&point(u.position));
 const rows=(room.census??[]).filter(r=>r.revision===s.revision&&r.actor===k&&r.center===center&&r.mode===mode);
 const w=rows[0];
 check(rows.length===1&&w.serial===s.serial&&w.approved===true&&w.complete===true&&w.clear===true&&
   same(w.from,u.position)&&w.radius===radius&&Array.isArray(w.ids)&&integer(w.ids.length,0,64)&&
   new Set(w.ids).size===w.ids.length&&room.cells.some(c=>c.open&&same(c.position,u.position)));
 const cells=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]}).burst(u.position,radius);
 const ids=[];
 for(const [t,v] of Object.entries(s.units)){
   if(v.place!==u.place||t===center||v.kind==='object'||v.dead||!v.hp)continue;
   check(point(v.position));
   if(G.distance(u.position,v.position)>radius)continue;
   check(key(t)&&cells.some(c=>same(c,v.position))&&room.cells.some(c=>c.open&&same(c.position,v.position))&&
      w.ids.includes(t));
   ids.push(t);
 }
 check(w.ids.length===ids.length);
 return ids;
}
function burst(ctx,s,k,targets,d,draw){
 if(!targets.length)return {count:0};
 const roll=R.dice(draw,d.sides,d.count);
 const impacts=targets.map(t=>X.harm(s,k,t,d.type,roll.sum,false,draw,ctx.checkFocus));
 return {roll,impacts,count:targets.length};
}
function prepare(ctx,s,o,p){
 const k=o.actor,e=p.info.effect;
 if(p.mode===song){
   fields(o,[...names,'target','rangeApproved'],['event','replacing','dice','recovery','recoveryAllowed']);
   const A=require('./n184-avatar.cjs'),[t]=A.targets(ctx,s,o,p,false);
   check(s.school.physical&&s.seats[t]&&X.active(s,t)&&X.ally(s,k,t)&&key(s.units[t].side)&&
     !X.has(s,t,song)&&!s.seats[t].arsenal&&!s.seats[t].knives);
   const item=require('./n188-body.cjs').held(ctx,s,t);
   return {choice:{recipient:t,item:item.type},run(){
     A.record(s,k,p,[t],{damage:e.damage,radius:e.enemiesWithinTarget});return {affected:1};
   }};
 }
 fields(o,[...names,'sourceRevision','targets'],['event','dice']);
 const last=s.entries.at(-1),prior=ctx.offers[last?.command.offer];
 check(p.mode==='acid-spray'&&X.available(s,k)&&o.sourceRevision===s.revision-1&&prior?.kind==='damage'&&
   prior.event===true&&prior.target===k&&prior.revision===o.sourceRevision&&prior.singleSource===true&&
   e.whenDamage.includes(prior.type)&&last.result.damage?.damage>0&&o.visible===true&&o.clear===true&&o.targetApproved===true);
 const ids=nearby(ctx,s,k,k,p.mode,p.info.target.range);
 check(ids.length&&Array.isArray(o.targets)&&ids.length===o.targets.length&&ids.every(t=>o.targets.includes(t)&&
   X.seeing(s,ctx.P,k,t,5)&&!s.units[t].native&&!s.units[t].controller&&!s.units[t].concentration));
 return {choice:{sourceRevision:o.sourceRevision,count:ids.length},run:draw=>burst(ctx,s,k,o.targets,e.damage,draw)};
}
function finish(ctx,s,o,receipt,draw){
 const k=o.actor,r=receipt.result??receipt,rows=X.rows(s,k).filter(x=>s.seats[x.owner]?.concentration?.school===x.link&&x.until>s.clock);
 if(o.kind==='end'){
   const effects=rows.filter(x=>x.mode===visions);
   if(!effects.length||!s.units[k].hp)return;
   check(effects.length===1);
   const effect=effects[0],owner=effect.owner;
   const tick=require('../character-build/mystic/powers.cjs').preview(ctx.learned(s,owner),
     {id:'crown-of-disgust',mode:visions,cost:effect.cost}).info.effect.tick;
   const count=nearby(ctx,s,owner,k,visions,tick.perCreatureWithin).length;
   const out=receipt.disgust={count};
   if(!count)return;
   out.roll=R.dice(draw,tick.damage.sides,count*tick.damage.count);
   Object.assign(out,X.harm(s,owner,k,tick.damage.type,out.roll.sum,false,draw,ctx.checkFocus));
   return;
 }
 const aura=rows.find(x=>x.mode===song);
 if(!aura)return;
 const weapon=['school-attack','school-throw','school-shot','school-answer'].includes(o.kind)||
   o.kind==='power'&&['seeking-missile','animate-weapon'].includes(o.mode);
 if(!weapon||!r.hit?.passes||!r.damage||!r.weapon&&['school-attack','school-throw','school-answer'].includes(o.kind))return;
 const t=o.against??o.target,v=s.units[t];
 check(v&&key(v.side)&&!X.ally(s,k,t)&&X.ally(s,aura.owner,k)&&!X.has(s,k,'ethereal-weapon'));
 const ids=nearby(ctx,s,k,t,song,aura.radius);
 check(ids.every(i=>key(s.units[i].side)));
 const victims=ids.filter(i=>!X.ally(s,k,i));
 if(v.hp&&!v.dead)victims.unshift(t);
 receipt.song=burst(ctx,s,k,victims,aura.damage,draw);
}
module.exports={prepare,finish};
