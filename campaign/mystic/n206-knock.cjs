'use strict';
const {fields,check,key}=require('../rules-expansion/record.cjs');
const {route}=require('../mystic10/n206-knock.cjs');
const {X,saving}=require('./n184-avatar.cjs'),{same}=require('./n147-footprint.cjs');
function prepare(ctx,s,o,p){
 fields(o,['actor','verified','revision','kind','allowed','event','target','targetApproved','sourceRevision','id','mode','cost','pathApproved'],['dice']);
 const k=o.actor,t=o.target,v=s.units[t],u=s.units[k],last=s.entries.at(-1);
 const trigger=ctx.offers[last?.command.offer],hit=last?.result;
 check(p.id==='brute-force'&&p.mode==='knock-back'&&p.timing==='reaction'&&p.info.effect.push===p.cost*10&&
    o.sourceRevision===s.revision-1&&o.event===false&&o.targetApproved===true&&o.pathApproved===true&&
    key(t)&&trigger?.kind==='school-attack'&&trigger.actor===k&&trigger.target===t&&trigger.revision===o.sourceRevision&&
    hit?.hit?.passes&&hit.weapon&&!hit.returned&&hit.damage&&s.active===k&&X.available(s,k)&&
    v?.hp&&!v.dead&&!v.native&&!v.controller&&!v.concentration&&!v.immovable&&!v.anchored&&!v.airborne&&!u.airborne&&
    !v.grappled&&!v.restrained&&!v.mounted&&Number.isSafeInteger(v.saves?.str)&&X.near(s,k,t,5)&&
    (v.position.z??0)===0&&(u.position.z??0)===0&&X.seeing(s,ctx.P,k,t,5));
 const foot=ctx.P.footprint(s,k,5+p.cost*10),room=ctx.layout.rooms.find(r=>r.id===u.place);
 const move=route(u.position,v.position,p.cost,(from,to)=>{
   const cell=room.cells.find(c=>same(c.position,to));
   if(!cell?.open||cell.ground!==true||cell.hazard||cell.passage||!foot.cells.some(c=>same(c,to))||
     !room.links.some(e=>same(e.from,from)&&same(e.to,to)&&e.walk&&e.forced===true&&e.feet===5&&!e.blocked))return;
   if(foot.empty.some(c=>same(c,to)))return 'open';
   const occupants=Object.entries(s.units).filter(([,x])=>x.place===u.place&&same(x.position,to));
   if(occupants.length===1&&foot.objects.includes(occupants[0][0])){
      const item=occupants[0][1];
      if(item.solid===true&&item.fixed===true&&!item.trapped&&!item.passage)return 'object';
   }
 });
 check(move);
 const {path,collision}=move;
 return {choice:{...move,sourceRevision:o.sourceRevision},run(draw){
   const save=saving(ctx,s,k,t,'str',draw),result={save};
   if(save.passes)return result;
   if(path.length){v.position=path.at(-1);ctx.nomad?.visit(s,t)}
   result.moved=path;
   if(collision){
     const d=p.info.effect.onObjectCollision.damage;
     result.roll=require('../spell-engine/rolls.cjs').dice(draw,d.sides,d.count);
     Object.assign(result,X.harm(s,k,t,d.type,result.roll.sum,false,draw,ctx.checkFocus));
   }
   return result;
 }};
}
module.exports={prepare};
