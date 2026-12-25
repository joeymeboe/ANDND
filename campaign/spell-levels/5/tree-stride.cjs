'use strict';
// PHB 283. Keep the entered tree a private movement decision, never a legal
// end-of-turn square. The host pauses on travelPending until exit resolves.
const {ceremony,check,subject,Conditions,valid}=require('../../dm-spell-ceremony.cjs');
const {choice,sync}=require('../../spell-rulings/host.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const {placeAll,location}=require('../../spell-world/relocation.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {refresh}=require('../../spell-world/stride.cjs');
const id='tree-stride',level=5,sizes=['tiny','small','medium','large','huge','gargantuan'];
function inspect(s,q,o){
  check(o.kind==='self'&&s.turn.active===q.actor&&q.targets.length===0&&!q.point&&!s.travelPending);
  return {actor:q.actor};
}
function apply(s,c){
  effect(s,c,c.actor,60,{concentration:true});
}
function current(s,e){
  sync(s,e);
  const k=e.actor,u=subject(s,k);
  check(e.reviewed===true&&e.contactFree===true&&e.turn===s.turnSerial&&e.round===s.roundNo&&
    Number.isSafeInteger(e.round)&&e.round>=0&&Number.isSafeInteger(e.turn)&&e.turn>=0&&
    e.place===u.place&&k===s.turn.active&&!s.turn.prompt&&!s.interrupt&&!s.pending&&!s.review&&
    !s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.focusSave&&!s.steelWind&&
    u.hp>0&&!u.dead&&Conditions.traits(s,k).canMove&&(u.width??1)===1&&sizes.includes(u.size)&&
    !Object.values(s.units).some(x=>x.carriedBy===k||x.wornBy===k));
  check(s.effects.some(x=>x.caster===k&&x.target===k&&x.spell===id&&x.instance===e.instance&&
    x.concentration&&!x.suppressed&&Conditions.inTime(s,x)));
  const site=location(s,u.place),grove=site.grove;
  check(grove?.complete===true&&grove.stamp===e.stamp&&grove.authorized===true);
  const map=graph(site),trees=grove.trees,origin=choice(trees,e.origin);
  const eligible=t=>t.living===true&&sizes.indexOf(t.size)>=sizes.indexOf(u.size);
  const usable=t=>eligible(t)&&t.accessible===true;
  check(usable(origin)&&valid(origin.species)&&origin.known?.includes(k));
  const entry=map.position(origin.position);
  check(distance(entry,u.position)===5&&map.edge(u.position,entry)?.walk&&
    !blocked(s,u.place,u.position,entry));
  const nearby=[];
  for(const [token,t] of Object.entries(trees)){
    if(t.species!==origin.species||token===e.origin)continue;
    check(valid(token)&&sizes.includes(t.size)&&typeof t.living==='boolean');
    const p=map.position(t.position);
    if(distance(entry,p)<=500)nearby.push({token,at:p,usable:usable(t)});
  }
  return {u,trees,map,nearby};
}
function pay(s,k,feet){
  const out=s.stride?refresh(s):structuredClone(s),u=out.units[k];
  check(Number.isSafeInteger(u.remaining)&&u.remaining>=feet&&u.remaining%5===0);
  u.remaining-=feet;
  if(out.stride)out.stride.spent+=feet;
  return out;
}
function arrival(s,e,tree,point,map){
  const to=map.position(point),from=tree.position;
  check(distance(to,from)===5&&map.edge(from,to)?.walk&&!blocked(s,e.place,from,to)&&
    tree.exits.some(p=>key(p)===key(to)));
  return placeAll(s,e.place,[{id:e.actor,position:to}]);
}
function enter(s,e){
  const {u,trees,map,nearby}=current(s,e),k=e.actor;
  check(!s.travelPending&&(s.lastTreeRound?.[k]??-1)<e.round);
  const out=pay(s,k,5);
  // There must always be an approved way back to the square just left.
  arrival(out,e,trees[e.origin],u.position,map);
  (out.lastTreeRound??={})[k]=e.round;
  const places=nearby.map(t=>({q:t.at.q,r:t.at.r,z:t.at.z??0}));
  (out.treeKnowledge??={})[k]??=[];
  out.treeKnowledge[k].push({place:e.place,locations:places});
  out.revision++;
  if(out.units[k].remaining===0)return arrival(out,e,trees[e.origin],e.fallback??u.position,map);
  out.travelPending={spell:id,actor:k,revision:out.revision,stamp:e.stamp,place:e.place,turn:e.turn,
    round:e.round,instance:e.instance,origin:e.origin,at:key(u.position),clock:s.clock,
    entry:key(trees[e.origin].position),species:trees[e.origin].species,
    destinations:nearby.filter(t=>t.usable).map(t=>({token:t.token,at:key(t.at)}))};
  return out;
}
function exit(s,e){
  const hold=s.travelPending,{u,trees,map,nearby}=current(s,e);
  check(hold?.spell===id&&['actor','revision','stamp','place','turn','round','instance','origin'].every(k=>hold[k]===e[k])&&
    hold.clock===s.clock&&hold.at===key(u.position)&&hold.entry===key(trees[e.origin].position)&&
    hold.species===trees[e.origin].species&&(e.destination===e.origin||
      nearby.some(t=>t.token===e.destination&&t.usable&&hold.destinations.some(d=>d.token===t.token&&d.at===key(t.at)))));
  const out=arrival(pay(s,e.actor,5),e,choice(trees,e.destination),e.position,map);
  delete out.travelPending;
  out.revision++;return out;
}
module.exports=Object.freeze({...ceremony({id,level,casting:[1,'action'],range:['point','self',null],
  target:{kind:'self',range:0},duration:['timed','minute',1],focus:true,seconds:60,
  components:'VS',inspect,apply}),enter,exit});

