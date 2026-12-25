// Bind the existing square adapter to independently registered tactical crops.
// World height and distances across named thresholds are intentionally unknown.
'use strict';
const a=require('node:assert/strict');
function tactical(map,registration){
 const surfaces=new Map();
 for(const crop of registration.tacticalCrops){
   const {id,panel,bounds:[x0,y0,x1,y1]}=crop;
   const grid=map.get(id),frame=registration.frames[panel];
   a(!surfaces.has(id)&&grid.id===id);
   a.equal(frame.feet,5);
   a([x0,y0,x1,y1].every(Number.isSafeInteger)&&x0>=0&&y0>=0&&x1<=frame.extent[0]&&y1<=frame.extent[1]);
   a.equal(x1-x0,grid.columns);a.equal(y1-y0,grid.rows);
   a(frame.residual<=frame.tolerance);
   for(const k of [0,1]){
     const step=k?grid.measurement.pixelHeight:grid.measurement.pixelWidth;
     a(Math.abs(frame.pixelSize[k]-step)*(k?grid.rows:grid.columns)<=frame.tolerance);
   }
   const link=grid.links.find(l=>l.from.every((v,i)=>v===crop.localLanding[i])&&l.via.every((v,i)=>v===crop.localThreshold[i]));
   a(link&&grid.land(link.from)&&!grid.land(link.via));
   const reverse=map.get(link.to).links.find(l=>l.id===link.back);
   a(reverse&&reverse.back===link.id&&reverse.to===id);
   const cells=grid.cells.map(c=>{
     const origin=[c.q+x0,c.r+y0];
     const local=origin.map(v=>v+.5);
     const polygon=[[0,0],[1,0],[1,1],[0,1]].map(p=>p.map((v,i)=>origin[i]+v));
     const pixel=local.map((v,i)=>frame.origin[i]+v*frame.pixelSize[i]);
     const back=pixel.map((v,i)=>(v-frame.origin[i])/frame.pixelSize[i]);
     a(local.every((v,i)=>Math.abs(back[i]-v)<1e-8));
     return {q:c.q,r:c.r,panel,polygon,pixel,local,blocked:c.block,visible:!c.opaque,cover:c.opaque?'full':c.cover};
   });
   surfaces.set(id,{id,panel,grid,cells,link});
 }
 a.equal(surfaces.size,map.doc.floors.length);
 function cell(p){
   const row=surfaces.get(p.floor),tile=row?.grid.cell(null,p);
   a(tile,'Point outside active panel');
   return row.cells[tile.q+tile.r*row.grid.columns];
 }
 function edge(from,to){
   const src=cell(from),dest=cell(to);
   if(from.floor!==to.floor||src.blocked)return {feet:null,visible:false,clear:false,cover:'full'};
   const {grid}=surfaces.get(from.floor);
   const board={units:{lead:{id:'lead',q:from.q,r:from.r}}};
   const sight=grid.sight(board,from,to);
   const neighbor=grid.neighbors(from).some(p=>p.q===to.q&&p.r===to.r);
   const price=neighbor?grid.stepCost(board,'lead',to,from):null;
   a(price===null||Number.isFinite(price)&&price>0);
   return {feet:price,visible:sight.visible,clear:sight.clear,cover:Number.isFinite(sight.cover)?sight.cover:'full'};
 }
 return {surfaces,cell,edge};
}
module.exports={tactical};
