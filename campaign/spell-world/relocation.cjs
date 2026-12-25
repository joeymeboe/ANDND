// Trusted endpoint helpers. No discovery, scene advancement or implicit
// movement. An unresolved anchor blocks this transaction without a partial move.
'use strict';
const {land}=require('./space.cjs');
const {graph,key,distance}=require('./geometry.cjs');
const {choice,check,subject}=require('../spell-rulings/host.cjs');
function location(s,place){
  const site=choice(s.places,place);
  check(site.authorized===true);return site;
}
function measured(s,place,point){
  return graph(location(s,place)).position(point);
}
function empty(s,place,point){
  return !Object.values(s.units).some(u=>u.place===place&&u.occupies!==false&&require('./space.cjs').covers(u,point));
}
function single(s,place){
  check(Object.values(s.units).every(u=>u.place!==place||(u.width??1)===1));
}
function placeAll(s,place,arrivals){
  check(arrivals.length&&arrivals.every(a=>(subject(s,a.id).width??1)===1));
  single(s,place);
  const {arrived,state}=land(s,s.revision,place,arrivals);
  check(arrived);state.revision=s.revision;
  return state;
}
function nearest(s,place,origin,ids){
  // The host supplies the complete list of approved standing cells in
  // priority order for ties. It must include every supported legal landing.
  const site=location(s,place);
  const map=graph(site);
  map.position(origin);
  check(Array.isArray(site.landingOrder)&&site.landingComplete===true&&
    new Set(site.landingOrder.map(key)).size===site.landingOrder.length);
  const candidates=site.landingOrder.map(p=>map.position(p)).filter(p=>empty(s,place,p))
    .sort((a,b)=>distance(a,origin)-distance(b,origin));
  check(candidates.length>=ids.length);
  return placeAll(s,place,ids.map((id,i)=>({id,position:candidates[i]})));
}
module.exports={location,measured,empty,placeAll,nearest};
