// PHB 2014 p. 276. Icy ground affects walking. Exposure anywhere in
// the cylinder can extinguish fire, knock prone and interrupt focus.
'use strict';
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {immunities,list}=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const id='sleet-storm';
function quench(s,src){
  const changed=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.kind!=='object'||!u.burning||u.destroyed||u.place!==src.surface.place)continue;
    const holders=[u.heldBy,u.carriedBy,u.wornBy].filter(x=>x!=null);
    check(new Set(holders).size<=1);
    const anchor=holders.length?subject(s,holders[0]):u;
    if(anchor.place!==src.surface.place||!Z.contains(src,anchor.position))continue;
    check(typeof u.exposed==='boolean');
    if(u.exposed){u.burning=false;changed.push(k)}
  }
  return changed;
}
function create(s,link,data){
  Object.assign(link.surface,data);
  const doused=quench(s,link);
  if(doused.length)s.last.events=[{doused}];
}
function douse(s,e){
  const world=structuredClone(s),link=S.source(world,e,id),doused=quench(world,link);
  check(doused.length);world.revision++;return {world,doused};
}
function slip(s,link,k,draw){
  const dex=save(s,k,'dex',link.dc,0,draw);
  const fall=!dex.passes&&!immunities(s,k).has('prone')&&!list(s,k).some(x=>x.kind==='prone');
  if(fall)(s.units[k].conditions??=[]).push({kind:'prone',id:'sleet-'+link.instance+'-'+s.revision+'-'+k});
  return {id:k,dex,fall};
}
function start(s,e,draw){
  const {world:n,link}=Z.boundary(s,e,id,'start'),k=e.actor;
  const event=slip(n,link,k,draw);
  if(n.casters[k]&&Focus.current(n,k)){
    event.con=save(n,k,'con',link.dc,0,draw);
    if(!event.con.passes)Focus.release(n,k);
  }
  return {world:n,events:[event]};
}
module.exports={...Z.rule({id,range:150,material:'dust-and-water',save:true,inspect:Z.area,create}),start,slip,douse,quench};
