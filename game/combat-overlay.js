// A transparent input and highlight pass on RoomView's existing canvas.
// Recompute hit polygons on every camera draw. Never manufacture a command.
const CombatOverlay=(()=>{
 'use strict';
 function draw(pen,orbit,combat,selected){
   const view=orbit.camera(),hits=[];
   // RoomOrbit projects remembered floors at the normal or separated gap.
   function project([x,y,z],lift=0){
     const height=z?RoomOrbit.deck([x,y,z],view)[2]:orbit.elevation?.(x,y)??0;
     return orbit.project([x,y,height+lift]);
   }
   function cell(at,color,fill,inset=.44){
     const [x,y,z]=at;
     const poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>project([x+u*inset,y+v*inset,z],.02));
     pen.beginPath();poly.forEach(([u,v],i)=>i?pen.lineTo(u,v):pen.moveTo(u,v));pen.closePath();
     pen.fillStyle=fill;pen.fill();pen.lineWidth=1.35;pen.strokeStyle=color;pen.stroke();
     return poly;
   }
   pen.save();
   const aiming=selected instanceof Set;
   if(!aiming)for(const m of combat.moves){
     const at=m.point;
     if(!at||view.topDown&&at[2])continue;
     // Dim floors must not paint a second bright grid over the current party.
     const dim=at[2]&&!view.expanded;
     const poly=cell(at,dim?'#e6bf8038':at[2]?'#e6bf8099':'#96ebd9af',dim?'transparent':at[2]?'#c986361a':'#6be9da26');
     hits.push({choice:m.id,poly,at,center:project(at,.02),z:at[2]});
   }
   const badges=[];
   for(const u of combat.units){
     if(!u.point||u.point[2]&&view.topDown)continue;
     const enemy=u.side==='enemy',picked=aiming?selected.has(u.id):u.id===selected;
     const color=aiming&&!picked?'#82909955':picked?'#ffda81':enemy?'#ff8075':'#adf7dc';
     const points=u.footprint??[u.point];
     for(const [i,at] of points.entries()){
       const poly=cell(at,color,picked?'#ffdb7e1a':'#10233108',.45);
       const foot=i?at:CombatMarkers.anchor(combat,u);
       const center=project(foot,.02),head=i?null:project(foot,u.number ? .91 : 1.15);
       const hit={unit:u.id,poly,center,head,z:at[2]};
       if(enemy&&head){
         hit.radius=u.number?11:picked?7:5;
         badges.push({head,color,number:u.number,r:hit.radius});
       }
       hits.push(hit);
     }
   }
   // Draw labels last so another unit's highlighted footprint cannot
   // paint over the identity shown in initiative and the action menu.
   for(const {head:[x,y],color,number,r} of badges){
     pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);
     pen.fillStyle='#6a2030';pen.fill();pen.strokeStyle=color;pen.lineWidth=2;pen.stroke();
     if(number){
       pen.textAlign='center';pen.textBaseline='middle';
       pen.font='700 13px system-ui,sans-serif';pen.fillStyle='#fff6e4';
       pen.fillText(String(number),x,y,17);
     }
   }
   pen.restore();return hits;
 }
 function pick(hits,x,y){
   // Resolve overlapping projections by nearest center, with a small
   // preference for the active floor. No screen bounding boxes for cells.
   let hit,best=Infinity;
   // Visible opponent badges win over a movement square behind them.
   for(let i=hits.length-1;i>=0;i--){
     const h=hits[i];
     if(h.radius&&Math.hypot(x-h.head[0],y-h.head[1])<=h.radius)return h;
   }
   for(const h of hits){
     const [a,b]=h.center;
     let d=Math.hypot(x-a,y-b);
     if(h.head)d=Math.min(d,Math.hypot(x-h.head[0],y-h.head[1]));
     const sides=h.poly.map(([l,t],i)=>{
       const [r,s]=h.poly[(i+1)%4];return (x-l)*(s-t)-(y-t)*(r-l);
     });
     if((!h.unit||d>12)&&!sides.every(n=>n>=0)&&!sides.every(n=>n<=0))continue;
     if(h.z)d+=3;
     if(d<best){best=d;hit=h}
   }
   return hit;
 }
 return {draw,pick};
})();
