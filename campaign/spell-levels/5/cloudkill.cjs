'use strict';
// PHB 222. Moving the fog onto a creature is not that creature entering.
// A held breath does not prevent poison damage. Wind can end the effect.
const {spread}=require('../../spell-engine/spread.cjs');
const {gases}=require('../3/wind-wall.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='cloudkill';
const fog=spread({id,range:120,type:'poison',sides:8,base:5,kind:'start',appear:false,geometry:gases});
// The host chooses the measured outward route, including depressions
// and forks. A shortened route requires an explicit obstruction receipt.
function drift(s,e){
  const src=S.source(s,e,id),t=src.surface,u=s.units[e.actor];
  check(!s.focusSave&&e.kind==='drift'&&e.actor===src.caster&&s.turn.active===e.actor&&
    e.turn>(t.drift??t.created)&&e.routeReviewed===true&&e.lowGroundReviewed===true&&
    S.same(e.from,t.center)&&Array.isArray(e.path)&&e.path.length<=2&&
    (e.path.length===2||e.blocked===true));
  const map=graph(gases(s,u.place)),origin=map.position(u.position);
  let center=t.center;
  for(const p of e.path){
    const to=S.point(map.position(p)),edge=map.edge(center,to);
    check(edge?.spread&&edge.feet===5&&distance(origin,to)>distance(origin,center)&&to.z<=center.z);
    center=to;
  }
  const world=structuredClone(s),link=S.source(world,e,id);
  Object.assign(link.surface,{center,cells:fog.footprint(world,u.place,center,e.actor),drift:e.turn});
  world.revision++;
  return {world:Links.reconcile(s,world),events:[]};
}
function disperse(s,e){
  const link=S.source(s,e,id);
  check(!s.focusSave&&e.kind==='wind'&&e.strongWind===true);
  const world=structuredClone(s);
  world.effects=world.effects.filter(x=>x.spell!==id||x.instance!==link.instance||x.caster!==link.caster);
  world.revision++;
  return Links.reconcile(s,world);
}
module.exports=Object.freeze({...fog,drift,disperse});
