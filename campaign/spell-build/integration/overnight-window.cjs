'use strict';
// Trusted host event receipt. Only the witnessed segment gets a frame,
// never the whole scene, a client flag or a replacement game context.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('../../spell-rulings/host.cjs');
const {scene}=require('./world-scene.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const permits=new WeakMap();
function allows(s,e,v){
  const p=permits.get(v);
  return p?.context===s.context&&p.stamp===s.sceneStamp&&p.revision===s.revision&&eq(p.event,e);
}
function aerial(s,e,g,w){
  const k=e.actor,[t]=e.subjects,fall=s.pendingFall?.[0],v=g.observers[k],u=s.units[t];
  check(s.context==='board'&&s.pendingFall.length===1&&e.subjects.length===1&&fall.actor===t&&
    k!==t&&fall.id===e.occurrence&&u.grounded===false&&u.place===g.id&&!u.dead&&!u.hidden&&!u.invisible&&
    !s.shelters&&!s.effects.length&&!Object.keys(s.walls??{}).length&&!Object.keys(s.areas??{}).length&&
    !localSenses(s,k).blinded&&
    v.ids.includes(t)&&eq(u.position,fall.from)&&fall.feet>0&&fall.feet<=60);
  const from=s.units[k].position,to=fall.from,floor=fall.landing;
  check(eq(w,{occurrence:fall.id,from,to,floor,clear:true,visible:true,verticalClear:true,cover:0})&&
    v.cells.some(p=>eq(p,to))&&v.cells.some(p=>eq(p,floor))&&
    !Object.values(s.units).some(a=>a.place===g.id&&a!==u&&a.occupies!==false&&key(a.position)===key(floor)));
  // Keep the map's own ground height. Add a single nonwalkable air point
  // only inside this one query. Do not borrow an unrelated floor ray.
  const cells=v.cells.filter(p=>!eq(p,to));
  const base=scene(s,k,{...g,observers:{[k]:{...v,cells}}});
  check(base.knownPoint(k,floor)&&base.entities.some(a=>a.id===t&&eq(a.position,to))&&
    !base.cells.some(c=>key(c)===key(to))&&base.ray(from,floor)?.visible===true&&base.ray(from,floor)?.clear===true);
  return {...base,cells:[...base.cells,to],
    known:(a,b)=>a===k&&b===t||base.known(a,b),
    ray:(a,b,x)=>eq(b,to)?(eq(a,from)&&x===t?{clear:true,visible:true,cover:0}:undefined):base.ray(a,b,x)};
}
function measure(s,k,g,windowFor,event){
  if(!windowFor)return scene(s,k,g);
  const e=event??s.suspendedBarbs?.event??s.suspendedShunt??(s.reactionWitness&&{...s.reactionWitness,revision:s.revision-1})??(s.localChoice&&{...s.localChoice,revision:s.revision-1});
  check(typeof windowFor==='function'&&e?.actor===k&&e.revision+(event?0:1)===s.revision&&
    g.actor===k&&g.id===e.place&&g.stamp===e.stamp&&g.mode===s.context&&s.places[g.id]?.authorized===true&&
    !s.steelWind&&!s.counterReview&&!s.turn.held?.[k]&&!s.controlled?.[k]&&!s.controlled?.[s.turn.active]);
  const w=windowFor(structuredClone(s),k,e.spell,e.rank);
  const positions=Object.fromEntries([k,...e.subjects,...(e.listeners??[]).map(x=>x.id)].map(t=>[t,s.units[t].position]));
  check(w?.reviewed===true&&w.context===s.context&&w.clock===s.clock&&w.active===s.turn.active&&
    eq(w.event,e)&&eq(w.positions,positions));
  if(e.spell==='feather-fall')return aerial(s,e,g,w.air);
  const v=scene(s,k,g);
  if(e.spell==='gift-of-gab'){
    const fee=e.royalty;
    check(e.actor===s.turn.active&&fee.actor===k&&fee.spell===e.spell&&fee.rank===e.rank&&fee.event===e.event&&
      fee.stamp===s.sceneStamp&&fee.revision===e.revision&&fee.place===g.id&&fee.context===s.context&&
      e.listeners.every(x=>v.known(k,x.id)&&!s.units[x.id].hidden&&!localSenses(s,x.id).deafened));
    return v;
  }
  check(['field','room'].includes(s.context)&&['silvery-barbs','temporal-shunt'].includes(e.spell)&&
    e.kind==='attack'&&e.active===e.source&&e.source===s.turn.active&&e.actor!==e.source&&
    e.subjects[0]===e.source&&e.subjects.length===(e.spell==='silvery-barbs'?2:1)&&
    (e.subjects.length===1||e.subjects[1]===k)&&e.rolled===true&&e.suspended===true&&e.unresolved===true&&
    !localSenses(s,k).blinded&&v.known(k,e.source)&&!s.units[e.source].hidden&&!s.units[e.source].dead&&
    s.units[e.source].place===g.id&&s.units[e.source].place===s.units[k].place);
  permits.set(v,{context:s.context,stamp:s.sceneStamp,revision:s.revision,event:structuredClone(e)});
  return v;
}
module.exports=Object.freeze({allows,measure});
