'use strict';
const geometry=require('../game/world72-geometry.js');
const scenery=require('../game/world72-scenery.js');
// Visual projection of current offers. This module supplies no commands.
function terrain({pack,environment},areaId,center,visible=[],sceneProps){
 const area=environment.areas[areaId],source=pack.areas.find(a=>a.id===areaId);
 if(!source||!area||environment.revision!==pack.revision||
    !Array.isArray(center)||center.length!==2||!center.every(Number.isFinite))throw Error('Invalid terrain source');
 const points=[],portals=[],props=[];
 for(const {id,at,label} of visible){
   const anchor=area.anchors[id];
   if(!anchor||!Array.isArray(at)||at.length!==2||!at.every((x,i)=>x===anchor.at[i]))throw Error('Unbound terrain point');
   portals.push({choice:id,at:points.length,label});
   points.push([at[0]+.5,at[1]+.5,area.land?.tiles?.[at]?.z??0]);
   props.push({id,at,name:label,kind:anchor.kind==='link'?'door':anchor.kind});
 }
 if(area.art==='mine-2014'){
   if(!Array.isArray(sceneProps))throw Error('Missing visible fittings');
   const {o,hits}=require('../game/expedition65/scene.js').mesh({areaId:source.sourceId,grid:source.grid,props:sceneProps,actors:[]});
   const groups=new Map();
   for(const [i,{id}] of visible.entries()){
     const key=area.anchors[id].prop,prop=sceneProps.find(p=>p.id===key);
     if(!prop)continue;
     if(!groups.has(key))groups.set(key,{label:prop.name,portals:[],ranges:[]});
     groups.get(key).portals.push(i);
   }
   hits.forEach((hit,index)=>{
     const ranges=groups.get(hit?.id)?.ranges;
     if(!ranges)return;
     const last=ranges.at(-1);
     if(last&&last[0]+last[1]===index)last[1]++;
     else ranges.push([index,1]);
   });
   o.focus=[center[0]+.5,center[1]+.5,.55];
   o.points=points;
   o.picks=[...groups.values()].filter(g=>g.ranges.length);
   return o;
 }
 const {orbit,ranges}=scenery.scenery(area,{props,grid:source.grid},environment.assets,portals,geometry,true,center);
 orbit.focus=[center[0]+.5,center[1]+.5,.55+(area.land?.tiles?.[center]?.z??0)];
 orbit.points=points;
 orbit.picks=scenery.picks(portals,points,ranges);
 return orbit;
}
function frame({data,areaId,center,visible=[],sceneProps,walk,points,actors,session,width}){
 const area=data.environment.areas[areaId],orbit=terrain(data,areaId,center,visible,sceneProps);
 const key=require('./rules-expansion/record.cjs').digest(JSON.stringify([data.revision,areaId])).slice(0,24);
 const floor={v:1,key,world:[0,0,0],offset:[0,0],cells:area.cells,
   walls:area.walls.map(([x,y,u,v])=>u?[[x+(u>0),y],[x+(u>0),y+1]]:[[x,y+(v>0)],[x+1,y+(v>0)]]),effects:[],passages:[]};
 const portals=visible.map(({point,label,choice,verb,path},index)=>{
   if(!points[point]||!orbit.points[index].every((x,i)=>points[point][i]===x)||
      !session.actions.some(a=>a.id===choice&&a.label===label&&a.verb===verb))
     throw Error('Stale visual offer');
   if(verb==='go'){
     if(path?.length)floor.passages.push({id:choice,path:path.map(n=>{
       const [x,y,z]=points[n];
       return [x-.5,y-.5,z];
     })});
     else if(point===actors[0]||points[point].every((x,i)=>x===points[actors[0]][i]))
       floor.effects.push(choice);
   }
   return {point,at:point,available:true,label,choice};
 });
 // Keep the actual door faces. If another offer owns the same geometry,
 // the reader must disambiguate them before crossing.
 const picks=orbit.picks.map(p=>p.portals.some(i=>visible[i].verb==='go')?{...p,passage:true}:p);
 delete orbit.picks;
 orbit.points=points;
 return {worldId:data.revision,floorId:key,width,height:Math.round(width*.86),vector:1,
   floor,orbit,actors,portals,picks,battle:!!session.encounter,...(walk?{walk}:{})};
}
module.exports=Object.freeze({terrain,frame});
