'use strict';
// Desktop Room Builder adapter. Give create() an authenticated controls reader.
// A rejected observation must never gain a scene by way of the free camera.
const art=require('./room-art31.cjs');
const {read,check}=require('./room-build/render/shell/surfaces.cjs');
const {inSquares}=require('./room-build/placement/coordinates.cjs');
const {measure}=require('./room-build/render/indexed-png.cjs');
const {attach,encode}=require('./room-orbit.cjs');
const {file}=require('./reply-limits.cjs');

function scene(visible,anchors,mounts,pieceStarts){
  const s=read(visible,art.colors);
  const mesh={faces:[]}, {box,poly}=art.shapes(mesh);
  const materials=s.stone?['slab','stone','slate']:s.earth?['floor','slab','iron']:['floor','plank','oak'];
  // Earth has the same packed ground and deterministic stone chips as
  // the fixed cameras. No repeated plank seams or wood rails underground.
  const earth=s.earth&&require('./room-build/render/shell/earth.cjs');
  for(const {x0,x1,y0,y1} of s.bands){
    if(earth){earth.paving({box,poly},{x0,x1,y0,y1});continue}
    box((x0+x1)/2,(y0+y1)/2,-.18,x1-x0,y1-y0,.17,materials[2],'base');
    const n=Math.ceil((y1-y0)*(s.stone?2:5)),step=(y1-y0)/n;
    for(let i=0;i<n;i++){
      const y=y0+i*step,t=y+step*.96;
      poly([[x0,y,0],[x1,y,0],[x1,t,0],[x0,t,0]],materials[i%2],'floor');
    }
  }
  for(const w of s.walls){
    const {x,y,nx,ny,dx,dy,len,cut,partition}=w;
    const span=(a,b,z,h,depth,mat,hide=true)=>{
      if(b<=a)return;
      const center=(a+b)/2;
      const start=mesh.faces.length;
      box(x+dx*center-nx*.04,y+dy*center-ny*.04,z,
        dx?b-a:depth,dx?depth:b-a,h,mat,'wall');
      if(hide&&!partition)for(let i=start;i<mesh.faces.length;i++)mesh.faces[i].cut=[nx,ny];
    };
    for(const [a,b] of cut?[[0,cut[0]],[cut[1],len]]:[[0,len]]){
      span(a,b,0,.105,.14,materials[2],false);
      if(!partition){
        span(a,b,.105,1.32,.112,s.stone||earth?'slate':'walnut');
        span(a,b,1.425,.07,.157,materials[2]);
        if(!earth)span(a,b,.34,.028,.142,s.stone?'stone':'inlay');
      }
    }
    if(cut){
      span(...cut,0,.025,.36,'threshold',false);
      span(...cut,1.24,.25,.13,materials[2]);
      for(const k of cut)span(k-.032,k+.032,0,1.24,.158,'inlay');
    }
  }
  // Use only faces of the filtered pieces. Elevated, wall-mounted artwork
  // follows the cut of its supporting wall instead of floating in midair.
  let i=0;
  for(const [index,part] of visible.pieces.entries()){
    pieceStarts?.push(mesh.faces.length);
    const faces=s.faces.slice(i,i+part.faces.length);
    i+=part.faces.length;
    const mounted=mounts?mounts[index]:s.walls.find(w=>!w.partition&&faces.every(f=>f.points.every(([x,y,z])=>{
      const a=(x-w.x)*w.dx+(y-w.y)*w.dy,d=(x-w.x)*w.nx+(y-w.y)*w.ny;
      return z>.04&&a>=-.001&&a<=w.len+.001&&d>=-.025&&d<=.32;
    })));
    for(const f of faces)mesh.faces.push(mounted?{...f,cut:[mounted.nx,mounted.ny]}:f);
  }
  return encode(mesh.faces,anchors.map(inSquares),s.lamps,pieceStarts);
}

function create(reader,{faceSouth=false,oriented=false}={}){
  return Object.freeze({clear:()=>reader.clear(),frame(request,enabled=false,limits=file){
    // Only the 3D walk graph uses off-slice points. Keep its exact world
    // positions and indices. Supply an unused in-bounds slot in each flat
    // view so its projector cannot reject an otherwise valid room.
    let flat=request;
    if(enabled&&request.outsideWalk?.length){
      const anchors=request.anchors.slice();
      for(const i of request.outsideWalk)anchors[i]=anchors[request.actors[0]];
      flat={...request,anchors};
    }
    const frame=reader.frame(flat,limits);
    if(!frame||enabled!==true)return frame;
    try{
      const {visible,anchors,portals,house,session}=request;
      const points=anchors.slice();
      // The mobile controls project displaced numeric badges afresh. The
      // original point remains the anchor for every appended display slot.
      for(const [i,p] of frame.portals.entries())if(p.point>=anchors.length){
        check(p.point===points.length);
        points.push(anchors[portals[i].point]);
      }
      const view=oriented?request.orientation:null;
      const mesh=scene(visible,points,view?.mounts,request.pieceStarts);
      const turns=view?.turns??(faceSouth?2:0);
      check(Number.isInteger(turns)&&turns>=0&&turns<4);
      if(turns){
        // 0.53 has a fixed starting yaw. Turn the new display coordinates
        // together before measurement. Preserve winding, indices and chart.
        for(const rows of [mesh.xyz,mesh.points,mesh.lights,mesh.cuts])for(const p of rows){
          const [x,y]=p;
          p[0]=turns===1?-y:turns===2?-x:y;
          p[1]=turns===1?x:turns===2?-y:-x;
        }
      }
      const extended=attach({...frame},mesh,limits.frame);
      return measure(extended,house,session,limits).fits?extended:frame;
    }catch{return frame}
  }});
}
module.exports={create};
// The companion view needs only the existing visible-scene encoder.
module.exports.scene=scene;
