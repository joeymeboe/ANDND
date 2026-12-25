// XGE pp. 168–169. The separate 2014 stat match is pinned in r51-tiny.
'use strict';
const {build,turn}=require('../../spell-rulings/raised.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {attackOnly,damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const id='tiny-servant';
function profile(){
  return {form:id,type:'construct',pin:'xge.169',alignment:'unaligned',size:'tiny',
    hp:10,ac:15,speed:30,climb:30,initiative:3,conSave:0,
    scores:{str:4,dex:16,con:10,int:2,wis:10,cha:1},
    senses:{blindsight:60,blindBeyond:true,passive:10},immune:['poison','psychic'],vulnerable:[],
    conditionImmunities:['blinded','charmed','deafened','exhaustion','frightened','paralyzed','petrified','poisoned'],
    slam:{attack:5,reach:5,sides:4,count:1,flat:3,type:'bludgeoning'}};
}
// One adjudicated strike after a reviewed command. Require the host to
// establish awareness, current cover and a closed reaction window.
function slam(s,e,draw){
  const next=turn(s,e),a=subject(next,e.target),v=subject(next,e.victim),spec=profile().slam;
  check(a.form===id&&e.target!==e.victim&&next.lastRaisedTurn.order==='slam'&&
    v.place===a.place&&v.kind!=='object'&&v.hp>0&&e.perceived===true&&e.closed===true&&
    [0,2,5].includes(e.cover)&&distance(a.position,v.position)<=spec.reach);
  const site=next.places[a.place];
  check(graph(site).edge(a.position,v.position)?.spread===true&&
    !blocked({...next,walls:next.walls??{}},a.place,a.position,v.position,'ray'));
  const rolls=[],roll=series(rolls,draw);
  const hit=attackOnly(next,{actor:e.target,id},{...spec,weaponAttack:true},{ids:[e.victim],cover:[e.cover]},roll);
  if(hit.attack.passes){
    const part={type:spec.type,...dice(roll,spec.sides,spec.count,spec.flat,hit.attack.crit)};
    damage(next,hit,part,{crit:hit.attack.crit,magical:false},roll);
  }
  next.lastRaisedTurn.strike={...hit,rolls};
  return next;
}
const base=build({id,level:3,page:168,feet:120,tiny:true,profile,capacity:rank=>1+2*(rank-3)});
module.exports=Object.freeze({...base,profile,slam});
