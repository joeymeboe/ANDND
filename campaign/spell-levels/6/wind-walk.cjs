// 2014 PHB p. 288. The host provides approved air edges and landings.
// No positions, heights, or form changes are accepted from a spell choice.
'use strict';
const {handler,bindWorld,effect,active,follow}=require('../../spell-rulings/routes.cjs');
const {check,subject,sync}=require('../../spell-rulings/host.cjs');
const {graph,key}=require('../../spell-world/geometry.cjs');
const {run}=require('../../spell-world/path.cjs');
const {airborne}=require('../3/fly.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const id='wind-walk',seconds=28800;
const rule={id,level:6,casting:[[1,'minute']],range:['point','feet',30],duration:['timed','hour',8],seconds,
  material:{id:'fire-and-holy-water'},
  inspect(input){
    const {q,s,scene}=input;
    const b=bindWorld(input,{kind:'creature',range:30,sight:false,max:11});
    check(q.targets[0]===q.actor);
    q.targets.forEach((k,i)=>{
      const u=s.units[k],at=b.positions[i+1];
      check(!u.dead&&u.hp>0&&!active(s,k,id)&&!s.windDescent?.[k]&&key(u.position)===key(at)&&
        (!i||u.willing===true&&scene.ray(b.positions[0],at,k)?.visible===true));
    });
    return b.positions;
  },
  apply(next,{q},facts,c){
    for(const k of q.targets)effect(next,c,k,seconds,{cloud:true});
  }};
function traits(s,k){
  const row=active(s,k,id);
  if(!row)return null;
  return {cloud:row.cloud,changing:!!row.changeAt,speed:row.changeAt?0:row.cloud?300:null,
    actions:row.changeAt?[]:row.cloud?['dash','revert']:null};
}
function resistant(s,k,hit){
  return !!traits(s,k)?.cloud&&hit.weapon===true&&hit.magical===false;
}
function action(s,k){
  check(s.turn.active===k&&Number.isSafeInteger(s.turn.actions)&&s.turn.actions>0&&
    !s.turn.prompt&&!s.focusSave&&Conditions.traits(s,k).canAct);
}
function change(s,e){
  const k=e.actor,row=follow(s,e,id);
  check(!row.changeAt&&e.form===(row.cloud?'normal':'cloud')&&
    !Conditions.immunities(s,k).has('incapacitated'));
  action(s,k);
  const next=structuredClone(s),r=active(next,k,id);
  next.turn.actions--;
  r.changeAt=next.clock+60;
  r.condition='incapacitated';
  r.conditionId='wind-'+k+'-'+row.instance;
  Focus.release(next,k);
  next.revision++;
  return next;
}
function complete(s,e){
  const row=follow(s,e,id);
  check(row.changeAt===s.clock&&row.condition==='incapacitated');
  const next=structuredClone(s),r=active(next,e.actor,id);
  r.cloud=!r.cloud;
  delete r.condition;delete r.conditionId;delete r.changeAt;
  next.revision++;
  return next;
}
function air(s,k){
  const site=s.places[subject(s,k).place];
  check(site.authorized===true&&site.air?.reviewed===true&&(s.units[k].width??1)===1);
  return site.air;
}
// Charge movement on the host's current flight budget. The host must cap
// this at speed less prior movement, including movement in another form.
function travel(s,e){
  const k=e.actor,row=follow(s,e,id),u=s.units[k];
  const dashed=row.dashTurn===s.turnNo;
  check(row.cloud&&!row.changeAt&&s.turn.active===k&&Conditions.traits(s,k).canMove&&
    Number.isSafeInteger(u.remaining)&&u.remaining>=0&&u.remaining<=(dashed?600:300)&&typeof e.dash==='boolean');
  const next=structuredClone(s);
  if(e.dash){
    check(!dashed);action(next,k);next.turn.actions--;next.units[k].remaining+=300;
    active(next,k,id).dashTurn=s.turnNo;
  }
  return run(next,air(next,k),{revision:s.revision,kind:'walk',subject:k,path:e.path});
}
// Run after advancing exactly to the effect boundary or removing the link.
// Do not reinterpret unmeasured height as a free landing.
function stage(before,after,floor){
  const next=structuredClone(after);
  check(before.sceneStamp===after.sceneStamp&&before.clock<=after.clock);
  for(const row of before.effects){
    const k=row.target;
    if(row.spell!==id||active(before,k,id)!==row||!row.cloud||active(after,k,id)||airborne(after,k))continue;
    const u=subject(after,k),from=u.position,to=floor(k,from);
    check(after.clock<=row.until&&to&&to.q===from.q&&to.r===from.r&&
      [to.z,from.z].every(Number.isSafeInteger)&&to.z<=from.z&&!next.windDescent?.[k]);
    if(to.z===from.z)continue;
    const g=graph(air(after,k));
    g.position(from);g.position(to);
    (next.windDescent??={})[k]={place:u.place,from:{...from},to:{...to},rounds:0,due:after.clock+6};
  }
  return next;
}
function descend(s,e,floor){
  sync(s,e);
  const k=e.actor,row=s.windDescent?.[k],u=s.units[k];
  check(row&&e.reviewed===true&&e.place===row.place&&u.place===row.place&&s.clock===row.due&&
    key(u.position)===key(row.from)&&key(floor(k,u.position))===key(row.to)&&
    !airborne(s,k)&&!active(s,k,id)&&row.rounds<10);
  const map=air(s,k),size=Math.min(12,row.from.z-row.to.z);
  const path=Array.from({length:size},(_,i)=>({...row.from,z:row.from.z-i-1}));
  const {world:next,events}=run(s,map,{revision:s.revision,subject:k,path,kind:'forced',feet:size*5});
  check(!events.length);
  const r=next.windDescent[k],from=next.units[k].position;
  r.rounds++;
  if(r.rounds===10||key(from)===key(row.to)){
    delete next.windDescent[k];
    if(!Object.keys(next.windDescent).length)delete next.windDescent;
    if(from.z>row.to.z)next.pendingFall=[{id:'fall-'+next.revision+'-'+k,actor:k,
      from:{...from},landing:{...row.to},feet:5*(from.z-row.to.z)}];
  }else{
    r.due+=6;r.from={...from};
  }
  return next;
}
module.exports=Object.freeze({id,level:6,handler:lookup=>handler(rule,lookup),traits,resistant,change,complete,
  travel,stage,descend});
