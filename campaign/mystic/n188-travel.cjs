'use strict';
const {check,integer,key,fields}=require('../rules-expansion/record.cjs');
const {same,pos,point,vacant}=require('./n147-footprint.cjs');
const G=require('../spell-world/geometry.cjs'),R=require('../spell-engine/rolls.cjs');
const A=require('./n188-immortal.cjs'),B=require('./n188-body.cjs'),{X}=A;
const modes=['nomadic-anchor','step-of-a-dozen-paces','defensive-step','there-and-back-again','transposition','baleful-transposition'];
function able(s,k){
 const u=s.units[k];
 check(key(k)&&u?.hp&&!u.dead&&!u.controller&&!u.native&&!u.noTeleport&&point(u.position)&&
   ['tiny','small','medium'].includes(B.body(s,k).size)&&!u.carriedBy&&!u.carryingCreature);
}
function arrive(ctx,s,k,p){
 const u=s.units[k];u.position=pos(p);ctx.nomad?.visit(s,k);
 if(s.active===k){
  s.school.relocated=k;
  if(X.focus(s,k)==='nomadic-step')s.school.stepBonus=k;
 }
}
function free(ctx,s,k,p,feet,anchored=false){
 const u=s.units[k],room=ctx.layout.rooms.find(r=>r.id===u.place);
 fields(p,['q','r'],['z']);
 check(room&&point(p)&&G.distance(u.position,p)<=feet&&!same(u.position,p)&&
   room.cells.some(c=>same(c.position,p)&&c.open&&c.teleport===true)&&vacant(s,u.place,p)&&
   !s.school.rows.some(r=>r.place===u.place&&r.cells?.some(c=>same(c,p)))&&
   !s.talentEffects?.some(r=>r.id==='mystic-hand'&&r.place===u.place&&r.top.q===p.q&&r.top.r===p.r));
 if(!anchored)check(!u.blinded&&u.canSee!==false&&ctx.P.footprint(s,k,feet)?.empty.some(c=>same(c,p)));
}
function prepare(ctx,s,o,p){
 const k=o.actor,u=s.units[k],m=p.mode,spec=p.info.target,origin=pos(u.position);
 const base=['actor','kind','revision','id','mode','cost','allowed','verified','targetApproved','travelApproved'];
 const swap=m==='transposition'||m==='baleful-transposition',anchor=m==='nomadic-anchor',defense=m==='defensive-step';
 const still=m==='step-of-a-dozen-paces'||m==='transposition';
 fields(o,[...base,...(swap?['target','visible','clear','bothFit']:['destination']),...(still?['stationary']:[]),
   ...(defense?['trigger']:[])],['recovery','recoveryAllowed','event','dice','replacing',...(!swap&&!anchor?['anchorRevision']:[])]);
 check(o.targetApproved===true&&o.travelApproved===true&&point(u.position));
 if(still)check(o.stationary===true&&!s.school.moved.includes(k)&&s.school.relocated!==k&&same(origin,s.school.origin));
 if(!anchor)able(s,k);
 if(swap){
  const t=o.target,v=s.units[t];
  able(s,t);
  check(k!==t&&o.clear===true&&o.visible===true&&typeof o.bothFit==='boolean'&&
    X.seeing(s,ctx.P,k,t,spec.range)&&!same(v.position,origin)&&
    [origin,v.position].every(c=>ctx.layout.rooms.find(r=>r.id===u.place).cells.some(x=>same(x.position,c)&&x.open&&x.teleport===true)));
  if(still)check(X.ally(s,k,t));else check(Number.isSafeInteger(v.saves?.wis));
  const to=pos(v.position);
  return {choice:{origin,to,swap:true},run(draw){
    const save=still?null:A.saving(ctx,s,k,t,'wis',draw);
    if(save?.passes||!o.bothFit)return {save,swapped:false};
    arrive(ctx,s,k,to);arrive(ctx,s,t,origin);
    if(still)A.record(s,k,p,[k]);
    return {save,swapped:true};
  }};
 }
 const to=o.destination;
 if(anchor){
  fields(to,['q','r'],['z']);
  check(!u.blinded&&u.canSee!==false&&ctx.P.footprint(s,k,spec.range)?.cells.some(c=>same(c,to)));
  return {choice:{to},run(){
    A.record(s,k,p,[k],{anchor:pos(to),place:u.place,revision:s.revision});
    return {anchored:true,until:s.clock+p.info.duration};
  }};
 }
 const anchored=o.anchorRevision!==undefined;
 if(anchored)check(B.rows(s,k).some(r=>r.mode==='nomadic-anchor'&&r.revision===o.anchorRevision&&r.place===u.place&&same(r.anchor,to)));
 free(ctx,s,k,to,spec.range,anchored);
 let attack;
 if(defense){
  const g=o.trigger;attack=s.units[g.source]?.measuredAttack;
  check(g.actor===k&&g.pending===true&&g.approved===true&&g.revision===s.revision&&key(g.id)&&!s.school.parries.includes(g.id)&&
    g.source===s.active&&X.active(s,g.source)&&X.available(s,k)&&X.near(s,k,g.source,attack?.feet)&&
    attack?.id===g.profile&&attack.single===true&&attack.approved===true&&integer(g.prior,1,20)&&
    ['bludgeoning','piercing','slashing'].includes(attack.type)&&integer(attack.flat,-10,30)&&integer(attack.die,2,20)&&
    R.resolve({kind:'attack',dc:B.body(s,k).ac,mod:attack.mod},()=>g.prior).passes);
 }
 return {choice:{origin,to,anchored},run(draw){
  const result={};
  if(defense){
   const g=o.trigger;s.school.parries.push(g.id);
   const hit=result.hit=R.resolve({kind:'attack',dc:B.body(s,k).ac+4,mod:attack.mod},()=>g.prior);
   if(hit.passes){
    const roll=R.dice(draw,attack.die,1,attack.flat,hit.crit);
    Object.assign(result,{roll},X.harm(s,g.source,k,attack.type,Math.max(0,roll.sum),false,draw,ctx.checkFocus));
    if(!u.hp)return result;
   }
  }
  arrive(ctx,s,k,to);result.to=pos(to);
  if(!defense)A.record(s,k,p,[k],{origin,place:u.place});
  return result;
 }};
}
function back(ctx,s,o){
 const k=o.actor,r=B.get(s,k,'there-and-back-again');
 check(r&&o.kind==='end'&&!s.active&&r.serial===s.serial&&r.place===s.units[k].place&&o.returnApproved===true&&o.allowed===true&&o.samePlane===true&&o.atTurnEnd===true);
 able(s,k);free(ctx,s,k,r.origin,10000,true);arrive(ctx,s,k,r.origin);
 return {returned:pos(r.origin)};
}
module.exports={modes,prepare,back};
