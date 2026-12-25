'use strict';
// Consume an exact verified movement decision in this turn. A price, line of
// sight or ordinary walk edge can never supply a missing trajectory.
const {check,fields,integer}=require('../rules-expansion/record.cjs');
const {X}=require('./n184-avatar.cjs'),{point,same,pos}=require('./n147-footprint.cjs');
const B=require('./n188-body.cjs'),G=require('../spell-world/geometry.cjs');
function prepare(ctx,s,o,p){
 fields(o,['actor','revision','verified','allowed','event','kind','id','mode','cost','path','pathApproved','movementPaid'],
   ['recovery','recoveryAllowed','dice']);
 const k=o.actor,u=s.units[k],a=s.seats[k],start=u.position,jump=p.mode==='mighty-leap';
 const travel=jump?'jump':'fly',limit=p.info.effect[travel];
 check(o.kind==='power'&&o.event===false&&o.pathApproved===true&&o.movementPaid===true&&p.kind==='discipline'&&
    p.timing==='movement'&&p.id===(jump?'brute-force':'mastery-of-air')&&integer(limit,1,100)&&
    p.mode===(jump?'mighty-leap':'wind-step')&&X.active(s,k)&&s.active===k&&point(start)&&same(start,s.school.origin)&&
    !s.school.moved.includes(k)&&s.school.relocated!==k&&!a.trail&&!u.prone&&!u.airborne&&!u.underwater&&
    !u.blinded&&u.canSee!==false&&!u.grappled&&!u.restrained&&!u.paralyzed&&!u.stunned&&!u.immobilized&&
    !u.controller&&!u.native&&!u.suspended&&!u.anchored&&!u.immovable&&!u.mounted);
 check(!['ogre-form','eye-of-horror','exp-lassitude','there-and-back-again','grasp','frozen-rain',
    'exp-density-shift','overwhelming-fury','dolorous-mind','daze','ego-whip','id-insinuation'].some(m=>B.get(s,k,m)));
 check(!s.school.rows.some(r=>r.mode==='unsettling-aura'||r.mode==='ice-sheet'&&r.place===u.place));
 check(!Object.keys(s.seats).some(t=>!X.ally(s,k,t)&&X.focus(s,t)==='crown-of-disgust'));
 const room=ctx.layout.rooms.find(r=>r.id===u.place);
 const ground=c=>room.cells.some(x=>same(x.position,c)&&x.open===true&&x.ground===true&&!x.hazard&&!x.passage);
 check(room&&ground(start)&&Array.isArray(o.path)&&integer(o.path.length,1,limit/5));
 const foot=ctx.P.footprint(s,k,limit);
 check(foot);
 const view=room.views.find(v=>v.actor===k&&v.revision===s.revision&&same(v.from,start));
 const w=view?.motion;
 check(w?.approved===true&&w.mode===p.mode&&w.actor===k&&w.serial===s.serial&&w.place===u.place&&
   w.revision===s.revision&&w.safeArrival===true&&w.uninterrupted===true&&same(w.from,start)&&
   Array.isArray(w.path)&&w.path.length===o.path.length&&integer(w.remaining,5,X.speed(s,k)));
 const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links});
 const path=[];let from=start,feet=0,direction;
 for(const [i,c] of o.path.entries()){
   fields(c,['q','r'],['z']);
   check(point(c)&&same(w.path[i],c)&&(c.z??0)===(start.z??0)&&foot.empty.some(x=>same(x,c))&&
      !path.some(x=>same(x,c))&&!same(start,c)&&!room.cells.some(x=>same(x.position,c)&&(x.hazard||x.passage)));
   check(graph.edge(from,c)?.feet===5);
   const edge=room.links.find(link=>same(link.from,from)&&same(link.to,c));
   check(edge?.travel===travel&&edge.approved===true&&edge.feet===5&&!edge.blocked&&!edge.interrupt);
   const dir=[c.q-from.q,c.r-from.r].join(',');
   if(jump)check(!direction||dir===direction);
   direction=dir;feet+=edge.feet;path.push(pos(c));from=c;
 }
 check(ground(from)&&same(w.landing,from)&&feet===w.feet&&feet<=limit&&feet<=w.remaining);
 const choice={travel,limit,feet,origin:pos(start),path,landing:pos(from)};
 return {choice,run(){
   s.school.moved.push(k);u.position=pos(from);
   return {move:choice};
 }};
}
module.exports={prepare};
