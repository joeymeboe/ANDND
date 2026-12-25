'use strict';
// A surveyed temporary staircase never adds walk edges to the room. Only
// supported landings may be occupied between commands, even at expiry.
const {check,fields,integer}=require('../rules-expansion/record.cjs');
const {X,record}=require('./n184-avatar.cjs');
const {same,point,pos}=require('./n147-footprint.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const mode='cloud-steps';
const z=p=>p.z??0;
const exact=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((p,i)=>same(p,b[i]));
const ground=(room,p)=>room.cells.some(c=>same(c.position,p)&&c.open&&c.ground===true&&!c.hazard&&!c.passage);
function survey(ctx,s,k){
 const u=s.units[k],room=ctx.layout.rooms.find(r=>r.id===u.place);
 const foot=ctx.P.footprint(s,k,10000);
 check(room&&foot&&X.active(s,k)&&!u.blinded&&u.canSee!==false);
 const view=room.views.find(v=>v.actor===k&&v.revision===s.revision&&same(v.from,u.position));
 return {room,foot,view};
}
function clear(s,room,base,height,ignore){
 const inside=p=>base.some(b=>b.q===p.q&&b.r===p.r&&z(p)>=z(b)&&z(p)<=z(b)+height/5);
 check(!room.cells.some(c=>inside(c.position)&&z(c.position)>z(base[0])));
 check(!Object.values(s.units).some(u=>u.place===room.id&&(!point(u.position)||inside(u.position))));
 check(!s.school.rows.some(r=>r!==ignore&&r.place===room.id&&r.cells?.some(inside)));
 check(!s.talentEffects?.some(r=>r.place===room.id&&r.id==='mystic-hand'&&
   base.some(b=>b.q===r.top.q&&b.r===r.top.r&&z(b)<=z(r.top)&&z(b)+height/5>=z(r.landing))));
}
function prepare(ctx,s,o,p){
 fields(o,['actor','revision','kind','id','mode','cost','verified','event','allowed','corner','targetApproved'],
  ['replacing','recovery','recoveryAllowed','dice']);
 const k=o.actor,from=s.units[k].position,b=o.corner,{effect,target,duration}=p.info;
 fields(b,['q','r'],['z']);
 check(p.id==='mastery-of-weather'&&p.kind==='discipline'&&p.mode===mode&&p.timing==='action'&&
   p.concentration&&duration===600&&target.kind==='square'&&target.side===10&&
   effect.stairs==='solid-translucent-spiral'&&integer(p.cost,1,5)&&effect.height===20*p.cost&&
   o.targetApproved===true&&o.event===false&&point(b)&&point(from)&&z(from)===z(b)&&distance(from,b)===5);
 const {room,view,foot}=survey(ctx,s,k),w=view.cloudSteps;
 const base=[[0,0],[1,0],[1,1],[0,1]].map(([q,r])=>({q:b.q+q,r:b.r+r,z:z(b)}));
 check(ground(room,from)&&base.every(c=>ground(room,c)&&foot.empty.some(x=>same(x,c))));
 clear(s,room,base,effect.height);
 // The spiral is a supported layout, never a substitute for an approved
 // placement. All treads must agree with the current construction witness.
 const steps=Array.from({length:effect.height/5+1},(_,i)=>({...base[i%4],z:z(b)+i}));
 check(w?.approved===true&&w.clear===true&&w.rangeApproved===true&&w.height===effect.height&&
   same(w.corner,b)&&exact(w.steps,steps));
 const choice={corner:pos(b),side:target.side,height:effect.height,stairs:effect.stairs};
 return {choice,run(){
   const row=record(s,k,p,[],{place:room.id,cells:base,steps,height:effect.height});
   return {...choice,link:row.link,until:row.until};
 }};
}
function move(ctx,s,o){
 fields(o,['actor','revision','verified','event','kind','allowed','ordinary','movementPaid','pathApproved','stairs','path']);
 const k=o.actor,u=s.units[k],a=s.seats[k],from=u.position,b=s.school;
 check(o.event===true&&a&&s.active===k&&o.allowed===true&&o.ordinary===true&&o.movementPaid===true&&
   o.pathApproved===true&&integer(o.stairs,0,s.revision-1)&&!b.moved.includes(k)&&same(b.origin,from)&&
   b.relocated!==k&&!a.trail&&!u.prone&&!u.airborne&&!u.underwater&&!u.grappled&&!u.restrained&&
   !u.paralyzed&&!u.stunned&&!u.immobilized&&!u.controller&&!u.native&&!u.suspended&&!u.anchored&&!u.immovable&&!u.mounted);
 check(!['eye-of-horror','there-and-back-again','exp-density-shift','exp-thorny-briars'].some(m=>X.has(s,k,m)));
 check(!b.rows.some(r=>r.mode==='unsettling-aura'||r.mode==='ice-sheet'&&r.place===u.place));
 check(!Object.keys(s.seats).some(t=>!X.ally(s,k,t)&&X.focus(s,t)==='crown-of-disgust'));
 const row=b.rows.find(r=>r.mode===mode&&r.link===o.stairs&&r.place===u.place);
 check(row&&row.until>s.clock&&s.seats[row.owner].concentration?.school===row.link);
 const {room,view,foot}=survey(ctx,s,k),w=view.motion;
 clear(s,room,row.cells,row.height,row);
 check(w?.approved===true&&w.mode===mode&&w.link===row.link&&w.serial===s.serial&&
   w.safeArrival===true&&w.uninterrupted===true&&w.clear===true&&same(w.from,from)&&
   integer(w.remaining,5,X.speed(s,k))&&Array.isArray(o.path)&&integer(o.path.length,3,row.steps.length+1));
 const to=o.path.at(-1),i=z(from)-z(row.steps[0]),j=z(to)-z(row.steps[0]);
 check(i!==j&&integer(i,0,row.steps.length-1)&&integer(j,0,row.steps.length-1)&&
   ground(room,from)&&ground(room,to)&&foot.empty.some(p=>same(p,to))&&same(w.landing,to));
 const points=row.steps.slice(Math.min(i,j),Math.max(i,j)+1);
 if(i>j)points.reverse();
 check(distance(from,points[0])===5&&distance(points.at(-1),to)===5);
 points.push(pos(to));
 const cost=points.length*5;
 check(exact(o.path,points)&&exact(w.path,points)&&w.feet===cost&&cost<=w.remaining);
 u.position=pos(to);b.moved.push(k);
 return {move:{points,cost,stairs:row.link}};
}
module.exports={modes:[mode],prepare,move};
