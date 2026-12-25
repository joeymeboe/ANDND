// The low-poly guardian from CombatStage, without its separate stage.
// Only draw this transient mesh on the live current floor. The immutable
// reader frame remains the sole source for remembered rooms and controls.
const CombatMarkers=(()=>{
 'use strict';
 const model=()=>({vertices:[],faces:[],colors:[]});
 const armor=model(),token=model(),x=0,y=0;
 let target=armor;
 function facet(c,x,y,z,w,d,h,taper=.6){
   const {vertices,faces,colors}=target;
   let color=colors.indexOf(c);
   if(color===-1)color=colors.push(c)-1;
   const n=vertices.length;
   for(const top of [0,1])for(let i=0;i<8;i++){
     const a=(i+.5)*Math.PI/4,k=top?taper:1;
     vertices.push([x+Math.cos(a)*w*k,y+Math.sin(a)*d*k,z+top*h]);
   }
   for(let i=0;i<8;i++){
     const a=n+i,b=n+(i+1)%8;
     faces.push([a,b,b+8,color],[a,b+8,a+8,color]);
   }
   for(let i=n+10;i<n+16;i++)faces.push([n+8,i-1,i,color]);
 }
 const steel=0x717382,iron=0x44424e,edge=0xb5ac9c;
 for(const s of [-1,1]){
   const foot=x+s*.154;
   facet(iron,foot,y+.024,.022,.135,.19,.14,.82);
   facet(steel,foot,y,.15,.11,.12,.26,1.08);
   facet(iron,foot,y+.042,.34,.14,.14,.13,.85);
   facet(iron,foot,y,.44,.105,.11,.24,1.08);
   facet(iron,x+s*.34,y+.09,.56,.10,.129,.32,.82);
   facet(steel,x+s*.34,y+.036,.81,.126,.142,.27,.85);
   facet(edge,x+s*.31,y,.98,.185,.193,.038,1);
   facet(steel,x+s*.31,y,1,.18,.19,.174,.6);
 }
 facet(iron,x,y,.53,.31,.23,.22,.76);
 facet(edge,x,y,.715,.249,.181,.041,1.03);
 facet(steel,x,y,.76,.25,.196,.298,1.34);
 facet(iron,x,y,1.06,.31,.234,.102,.57);
 facet(iron,x,y+.015,1.13,.183,.18,.17,1.22);
 facet(0x301e28,x,y+.015,1.285,.23,.22,.075,1);
 facet(0xff6141,x+.01,y+.041,1.298,.245,.23,.047,1);
 facet(steel,x,y+.013,1.343,.26,.25,.153,.63);
 facet(0x9794a2,x,y,1.496,.163,.156,.072,.16);
 // A shared pawn identifies missing art without guessing the creature's
 // anatomy. The numbered overlay remains selectable even at mesh limits.
 target=token;
 facet(0x281722,0,0,.022,.37,.37,.1,.98);
 facet(0xdd965a,0,0,.122,.355,.355,.048,.94);
 facet(0x872e3a,0,0,.17,.32,.32,.31,.48);
 facet(0xd16c53,0,0,.48,.155,.155,.065,1.36);
 facet(0xa23a41,0,0,.545,.196,.196,.165,1.2);
 facet(0xc34d46,0,0,.71,.235,.235,.18,.48);
 // Render swarms, threshold encounters and a crowded party at separate
 // feet on the same square. Never move the tile or its hit polygon.
 function anchor(c,u){
   const [x,y,z]=u.point;
   const shared=c.units.filter(v=>v.point&&v.point[0]===x&&v.point[1]===y&&v.point[2]===z);
   if(shared.length<2)return u.point;
   const i=shared.indexOf(u),n=shared.length;
   if(n===2)return [x+(i ? .25 : -.25),y,z];
   const angle=2*Math.PI*i/n-Math.PI/4;
   return [x+.32*Math.cos(angle),y+.32*Math.sin(angle),z];
 }
 function decorate(frame,c){
   const o=frame?.orbit,offset=frame?.floor?.offset;
   const visible=c?.units?.filter(u=>u.point?.[2]===0&&(u.id==='guardian'||u.side==='enemy'&&u.number));
   if(!o||!offset||frame.nativeFoes||!visible?.length)return o;
   const rgb=o.rgb.slice(),xyz=o.xyz.slice(),tri=o.tri.slice(),indices=new Map();
   // RoomOrbit requires unique vertices. Reuse coincident scenery points.
   xyz.forEach((p,i)=>indices.set(p.join(),i));
   for(const u of visible){
     const {vertices,faces,colors}=u.id==='guardian'?armor:token;
     const at=anchor(c,u),scale=at===u.point?1:.56;
     const dx=at[0]-offset[0],dy=at[1]-offset[1];
     if(!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx)>511.5||Math.abs(dy)>511.5||
       tri.length+faces.length>20000)return o;
     const palette=colors.map(c=>{
       const i=rgb.findIndex(([r,g,b])=>(r<<16|g<<8|b)===c);
       return i===-1?rgb.push([c>>16,c>>8&255,c&255])-1:i;
     });
     if(rgb.length>256)return o;
     const tiles=o.terrain?.area?.land?.tiles;
     const base=tiles?WorldGeometry.elevation(tiles,dx,dy):0;
     const ids=vertices.map(([a,b,z])=>{
       const p=[a*scale+dx,b*scale+dy,z+base],key=p.join();
       if(!indices.has(key))indices.set(key,xyz.push(p)-1);
       return indices.get(key);
     });
     if(xyz.length>12000)return o;
     for(const [a,b,d,k] of faces)tri.push([ids[a],ids[b],ids[d],palette[k],-1]);
   }
   return {...o,xyz,rgb,tri};
 }
 return Object.freeze({anchor,decorate});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CombatMarkers;
