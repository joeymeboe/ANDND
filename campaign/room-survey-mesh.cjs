// Untextured, local review geometry in grid units. Doorway widths and vertical
// dimensions are presentation controls. Only the survey prices horizontal steps.
'use strict';
const {edge,same}=require('./room-survey.cjs');
const {aperture}=require('./room-seating.cjs');
function render(scene,layer,visible,{cutaway=true,heldOffset}={}){
 const faces=[],targets=[],walls=new Set();
 const fill=(verts,material,kind)=>{
   for(let i=2;i<verts.length;i++)faces.push({material,kind,points:[verts[0],verts[i-1],verts[i]]});
 };
 function box(x,y,z,w,d,h,material,kind){
   const ring=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+u*w/2,y+v*d/2]);
   const low=ring.map(p=>[...p,z]),high=ring.map(p=>[...p,z+h]);
   fill(high,material,kind);fill(low.slice().reverse(),material,kind);
   for(let i=0;i<4;i++){
     const j=(i+1)%4;
     fill([low[i],low[j],high[j],high[i]],material,kind);
   }
 }
 const focus=visible.place;
 const links=scene.available(focus,visible.routes);
 const local=p=>scene.get(p)?.place===focus;
 const wallHt=cutaway?.32:1.8;
 const extent=scene.places.get(focus);
 if(!extent||extent.layer!==layer)throw Error('Wrong panel');
 for(const p of extent.all){
   const [,x,y]=p,c=scene.get(p);
   box(x+.5,y+.5,-.13,.992,.992,.13,(x+y)%2?'plank':'floor','slab');
   if(c.kind){
     const isTable=['table','desk'].includes(c.kind);
     const isSeat=['chair','bench'].includes(c.kind);
     const isBed=c.kind==='bed';
     const h=isBed?.32:isSeat?.34:isTable?.53:.66;
     box(x+.5,y+.5,0,.76,.64,h,'oak',c.kind);
     box(x+.5,y+.5,h,.86,.72,.075,isBed?'cloth':'inlay',c.kind);
     if(isSeat||isBed)box(x+.5,y+.79,h,.82,.10,.45,'oak',c.kind);
   }
   for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
     const n=[layer,x+dx,y+dy],k=edge(p,n);
     if(walls.has(k)||local(n)&&!scene.fences.has(k))continue;
     const side=links.find(l=>l.at&&same(p,l.at)&&
       (l.kind==='stairs'&&scene.input.connections.some(c=>c.route===l.route&&
         (l.reverse?c.upper:c.lower).some(([u,v],i)=>i===0&&Math.floor(u)===n[1]&&Math.floor(v)===n[2]))||
        l.landing&&edge(p,n)===edge(l.at,l.landing)||
        !l.landing&&scene.input.connections.some(a=>a.route===l.route&&a.out[0]===dx&&a.out[1]===dy)));
     const u=x+.5+dx*.5,v=y+.5+dy*.5;
     function span(offset,length,start,height,mat,kind){
       box(u+offset*dy,v+offset*dx,start,dx?.073:length,dy?.073:length,height,mat,kind);
     }
     if(side){
       const opening=scene.input.connections.find(t=>t.route===side.route);
       const width=opening.width??.6;
       if(!(width>.1&&width<=1))throw Error('Unsupported cut');
       const shift=(opening.shift??0)*(dx||dy);
       for(const sign of [-1,1]){
         const tail=(1-width)/2-sign*shift;
         if(tail>.001)span(shift+sign*(width+tail)/2,tail,0,wallHt,'plaster','wall');
         span(shift+sign*width/2,.045,0,cutaway?.49:1.38,'oak','jamb');
       }
       if(!cutaway)span(shift,width,1.38,.42,'oak','lintel');
       span(shift,width,0,.03,'threshold','threshold');
       if(side.kind!=='stairs')targets.push({route:side.route,center:[u+dy*shift,v+dx*shift,.08],at:p});
     }else{
       walls.add(k);span(0,1.01,0,wallHt,scene.fences.has(k)?'oak':'plaster','wall');
       span(0,1.01,wallHt,.035,'cap','cap');
     }
   }
 }
 // A named crossing beside a blocked landing has a review marker only.
 // Never cut a wall or add a walkable slab at the reserved square.
 for(const side of links.filter(l=>l.kind==='landing')){
   const [,x,y]=side.at;
   // A registered marker identifies the same seam from either side. Without
   // one, retain the older actor-local review indicator.
   const center=heldOffset===undefined?[x+.65,y+.29,.062]:aperture(scene,side.route,heldOffset).center;
   box(center[0],center[1],.012,.24,.24,.04,'held','held');
   targets.push({route:side.route,center,at:side.at,held:true});
 }
 for(const side of links.filter(l=>l.kind==='stairs')){
   const c=scene.input.connections.find(t=>t.route===side.route);
   const trace=side.reverse?c.upper:c.lower;
   if(!Array.isArray(trace)||trace.length<2)throw Error('No surveyed stair outline');
   // Samples trace the actual bend from each threshold. The riser count
   // and rendering height carry no timing or tactical authority.
   for(const [i,[u,v]] of trace.entries()){
     const h=(i+1)*.75/trace.length;
     box(u,v,0,.55,.48,h,'stone','tread');
     box(u,v,h,.57,.5,.05,'threshold','nosing');
   }
   targets.push({route:side.route,center:[...trace[0],.11],at:side.at});
 }
 if(targets.length!==links.length||new Set(targets.map(t=>t.route)).size!==links.length)throw Error('Geometry disagrees with routes');
 return {faces,targets};
}
function object(model){
 const lines=['# private review mesh, grid units, positive Z up'];
 let n=0,last=null;
 for(const f of model.faces){
   if(last!==f.kind)lines.push('g '+(last=f.kind));
   for(const v of f.points)lines.push('v '+v.map((a,i)=>Number((i===1?-a:a).toFixed(5))).join(' '));
   lines.push('f '+(n+1)+' '+(n+3)+' '+(n+2));n+=3;
 }
 return lines.join('\n')+'\n';
}
module.exports={render,object};
