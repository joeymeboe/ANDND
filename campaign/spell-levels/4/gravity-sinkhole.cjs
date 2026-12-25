'use strict';
// EGW p. 187. The host approves the movement order, edges and space.
// No inferred route around an obstruction. Unsupported airborne endpoints
// or contact triggers must go through the field movement owner instead.
const {instant,creature,save,dice,check,World}=require('../../dm-spell-instant.cjs');
const {graph,distance,key}=require('../../spell-world/geometry.cjs');
const {blocked}=require('../../spell-world/space.cjs');
const {empty,location,placeAll}=require('../../spell-world/relocation.cjs');
const id='gravity-sinkhole',level=4,target={kind:'point',range:120,sight:true,area:{shape:'sphere',size:20}};
function line(s,map,place,from,to){
  const count=distance(from,to)/5,axes=['q','r','z'];
  const delta=axes.map(k=>(to[k]??0)-(from[k]??0));
  check(delta.every(n=>!n||Math.abs(n)===count));
  const path=[];let previous=from;
  for(let i=1;i<=count;i++){
    const next=Object.fromEntries(axes.map((k,j)=>[k,(from[k]??0)+Math.sign(delta[j])*i]));
    const edge=map.edge(previous,next);
    if(!edge?.walk||blocked(s,place,previous,next))break;
    path.push(next);previous=next;
  }
  return path;
}
function measure(s,q,scene){
  const frame=World.bind(scene,q.actor,target,q.targets,q.point),keys=frame.result.ids,a=s.gravity;
  const place=s.units[q.actor].place,map=graph(location(s,place));
  check(a?.verified===true&&a.revision===q.revision&&a.actor===q.actor&&a.stamp===s.sceneStamp&&
    typeof a.stamp==='string'&&a.stamp.length&&a.grounded===true&&a.contactFree===true&&
    Array.isArray(a.order)&&a.order.length===keys.length&&new Set(a.order).size===keys.length&&
    a.order.every(k=>keys.includes(k)));
  map.position(q.point);
  const paths=a.order.map(k=>{
    const u=creature(s,k,'con');
    check(u.place===place&&(u.width??1)===1&&(u.position.z??0)===(q.point.z??0)&&u.occupies!==false);
    const steps=line(s,map,place,u.position,q.point);
    return {id:k,start:u.position,steps,open:steps.map(p=>empty(s,place,p))};
  });
  return {paths,place,center:key(q.point)};
}
function apply(s,c,m,dc,draw,scene){
  if(!m.paths.length)return [];
  const packet={type:'force',...dice(draw,10,c.rank+1)};
  const hits=m.paths.map(t=>({id:t.id,...save(s,t.id,'con',dc,draw,scene)}));
  require('../../spell-engine/attacks.cjs').simultaneous(s,hits,packet,scene,draw);
  for(const [i,e] of hits.entries()){
    if(e.save.passes)continue;
    const destination=m.paths[i].steps.findLast(p=>empty(s,m.place,p));
    if(destination){
      s.units=placeAll(s,m.place,[{id:e.id,position:destination}]).units;
      e.moved={from:m.paths[i].start,to:destination};
    }
  }
  return hits;
}
module.exports=Object.freeze(instant({id,level,target,components:'VSM',material:'black-marble',type:'force',
  subjects:m=>m.paths.map(t=>t.id),measure,apply}));
