// Desktop authoring adapter. Planning a named transition never certifies
// a tactical exit, a straight-line path through a stair, or free travel.
'use strict';
const a=require('node:assert/strict');
const {compile,same}=require('./room-survey.cjs');
const {aperture}=require('./room-seating.cjs');
const hash=o=>require('node:crypto').createHash('sha256').update(JSON.stringify(o)).digest('hex');
function bind(plan,document,register){
 const scene=compile(plan,document);
 const {outside,connections}=scene.input;
 const {offset,thresholds}=register;
 a.equal(register.use,'named-review');
 a.deepEqual(register.geometry,hash(plan));
 a.deepEqual(register.document,hash(document));
 a(Array.isArray(offset)&&offset.length===2&&offset.every(Number.isSafeInteger));
 const named=new Map();
 for(const row of thresholds){
   const {route,from,to,kind,mark}=row;
   const c=connections.find(x=>x.route===route);
   a(c&&!named.has(route)&&c.kind===kind&&['exterior','landing'].includes(kind));
   a.deepEqual(c.mark,mark);
   a(Array.isArray(mark)&&mark.length===2&&mark.every(Number.isFinite));
   a.deepEqual([from,to],[c.from,c.to]);
   const r=document.routes.find(r=>r.id===route);
   a.deepEqual(row.endpoints,[r.from,r.to]);
   if(kind==='landing'){
     const m=aperture(scene,route,offset);
     a(m.held&&m.traces.length&&m.edge==='to');
     a.deepEqual(m.via,row.via);
     a(scene.get(m.via).solid&&!scene.get(m.via).place);
   }else{
     a(c.from===null&&r.from===outside);
     const cell=scene.get(c.to),f=scene.input.floors[c.to[0]].frame;
     const axis=+!!c.out[1];
     for(let j=0;j<2;j++){
       const want=cell.center[j]+(axis===j?c.out[j]/2:c.shift||0)*f.pixelSize[j];
       a(Math.abs(mark[j]+offset[j]-want)<=f.tolerance);
     }
   }
   named.set(route,kind);
 }
 const revision=hash(register);
 function available(place,allow){
   a(allow instanceof Set);
   return structuredClone(scene.available(place,allow).filter(l=>
     !['landing','exterior'].includes(l.kind)||named.get(l.route)===l.kind));
 }
 function approach(state,route,allow){
   a(['hero','ally'].includes(state.actor)&&Number.isSafeInteger(state.revision)&&state.revision>=0&&state.revision<Number.MAX_SAFE_INTEGER);
   const side=available(state.place,allow).find(r=>r.route===route);
   a(side,'Unavailable passage');
   const inverse=scene.places.get(side.to).links.find(l=>l.route===route);
   a(inverse&&inverse.to===side.place&&inverse.reverse!==side.reverse);
   a.deepEqual([inverse.at,inverse.landing],[side.landing,side.at]);
   // Charge only independently verified, same-room approach steps here.
   // Price, time, eligibility and settlement of the link belong to the reader.
   let path=[];
   if(state.place===outside)a(state.at===null&&side.at===null);
   else{
     a(scene.get(state.at)?.place===state.place&&!scene.get(state.at).solid);
     path=scene.route(state.at,side.at);
     a(same(path.at(-1),side.at));
   }
   return structuredClone({before:state,side,path,walkFeet:path.length?(path.length-1)*scene.input.feet:null,
     segment:{registration:revision,mode:named.has(route)?'named':'paired',crossingFeet:null,tactical:false}});
 }
 function settle(state,request,allow){
   const expected=approach(state,request.side.route,allow);
   a.deepEqual(request,expected,'Stale or modified passage');
   const {side}=expected;
   if(side.to===outside)a(side.landing===null);
   else a(scene.get(side.landing)?.place===side.to&&!scene.get(side.landing).solid);
   return structuredClone({at:side.landing,place:side.to,actor:state.actor,revision:state.revision+1});
 }
 return {scene,available,approach,settle,revision};
}
module.exports={bind,hash};
