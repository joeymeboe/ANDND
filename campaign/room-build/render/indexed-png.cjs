// The input is a fully opaque, already authorized RGB(A) raster at phone
// resolution. Never train a shared palette on another view or projection.
'use strict';
const {deflateSync,crc32}=require('node:zlib');
const {file}=require('../../reply-limits.cjs');
const H=276;
function check(ok){if(!ok)throw Error('Unusable room raster')}

function chunk(tag,data){
  const out=Buffer.alloc(12+data.length);
  out.writeUInt32BE(data.length);out.write(tag,4,4,'ascii');data.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function png(width,rows,palette){
  const header=Buffer.alloc(13);
  header.writeUInt32BE(width);header.writeUInt32BE(H,4);
  header[8]=8;header[9]=palette?3:2;
  const parts=[Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header)];
  if(palette)parts.push(chunk('PLTE',palette));
  parts.push(chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0)));
  return Buffer.concat(parts);
}
function admit(width,rgba){
  check((width===320||width===390)&&ArrayBuffer.isView(rgba)&&
    (rgba instanceof Uint8Array||rgba instanceof Uint8ClampedArray)&&rgba.length===width*H*4);
}
function opaque(width,rgba){
  admit(width,rgba);
  const rgb=Buffer.alloc(H*(width*3+1));
  for(let i=0,j=0;i<rgba.length;i+=4){
    if(i%(width*4)===0)j++;
    check(rgba[i+3]===255);
    rgb[j++]=rgba[i];rgb[j++]=rgba[i+1];rgb[j++]=rgba[i+2];
  }
  return png(width,rgb);
}
// Preserve common exact shades first. Otherwise coarse color bins create
// rings in large, nearly flat gradients. The remaining budget goes to
// material changes, highlights and anti-aliased edges.
const rgb=(a,i)=>(a[i]<<16)|(a[i+1]<<8)|a[i+2];
function frequent(rgba,limit){
  const counts=new Map(),slots=new Map();
  for(let i=0;i<rgba.length;i+=4){
    const id=rgb(rgba,i);
    counts.set(id,(counts.get(id)??0)+1);
  }
  const common=[...counts].filter(row=>row[1]*4096>=rgba.length)
    .sort((a,b)=>b[1]-a[1]||a[0]-b[0]).slice(0,Math.floor(limit/5));
  for(const [id] of common)slots.set(id,slots.size);
  return slots;
}
// Six significant bits per channel bound the work on large gradients.
// Keep the true channel means, including faint cool shadows and warm lights.
const key=(r,g,b)=>((r>>2)<<12)|((g>>2)<<6)|(b>>2);
function histogram(rgba,slots){
  const table=new Map();
  for(let i=0;i<rgba.length;i+=4){
    const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
    check(rgba[i+3]===255);
    if(slots.has(rgb(rgba,i)))continue;
    const id=key(r,g,b);
    let cell=table.get(id);
    if(!cell){cell={id,n:0,c:[0,0,0]};table.set(id,cell)}
    cell.n++;cell.c[0]+=r;cell.c[1]+=g;cell.c[2]+=b;
  }
  for(const cell of table.values()){
    for(let i=0;i<3;i++)cell.c[i]/=cell.n;
    cell.weight=Math.pow(cell.n,.82);
  }
  return [...table.values()];
}
const importance=[.95,1.25,.8];
function group(cells){
  const sum=[0,0,0],square=[0,0,0];
  let weight=0;
  for(const cell of cells){
    weight+=cell.weight;
    for(let i=0;i<3;i++){
      const value=cell.c[i],v=value*cell.weight;
      sum[i]+=v;square[i]+=v*value;
    }
  }
  const mean=sum.map(v=>v/weight);
  const error=square.map((v,i)=>Math.max(0,v-sum[i]*mean[i])*importance[i]);
  const axis=error.indexOf(Math.max(...error));
  return {cells,axis,mean,error:cells.length===1?0:error[axis]};
}
function partition(hist,limit){
  const boxes=[group(hist)];
  while(boxes.length<limit){
    let j=0;
    for(let k=1;k<boxes.length;k++)if(boxes[k].error>boxes[j].error)j=k;
    const {cells,axis,mean,error}=boxes[j];
    if(!error)break;
    const lo=[],hi=[];
    for(const p of cells)(p.c[axis]<mean[axis]?lo:hi).push(p);
    check(lo.length&&hi.length);
    boxes[j]=group(lo);boxes.push(group(hi));
  }
  return boxes.map(b=>b.mean.map(Math.round));
}
// Reassignment smooths the boundaries left by the axis-aligned boxes.
// No error diffusion across a silhouette, text anchor or masked edge.
function indexed(width,rgba,colors=240){
  admit(width,rgba);
  check(Number.isInteger(colors)&&colors>=2&&colors<=256);
  const slots=frequent(rgba,colors),bins=histogram(rgba,slots);
  const palette=Array.from(slots.keys(),id=>[id>>16,(id>>8)&255,id&255]);
  if(bins.length)palette.push(...partition(bins,colors-slots.size));
  const lookup=new Uint8Array(1<<18);
  for(const {id,c} of bins){
    let best=Infinity;
    for(let j=0;j<palette.length;j++){
      const p=palette[j];
      const error=importance[0]*(c[0]-p[0])**2+importance[1]*(c[1]-p[1])**2+importance[2]*(c[2]-p[2])**2;
      if(error<best){best=error;lookup[id]=j}
    }
  }
  const pixels=Buffer.alloc(H*(width+1));
  for(let i=0,j=0;i<rgba.length;i+=4){
    if(i%(4*width)===0)j++;
    pixels[j++]=slots.get(rgb(rgba,i))??lookup[key(rgba[i],rgba[i+1],rgba[i+2])];
  }
  return png(width,pixels,Buffer.from(palette.flat()));
}
function image(width,rgba,colors){
  return 'data:image/png;base64,'+indexed(width,rgba,colors).toString('base64');
}
const bytes=o=>Buffer.byteLength(JSON.stringify(o),'utf8');
// Measure before the ordinary fallback. Both outer structures contain a
// frame directly. Neither contains the other wrapper.
function measure(frame,house,session,limits=file){
  check([320,390].includes(frame?.width)&&frame.height===H&&frame.views?.length===2&&
    frame.views.every(v=>Array.isArray(v.points)&&v.points.length>0&&
      typeof v.image==='string'&&v.image.startsWith('data:image/png;base64,iVBOR'))&&
    Array.isArray(frame.portals)&&Array.isArray(frame.actors)&&house&&session&&
    Object.hasOwn(house,'frame')&&Object.hasOwn(session,'frame'));
  const frameBytes=bytes(frame),houseBytes=bytes({...house,frame}),sessionBytes=bytes({...session,frame});
  return {frameBytes,houseBytes,sessionBytes,
    fits:frameBytes<=limits.frame&&houseBytes<=limits.house&&sessionBytes<=limits.session};
}
module.exports=Object.freeze({image,indexed,opaque,measure});
