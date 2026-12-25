'use strict';
// Only complete, horizontal paths without unresolved contacts are accepted.
// The movement reducer still checks every edge, occupancy and terrain cost.
const {check,integer,objects,prepare,test,roll,deal}=require('./world-common.cjs');
const {laneReady,lane,force}=require('../../spell-rulings/bursts.cjs');
const {same,point}=require('../../spell-world/surfaces.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {step}=require('../../spell-world/movement.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Circle=require('../../spell-levels/5/circle-of-power.cjs');
const {isDeepStrictEqual:equal}=require('node:util');

function inventory(s,k){
  const u=s.units[k],gear=[];
  for(const [id,t] of Object.entries(s.units)){
    if(t.kind!=='object')continue;
    const owners=[t.heldBy,t.wornBy,t.carriedBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&t.place===u.place&&t.occupies===false&&same(t.position,u.position));
    gear.push(id);
  }
  return gear;
}
function carry(s,k,gear){
  for(const id of gear)s.units[id].position={...s.units[k].position};
}
function ready(s,a){
  check(a.contactFree===true&&!s.pendingFall&&!s.focusSave&&!s.travelPending&&!s.jauntPassage&&s.areas);
  laneReady(s,a);
}
function wave(s,scene,a,origin,cells,rows){
  ready(s,a);
  const loose=objects(s,scene,a,cells,origin).filter(k=>{
    const u=s.units[k];
    check(typeof u.secured==='boolean'&&!Conditions.active(s,k,'immovable-object'));
    return !u.secured;
  });
  const moves=[...rows.map(r=>r.id),...loose].map(id=>{
    const u=s.units[id],from=u.position,d=distance(origin,from);
    check(d>0&&(from.z??0)===(origin.z??0));
    const path=lane(s,a,id,p=>distance(origin,p),2,1);
    for(const [i,p] of path.entries()){
      check((p.z??0)===(from.z??0)&&['q','r'].every(k=>
        (p[k]-from[k])*d===(from[k]-origin[k])*5*(i+1)));
    }
    return {id,path,object:u.kind==='object',gear:inventory(s,id),d};
  }).sort((x,y)=>y.d-x.d);
  // Check each path separately and together before a save can change occupancy.
  const failures=rows.map(({id})=>({id,test:{passes:false}}));
  for(const move of moves)force(structuredClone(s),{moves:[move]},failures);
  force(structuredClone(s),{moves},failures);
  return moves;
}
function push(s,moves,events){
  const changed=force(s,{moves},events.map(e=>({id:e.id,test:e.save})));
  for(const {id,gear} of moves)carry(s,id,gear);
  return changed;
}
function target(s,q,scene,d,a){
  check(a.complete===true&&q.targets.length===1&&integer(s.turnNo));
  const [id]=q.targets,u=s.units[id],origin=s.units[q.actor].position;
  const picked=bind(scene,q.actor,{kind:'creature',range:d.range,sight:d.id==='infestation'},[id]);
  check(!u.dead&&(u.width??1)===1&&same(picked.positions[0],origin)&&same(picked.positions[1],u.position));
  const plan=prepare(s,q,scene,d,[{id,cover:0}]);
  return {...plan,id,origin,from:u.position,gear:inventory(s,id),turn:s.turnNo};
}
function speed(s,a,id){
  check(a.speedReviewed===true&&integer(a.speed)&&a.speed>=0);
  return Conditions.traits(s,id).canMove?a.speed:0;
}
// Walk with a fresh reaction allowance. Preserve the subject's own turn budget.
function retreat(s,plan){
  const {id,path,feet,gear}=plan;
  if(!path.length)return 0;
  const input={...s,units:{...s.units,[id]:{...s.units[id],remaining:feet}}};
  const {world,events}=step(input,restricted(s,s.units[id].place),
    {revision:s.revision,kind:'walk',subject:id,path});
  check(!events.length&&!world.jauntPassage);
  s.units[id].position=world.units[id].position;
  if(world.shelters)s.shelters=world.shelters;
  carry(s,id,gear);
  return feet-world.units[id].remaining;
}
function whispers(d,s,q,scene,a){
  const plan=target(s,q,scene,d,a),{id,origin,from}=plan;
  const traits=Conditions.traits(s,id);
  check(id!==q.actor&&a.hearingReviewed===true&&typeof a.audible==='boolean');
  plan.deaf=localSenses(s,id).deafened;
  check(plan.deaf||a.audible);
  if(plan.deaf)return plan;
  check(typeof s.turn.reactions[id]==='boolean');
  plan.reaction=s.turn.reactions[id]&&!traits.incapacitated&&!traits.noReaction&&!Conditions.active(s,id,'slow');
  if(!plan.reaction)return plan;
  ready(s,a);
  check(a.maximum===true&&a.hazardsReviewed===true&&a.safe===true&&
    a.noOpportunityAttacks===true&&Array.isArray(a.path));
  plan.feet=speed(s,a,id);
  let prev=from;
  plan.path=a.path.map(p=>{
    const to=point(p);
    check(distance(prev,to)===5&&distance(to,origin)>distance(prev,origin)&&to.z===(from.z??0));
    prev=to;return to;
  });
  plan.cost=retreat(structuredClone(s),plan);
  return plan;
}
function whisperResult(s,plan,dc,die,scene){
  const {id,formula,deaf,reaction}=plan;
  const event=deaf?{id,save:{automatic:true,passes:true,dc,die:[]},
    negated:Circle.advantage(s,scene,id,true)}:test(s,scene,id,{...formula,dc},0,die);
  deal(s,scene,event,roll(formula,die),die);
  const u=s.units[id];
  if(!event.save.passes&&reaction&&u.hp>0&&!u.dead&&!Conditions.traits(s,id).incapacitated){
    check(s.turn.reactions[id]);
    s.turn.reactions[id]=false;
    event.reaction=true;
    event.cost=retreat(s,plan);
    check(event.cost===plan.cost);
    event.feet=plan.path.length*5;
  }
  return {events:[event]};
}
const directions=[[0,-1],[0,1],[1,0],[-1,0]];
function infestation(d,s,q,scene,a){
  const plan=target(s,q,scene,d,a),{id,from}=plan;
  if(speed(s,a,id)<5)return plan;
  ready(s,a);
  check(a.neighborsReviewed===true);
  const site=restricted(s,a.place),map=graph(site);
  plan.routes=directions.map(([dq,dr])=>{
    const to={q:from.q+dq,r:from.r+dr,z:from.z??0};
    if(!site.cells.some(c=>same(c,to))||!map.edge(from,to)?.walk)return null;
    const branch=structuredClone(s);
    force(branch,{moves:[{id,path:[to]}]},[{id,test:{passes:false}}]);
    return same(branch.units[id].position,to)?to:null;
  });
  return plan;
}
function infestResult(s,plan,dc,die,scene){
  const {id,formula,routes,gear}=plan;
  const event=test(s,scene,id,{...formula,dc},0,die);
  if(!event.save.passes){
    deal(s,scene,event,roll(formula,die),die);
    if(routes&&Conditions.traits(s,id).canMove){
      const n=die(4),to=routes[n-1];
      event.direction=n;
      event.feet=to?5:0;
      if(to){
        force(s,{moves:[{id,path:[to]}]},[{id,test:event.save}]);
        check(equal(point(s.units[id].position),to));
        carry(s,id,gear);
      }
    }
  }
  return {events:[event]};
}
module.exports={wave,push,whispers,whisperResult,infestation,infestResult};
