// 2014 PHB p. 259. The host certifies fit and the actual entry cost.
// The actor's stored coordinate is an anchor, never a path through stone.
'use strict';
const {handler,bindWorld,effect,active,follow}=require('../../spell-rulings/routes.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {placeAll,nearest}=require('../../spell-world/relocation.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='meld-into-stone',seconds=28800;
function movable(s,k,feet){
  const u=s.units[k];
  check(s.turn.active===k&&Number.isSafeInteger(feet)&&feet>0&&Number.isSafeInteger(u.remaining)&&
    u.remaining>=feet&&Conditions.traits(s,k).canMove);
}
const rule={id,level:3,casting:[[1,'action']],range:['point','touch',null],duration:['timed','hour',8],seconds,ritual:true,
  inspect(input){
    const {s,q,o,unit,site}=input,stone=q.targets[0],u=subject(s,stone);
    const b=bindWorld(input,{kind:'object',range:5,sight:false});
    check(o.touch===true&&o.fits===true&&o.gearFits===true&&u.kind==='object'&&u.material==='stone'&&
      !u.destroyed&&!u.carriedBy&&!u.wornBy&&key(b.positions[1])===key(u.position)&&!active(s,q.actor,id)&&
      unit.occupies!==false&&(unit.width??1)===1);
    movable(s,q.actor,o.feet);
    const map=graph(site);
    return {stone,place:unit.place,entry:map.position(unit.position),at:map.position(u.position),feet:o.feet};
  },
  apply(s,{q},facts,c){
    const u=s.units[q.actor];
    effect(s,c,q.actor,seconds,{...facts,explicit:Object.hasOwn(u,'occupies')});
    u.occupies=false;u.remaining-=facts.feet;
  }};
function traits(s,k){
  if(!active(s,k,id))return null;
  return {seeOutside:false,listenDisadvantage:true,ordinaryDetection:false,awareOfTime:true,
    castsOnSelfOnly:true,exitOnly:true};
}
function restore(s,row,expelled){
  const {target:k,entry,place}=row,u=subject(s,k);
  check(u.occupies===false&&u.place===place&&key(u.position)===key(entry));
  const next=expelled?nearest(s,place,entry,[k]):placeAll(s,place,[{id:k,position:entry}]);
  if(row.explicit)next.units[k].occupies=true;
  else delete next.units[k].occupies;
  next.effects=next.effects.filter(x=>!(x.spell===id&&x.caster===row.caster&&x.instance===row.instance&&x.target===k));
  next.revision++;
  return next;
}
function exit(s,e){
  const row=follow(s,e,id),stone=subject(s,row.stone);
  check(!stone.destroyed&&stone.material==='stone'&&stone.place===row.place&&key(stone.position)===key(row.at)&&
    e.touch===true&&e.place===row.place);
  movable(s,e.actor,e.feet);
  const next=restore(s,row,false);
  next.units[e.actor].remaining-=e.feet;
  return next;
}
// Supply the actual reviewed extent of a change, never an effect selected
// by the player. The caller owns the simultaneous object edit.
function change(s,e,draw){
  const row=follow(s,e,id),k=e.actor;
  check(e.stone===row.stone&&['minor','no-fit','destroyed','transmuted'].includes(e.extent));
  if(e.extent==='minor')return {state:structuredClone(s),impact:null};
  const state=restore(s,row,true),rolls=[];
  const roll=n=>{const value=draw(n,rolls.length);rolls.push({sides:n,value});return value};
  const part=e.extent==='no-fit'?dice(roll,6,6):{sum:50,values:[]};
  const impact={id:k,occurrence:row.instance,rolls};
  damage(state,impact,{type:'bludgeoning',...part},{},roll);
  if(!Conditions.immunities(state,k).has('prone')&&!Conditions.list(state,k).some(c=>c.kind==='prone'))
    (state.units[k].conditions??=[]).push({kind:'prone',id:'meld-'+row.instance});
  return {state,impact};
}
// Call at the exact effect boundary. If the original exit is blocked the
// host must hold for a ruling instead of silently finding another square.
function expiry(before,after,k){
  const row=active(before,k,id);
  check(row&&after.clock===row.until&&before.sceneStamp===after.sceneStamp&&!active(after,k,id));
  return restore(after,row,false);
}
module.exports=Object.freeze({id,level:3,handler:lookup=>handler(rule,lookup),traits,exit,change,expiry});
