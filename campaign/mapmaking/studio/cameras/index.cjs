'use strict';
// The authorized scene is immutable. Actor and marker locations participate
// in ranking, but never in the shell's fit or cache key.
const {render}=require('../../../room-build/render/shell/index.cjs');
const hold=(code,cause,subject='scene')=>({code,owner:'chat4',severity:'hold',subject,cause,suggestedChange:'Review the authorized geometry or use the existing text fallback.',evidenceRef:null});
const directions=['south','north','east','west'];
const {createHash}=require('node:crypto');
const {measure}=require('../../../room-build/render/indexed-png.cjs');
function select(visibleScene,targets,width,delivery){
 if(!visibleScene||![320,390].includes(width)||!targets||!Array.isArray(targets.anchors)||!Array.isArray(targets.required)||!Array.isArray(targets.focalWalls))return {version:1,value:null,findings:[hold('invalid-camera-input','Scene, width, anchors and target indices are required')]};
 if(targets.required.some(i=>!Number.isInteger(i)||i<0||i>=targets.anchors.length)||targets.focalWalls.some(e=>!Array.isArray(e)||e.length!==2))return {version:1,value:null,findings:[hold('invalid-target','Invalid target index or wall')]};
 if(!targets.house||!targets.session||!Array.isArray(targets.portals)||!Array.isArray(targets.actors))return {version:1,value:null,findings:[hold('missing-envelope','Current action and envelope data are required')]};
 const candidates=[],rejections=[];
 for(const bearing of directions){
  try{
   const scene={...visibleScene};delete scene.bearing;if(bearing!=='south')scene.bearing=bearing;
   const pair=render(scene,width),views=pair.views(targets.anchors);
   let score=0,valid=true;
   for(let i=0;i<2;i++){
    const v=views[i], camera=pair.cameras[i];
    for(const n of targets.required){const [x,y]=v.points[n];if(x<12||y<12||x>width-12||y>264)valid=false}
    for(const wall of targets.focalWalls)if(camera.raised(wall))score+=1;
    for(let a=0;a<targets.required.length;a++)for(let b=a+1;b<targets.required.length;b++){
     const p=v.points[targets.required[a]],q=v.points[targets.required[b]];
     if(Math.hypot(p[0]-q[0],p[1]-q[1])<18)valid=false;
    }
   }
   if(!valid){rejections.push({bearing,reason:'Required markers overlap or leave the frame'});continue}
   const frame={width,height:276,views,actors:targets.actors,portals:targets.portals};
   const budget=measure(frame,targets.house,targets.session,delivery),frameBytes=budget.frameBytes;
   if(!budget.fits){rejections.push({bearing,reason:'Frame or enclosing message exceeds budget'});continue}
   const digest=createHash('sha256').update(JSON.stringify([scene,width,targets.focalWalls])).digest('hex');
   candidates.push({bearing,score,frameBytes,pair,views,budget,digest});
  }catch(e){rejections.push({bearing,reason:'Scene cannot be projected'})}
 }
 candidates.sort((a,b)=>b.score-a.score||directions.indexOf(a.bearing)-directions.indexOf(b.bearing));
 if(!candidates.length)return {version:1,value:{rejections},findings:[hold('no-camera-pair','No candidate fits the authorized targets')]};
 const winner=candidates[0];
 return {version:1,value:{bearing:winner.bearing,score:winner.score,frameBytes:winner.frameBytes,budget:winner.budget,freezeKey:winner.digest,views:winner.views,cameras:winner.pair.cameras,rejections},findings:[]};
}
module.exports={select};
