'use strict';
// PHB 2014 p. 266. These are enduring changes to approved vegetation,
// not a timed magical link that Dispel Magic could remove.
const {check,valid,sync}=require('../../spell-rulings/host.cjs');
const {handler,bindWorld}=require('../../spell-rulings/routes.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const Path=require('../../spell-world/path.cjs');
const id='plant-growth';
function patch(site,k){
  const v=site.vegetation?.[k];
  check(site.authorized===true&&valid(k)&&Object.hasOwn(site.vegetation,k)&&typeof v.normal==='boolean');
  graph(site).position(v.at);
  return v;
}
function inspect(input){
  const {s,o,scene,site}=input;
  check(['overgrowth','enrichment'].includes(o.use)&&site.vegetationComplete===true);
  const long=o.use==='enrichment',radius=long?2640:100;
  bindWorld(input,{kind:'point',range:150,sight:false},o.center);
  if(long)check(Number.isSafeInteger(o.yearEnds)&&o.yearEnds>s.clock&&o.calendarReviewed===true);
  const excluded=o.exclude??[];
  check(Array.isArray(excluded)&&(!long||!excluded.length)&&new Set(excluded.map(key)).size===excluded.length);
  for(const p of excluded)check(distance(p,o.center)<=radius&&scene.knownPoint(o.actor,p));
  const plants=[];
  for(const k of Object.keys(site.vegetation).sort()){
    const v=patch(site,k);
    if(!long&&!v.normal||distance(v.at,o.center)>radius||excluded.some(p=>key(p)===key(v.at)))continue;
    const line=scene.ray(o.center,v.at);
    check(typeof line?.clear==='boolean');
    if(line.clear)plants.push({k,at:v.at});
  }
  return {castingIndex:Number(long),plants};
}
function apply(next,{o},facts){
  const site=next.places[o.place];
  for(const {k} of facts.plants){
    const v=site.vegetation[k];
    if(facts.castingIndex)v.enrichedUntil=Math.max(o.yearEnds,v.enrichedUntil??0);
    else v.overgrown=true;
  }
}
function harvest(s,e,amount){
  sync(s,e);
  check(e.reviewed===true&&Number.isSafeInteger(amount)&&amount>=0&&Number.isSafeInteger(amount*2));
  const v=patch(s.places[e.place],e.plant);
  return amount*(s.clock<v.enrichedUntil?2:1);
}
// The world supplies one ordinary edge through the affected vegetation.
// No terrain privilege, new adjacency, action or movement grant is inferred.
function through(s,e){
  sync(s,e);
  const site=s.places[e.place],u=s.units[e.actor],v=patch(site,e.plant);
  check(e.reviewed===true&&u.place===e.place&&v.overgrown===true&&key(v.at)===key(e.to));
  const g=graph(site),edge=g.edge(u.position,e.to);
  check(edge?.walk&&edge.feet===5);
  const links=site.links.map(l=>key(l.from)===key(u.position)&&key(l.to)===key(e.to)?{...l,feet:20}:l);
  return Path.run(s,{cells:site.cells,links},{kind:'walk',subject:e.actor,revision:s.revision,path:[e.to]});
}
const definition={id,level:3,casting:[[1,'action'],[8,'hour']],range:['point','feet',150],
  duration:['instant',null,null],inspect,apply};
module.exports=Object.freeze({id,level:3,handler:lookup=>handler(definition,lookup),harvest,through,patch});
