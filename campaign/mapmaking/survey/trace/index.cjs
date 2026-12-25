'use strict';
// Pixel flood produces an unapproved candidate only. Neither a filled pixel
// nor a reviewed outline grants movement or discovery.
const copy=x=>structuredClone(x);
const issue=(code,cause,severity='hold')=>({code,owner:'chat3',severity,subject:'boundary',cause,suggestedChange:'Review the calibrated source',evidenceRef:null});
function trace(plan,register,overrides={}){
 try {
  if(!plan||!register||register.status!=='measured'||!Array.isArray(register.samples))throw Error('invalid register');
  if(overrides.outline){
   if(overrides.approved!==true||overrides.sourceRevision!==plan.revision||overrides.room!==register.id)throw Error('unapproved override');
   const o=copy(overrides.outline);
   if(o.basis!=='reviewed-mask'||!Array.isArray(o.loops)||!o.loops.length)throw Error('invalid override');
   const sampled=plan.pixels ? trace(plan,register,{}) : null;
   return {version:1,value:{outline:o,samples:copy(register.samples),authority:'reviewed-override',
     ...(sampled?.value?.outline?{candidate:sampled.value.outline}:{})},
     findings:sampled?.findings??[issue('unscanned-override','No calibrated image was supplied','review')]};
  }
  const {width,height,pixels,seed,calibration}=plan;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<3||height<3||width*height>4000000||!(Array.isArray(pixels)||ArrayBuffer.isView(pixels))||pixels.length!==width*height||!Array.isArray(seed)||seed.length!==2||!seed.every(Number.isInteger)||!calibration||!Array.isArray(calibration.origin)||!Number.isFinite(calibration.step)||calibration.step<=0)throw Error('invalid calibrated raster');
  const [ox,oy]=seed, radius=plan.seedRadius??6;
  if(!Number.isInteger(radius)||radius<0||radius>16)throw Error('invalid seed radius');
  const candidates=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   const x=ox+dx,y=oy+dy;if(dx*dx+dy*dy>radius*radius||x<=0||y<=0||x>=width-1||y>=height-1)continue;
   if(pixels[y*width+x]>=96)candidates.push({x,y,d:dx*dx+dy*dy});
  }
  candidates.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);
  if(!candidates.length)throw Error('no light pixel near sample');
  const {x:sx,y:sy,d:seedDistance}=candidates[0];
  const seen=new Uint8Array(width*height),q=[sy*width+sx];seen[q[0]]=1;
  let escaped=false;
  for(let k=0;k<q.length;k++){const n=q[k],x=n%width,y=Math.floor(n/width);if(x===0||y===0||x===width-1||y===height-1){escaped=true;continue}for(const t of [n-1,n+1,n-width,n+width])if(!seen[t]&&pixels[t]>=96){seen[t]=1;q.push(t)}}
  if(escaped)return {version:1,value:{samples:copy(register.samples),authority:'candidate'},findings:[issue('open-boundary','Flood reached the image edge; a gap or threshold needs review')]};
  const edges=new Map(), add=(a,b)=>{const key=a.join(',');if(edges.has(key))throw Error('ambiguous contour junction');edges.set(key,b)};
  for(const n of q){const x=n%width,y=Math.floor(n/width);if(!seen[n-width])add([x,y],[x+1,y]);if(!seen[n+1])add([x+1,y],[x+1,y+1]);if(!seen[n+width])add([x+1,y+1],[x,y+1]);if(!seen[n-1])add([x,y+1],[x,y])}
  const loops=[];while(edges.size){const start=edges.keys().next().value,pts=[];let key=start;do{const b=edges.get(key);if(!b)throw Error('broken contour');edges.delete(key);const p=key.split(',').map(Number);pts.push(p.map((v,i)=>(v-calibration.origin[i])/calibration.step));key=b.join(',')}while(key!==start);loops.push(pts)}
  return {version:1,value:{outline:{basis:'raster-candidate',loops},samples:copy(register.samples),authority:'candidate',seed:{pixel:[sx,sy],distanceSquared:seedDistance}},findings:[issue('candidate-review','Furniture and ink can obscure boundaries','review')]};
 }catch(e){return {version:1,value:null,findings:[issue(e.message==='ambiguous contour junction'?'ambiguous-contour':'invalid-input',e.message)]}}
}
module.exports=Object.freeze({trace});
