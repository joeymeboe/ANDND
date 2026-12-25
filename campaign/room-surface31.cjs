// Conservative XY sweep through local review geometry. Compare against the
// independent occupancy graph. A visible center line cannot authorize a move.
'use strict';
const a=require('node:assert/strict');
function span(p,q,lo,hi,pad){
 let near=0,far=1;
 for(let i=0;i<2;i++){
   const d=q[i]-p[i],l=lo[i]-pad-p[i],r=hi[i]+pad-p[i];
   if(Math.abs(d)<1e-10){if(l>0||r<0)return false;continue}
   near=Math.max(near,Math.min(l/d,r/d));
   far=Math.min(far,Math.max(l/d,r/d));
   if(near>far)return false;
 }
 return true;
}
function sweep(model){
 const blocks=[];
 for(const {kind,points} of model.faces){
   if(['slab','threshold','seam','held'].includes(kind))continue;
   const ranges=[0,1,2].map(i=>points.map(p=>p[i]));
   blocks.push({kind,lo:ranges.map(v=>Math.min(...v)),hi:ranges.map(v=>Math.max(...v))});
 }
 return function hit(p,q,{low=.045,high=1,pad=.05}={}){
   a([p,q].every(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isFinite)));
   a([low,high,pad].every(Number.isFinite)&&low>=0&&high>low&&pad>=0);
   return blocks.find(b=>b.hi[2]>=low&&b.lo[2]<=high&&span(p,q,b.lo,b.hi,pad))?.kind||null;
 };
}
module.exports={sweep};
