'use strict';
const preview=require('../../../room-preview31.cjs');
const shell=require('../../../room-build/render/shell/index.cjs');
const {inward,unitsPerSquare:U}=require('../../../room-build/placement/coordinates.cjs');
const quarter=Math.PI/2;
const centers={south:2,north:0,west:1,east:-1,northwest:.5,northeast:-.5,southwest:1.5,southeast:-1.5};

// An elevated object must follow its real supporting wall, even if it
// crosses several independently measured ten-unit perimeter segments.
function wallFor(visible,p){
  const normal=inward[p.wall];
  if(!normal||!p.at||!p.rect)return null;
  const [nx,ny]=normal,[x,y]=p.at,[a,b,w,d]=p.rect;
  const backing=nx>0?a:nx<0?a+w:ny>0?b:b+d;
  const edge=visible.walls.find(([[u,v],[r,s]])=>
    Math.sign(v-s)===nx&&Math.sign(r-u)===ny&&
    Math.abs((nx?u:v)-backing)<1e-6&&x>=Math.min(u,r)-Math.abs(nx)*w&&
    x<=Math.max(u,r)+Math.abs(nx)*w&&y>=Math.min(v,s)-Math.abs(ny)*d&&y<=Math.max(v,s)+Math.abs(ny)*d);
  return edge?{nx,ny,edge}:null;
}

function camera(projection,scene,width=320,preferred){
  const {visible,anchors,portals,actors,pieceIds}=projection;
  if(!pieceIds)return {turns:2,bearing:'south',reverse:false}; // pinned pilot
  if(preferred!==undefined&&!Object.hasOwn(centers,preferred))throw Error('Unknown bearing');
  const objects=new Map(scene.placements.map(p=>[p.id,p]));
  const focus=[],mounts=pieceIds.map(id=>{
    const p=objects.get(id),wall=wallFor(visible,p);
    if(!wall)return null;
    const elevated=p.at[2]+p.offset[2]>.4;
    const span=wall.nx?p.rect[3]:p.rect[2];
    const active=projection.activePieces?.has(id);
    focus.push({...wall,weight:(active?4:0)+(elevated?1.5:1)*Math.min(3,span*p.height/45)});
    return elevated?wall:null;
  });
  for(const {edge:[[x,y],[u,v]]} of visible.openings)
    focus.push({nx:Math.sign(y-v),ny:Math.sign(u-x),weight:2});
  const envelope={faces:visible.loops.flat().map(([x,y])=>({points:[[x,y,-2.1],[x,y,18]]}))};
  const controls=[...actors.filter(Number.isInteger),...portals.map(p=>p.point)].map(i=>anchors[i]);
  // Compare the two real fallback angles and the phone's fixed starting
  // yaw. Mild overlap costs points but never vetoes an authorized scene.
  function score(angle,pitch=.76){
    const camera=preview.fit(envelope,{angle,pitch,width,height:276,pad:15});
    const points=controls.map(camera.project);
    let value=camera.scale*.2;
    for(const {nx,ny,weight} of focus)
      value+=weight*Math.max(0,Math.sin(angle)*nx+Math.cos(angle)*ny);
    for(let i=0;i<points.length;i++)for(let j=0;j<i;j++){
      const [x,y]=points[i],[u,v]=points[j];
      value-=Math.max(0,1-Math.hypot(x-u,y-v)/23)*2;
    }
    return value;
  }
  const choices=[];
  for(const [bearing,units] of Object.entries(centers)){
    if(preferred&&preferred!==bearing)continue;
    const center=units*quarter,offset=Number.isInteger(units)?.62:.33;
    const angles=[center+offset,center-offset];
    const pair=angles.map(a=>score(a));
    for(let turns=0;turns<4;turns++){
      const angle=quarter*turns-.63;
      const alignment=angles.map(a=>Math.cos(angle-a));
      if(Math.max(...alignment)<.9)continue;
      const reverse=alignment[1]>alignment[0];
      const rank=pair[0]+pair[1]+score(angle,.70)+Math.max(...alignment);
      choices.push({bearing,turns,reverse,rank});
    }
  }
  const {bearing,turns,reverse}=choices.sort((a,b)=>b.rank-a.rank)[0];
  return {bearing,turns,reverse,mounts};
}

// Shell's raster hook sees the actual standing runs, including concave
// returns lowered for the chosen camera. Remove only the affected wall
// attachments. Ordinary furniture may occlude another object naturally.
function render(visible,width,orientation){
  const {mounts,reverse}=orientation;
  if(!mounts)return shell.render(visible,width);
  const count=visible.pieces.reduce((n,p)=>n+p.faces.length,0);
  const renderer=shell.create({preview:{...preview,raster(mesh,view){
    const raised=new Set(mesh.standing.map(w=>[w.x,w.y,w.u,w.v].join(',')));
    let index=mesh.faces.length-count;
    const faces=mesh.faces.slice(0,index);
    for(const [i,p] of visible.pieces.entries()){
      const support=mounts[i];
      const keep=!support||raised.has(support.edge.flat().map(n=>n/U).join(','));
      const end=index+p.faces.length;
      if(keep)for(;index<end;index++)faces.push(mesh.faces[index]);
      index=end;
    }
    return preview.raster({faces},view);
  }}});
  const pair=renderer.render(visible,width);
  return reverse?{...pair,cameras:[...pair.cameras].reverse(),views:anchors=>pair.views(anchors).reverse()}:pair;
}
module.exports=Object.freeze({camera,render});
