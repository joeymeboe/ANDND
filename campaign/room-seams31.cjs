// Desktop authoring only. A calibrated window is never a passage or a permit.
// Keys identify the source square independently of its current render window.
'use strict';
const a=require('node:assert/strict'),crypto=require('node:crypto');
const pin=s=>crypto.createHash('sha256').update(s).digest('hex');
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);
function limits(frame){
 const f=frame||{},[w,h]=pair(f.extent)?f.extent:[0,0];
 if(w<3||h<3||w>512||h>512)return {strategy:'extentReview'};
 if(f.feet!==5)return {strategy:'scaleReview'};
 if(!Array.isArray(f.pixelSize)||f.pixelSize.length!==2||!f.pixelSize.every(v=>Number.isFinite(v)&&v>=8)||
   !Number.isFinite(f.tolerance)||f.tolerance<0||f.tolerance>4||
   !Number.isFinite(f.residual)||f.residual<0||f.residual>f.tolerance)return {strategy:'measureAgain'};
 const [x,y]=f.pixelSize;
 if(Math.abs(x-y)*Math.min(16,Math.max(w,h))>f.tolerance+1e-8)return {strategy:'spanReview'};
 const windows=Math.ceil(w/16)*Math.ceil(h/16);
 return {strategy:windows===1?'single':'partition',windows};
}
function inventory(rows){
 const totals={frames:0,windows:0,single:0,partition:0,extentReview:0,scaleReview:0,measureAgain:0,spanReview:0};
 for(const {frame} of rows){
   const plan=limits(frame);
   totals.frames++;totals[plan.strategy]++;totals.windows+=plan.windows||0;
 }
 return totals;
}
module.exports={limits,inventory};
if(require.main===module){
 try{
   const doc=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
   a(doc.grids&&typeof doc.grids==='object'&&!Array.isArray(doc.grids));
   const totals=inventory(Object.values(doc.grids));a(totals.frames>0);
   console.log(JSON.stringify(totals));
   console.log('Extent and span screening only. No occupancy, adjacency, path or scale approval.');
 }catch{console.error('No valid frame inventory.');process.exitCode=1}
}

// Reconcile a room_tiles.register result against the independent source rows.
// This is a flat static walk audit. It must never resolve tactical occupancy,
// height changes, travel time, permissions or a transfer to another floor.
function seamIndex(register,{region,revision,frame,rows}){
 const check=ok=>a(ok,'Source and window register disagree');
 check(register?.format==='andnd.tile-index.1'&&register.surveyed===true);
 check(typeof region==='string'&&region&&Number.isSafeInteger(revision)&&revision>0);
 check(frame&&typeof frame.level==='string'&&frame.level.length>0);
 a.deepEqual(register.frame,frame);
 const plan=limits(frame),[w,h]=frame.extent;
 check(plan.windows&&plan.windows===register.parts.length);
 check(Array.isArray(rows)&&rows.length===h&&rows.every(r=>typeof r==='string'&&r.length===w&&/^[.#lf~]+$/.test(r)));
 check(Array.isArray(frame.origin)&&frame.origin.length===2&&frame.origin.every(Number.isFinite));
 rows=rows.slice();
 const source=pin(JSON.stringify([region,revision,frame.level,frame.origin,frame.pixelSize,frame.north,rows]));
 const byCell=new Array(w*h),byTile=new Map();
 for(const p of register.parts){
   check(pair(p.tile)&&pair(p.first)&&pair(p.end));
   const [x,y]=p.first,[right,bottom]=p.end;
   check(x>=0&&y>=0&&right<=w&&bottom<=h&&p.tile.every(n=>n>=0));
   const key=p.tile.join(',');
   check(!byTile.has(key)&&p.scale.tolerance===frame.tolerance);
   byTile.set(key,p);
   const [dx,dy]=[right-x,bottom-y];
   for(const [i,n] of [dx,dy].entries()){
     const span=p.scale[i?'y':'x'];
     check(n>=3&&n<=16&&span.length===3&&span[0]===n&&span[2]===n*5&&span[1]>=8*n);
     check(Math.abs(span[1]-n*frame.pixelSize[i])<=2*frame.tolerance+1e-8);
     check(Math.abs(p.source_origin[i]-(frame.origin[i]+p.first[i]*frame.pixelSize[i]))<=1e-8);
   }
   check(Math.abs(p.scale.x[1]/dx-p.scale.y[1]/dy)*Math.max(dx,dy)<=frame.tolerance+1e-8);
   check(p.rows.length===dy);
   const tile=p.tile.slice();
   for(let r=y;r<bottom;r++){
     check(p.rows[r-y]===rows[r].slice(x,right));
     for(let q=x;q<right;q++){
       const i=q+w*r;
       check(!byCell[i]);byCell[i]={tile,local:[q-x,r-y]};
     }
   }
 }
 check(!byCell.includes(undefined));
 for(const p of byTile.values()){
   const [i,j]=p.tile,[x,y]=p.first;
   const left=byTile.get((i-1)+','+j),up=byTile.get(i+','+(j-1));
   check(i===0?x===0:left&&left.end[0]===x&&left.first[1]===y&&left.end[1]===p.end[1]);
   check(j===0?y===0:up&&up.end[1]===y&&up.first[0]===x&&up.end[0]===p.end[0]);
 }
 const walkable=(q,r)=>'.~'.includes(rows[r]?.[q]??'!');
 function address(p){
   check(pair(p)&&p[0]>=0&&p[0]<w&&p[1]>=0&&p[1]<h);
   return {source,at:[...p],...structuredClone(byCell[p[1]*w+p[0]])};
 }
 function price(from,to){
   const [x,y]=from,[q,r]=to;
   check(Math.max(Math.abs(q-x),Math.abs(r-y))===1&&walkable(x,y)&&walkable(q,r)&&walkable(x,r)&&walkable(q,y));
   return rows[r][q]==='~'?10:5;
 }
 const remaining=new Map();
 for(let i=0;i<w*h;i++){
   const x=i%w,y=Math.floor(i/w);
   if(!walkable(x,y))continue;
   for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
     const q=x+dx,r=y+dy;
     if(!walkable(q,r)||!walkable(x,r)||!walkable(q,y)||byCell[i].tile===byCell[r*w+q].tile)continue;
     remaining.set(i+'>'+(r*w+q),price([x,y],[q,r]));
   }
 }
 const seams=remaining.size;
 for(const e of register.seams){
   const [x,y]=address(e.start).at,[q,r]=address(e.end).at,id=(x+y*w)+'>'+(q+r*w);
   check(remaining.has(id)&&remaining.get(id)===e.baseFeet);remaining.delete(id);
 }
 check(!remaining.size);
 function route(start,path){
   a.deepEqual(address(start.at),start);
   check(walkable(...start.at));
   let current=start,feet=0,changes=0;
   for(const p of path){
     const next=address(p);
     feet+=price(current.at,next.at);
     if(next.tile.join()!==current.tile.join())changes++;
     current=next;
   }
   return {address:current,feet,changes};
 }
 return {source,cells:w*h,seams,windows:byTile.size,address,route};
}
module.exports.seamIndex=seamIndex;
