'use strict';
// Raw plan pixels only. Neither travel samples nor proposed contours are
// evidence of wall ink. Displacements are in the native image's +x or +y.
const {PNG}=require(require.resolve('pngjs',{paths:[__dirname,
  require('node:path').join(require('node:os').homedir(),
    '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')]}));
const colors={supported:[0,224,187],clear:[255,32,109],shifted:[255,32,109],
  uncertain:[255,184,28],observed:[40,144,255]};
const round=n=>Math.round(100*n)/100;
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
function check(ok){if(!ok)throw Error('Invalid plan comparison')}

// Reject thin grid lines, solid black areas and multiple competing strokes.
// A long run of bright paper through the expected center is a discrepancy
// even when there is no convincing alternative wall nearby.
function profile(image,axis,along,expected){
  const start=Math.round(expected)-16;
  let ink=0,clear=true;
  const bands=[];
  for(let i=0;i<=32;i++){
    const [x,y]=axis===0?[start+i,along]:[along,start+i];
    check(x>=0&&x<image.width&&y>=0&&y<image.height);
    const p=4*(y*image.width+x);
    const light=(image.data[p]*3+image.data[p+1]*6+image.data[p+2])/10;
    if(Math.abs(start+i-expected)<=3&&light<135)clear=false;
    if(light<81){ink++;continue}
    if(ink>=3&&ink<=11&&i>ink)bands.push(start+i-(ink+1)/2-expected);
    ink=0;
  }
  return {bands,clear};
}

function measure(image,{from,to,opening=false},tolerance){
  check((from[0]===to[0])!==(from[1]===to[1]));
  const axis=from[0]===to[0]?0:1;
  const a=from[1-axis],b=to[1-axis];
  const probes=[];
  // Keep corners, end caps and posts out of the line estimate.
  for(let s=Math.ceil(Math.min(a,b)+4);s<=Math.max(a,b)-4;s++)
    probes.push(profile(image,axis,s,from[axis]));
  check(probes.length>=12);
  // Vote by scanline, not by pixel count. Adjacent furniture and hatching
  // often produce extra runs, but rarely line up over a whole edge.
  const marks=probes.flatMap(p=>p.bands);
  const votes=[...new Set(marks)].map(center=>({
    center,count:probes.filter(p=>p.bands.some(n=>Math.abs(n-center)<=1.75)).length
  })).sort((a,b)=>b.count-a.count);
  const peak=votes[0]?.center;
  const offset=median(marks.filter(n=>Math.abs(n-peak)<=1.75));
  const agreeing=probes.filter(p=>p.bands.some(n=>Math.abs(n-offset)<=1.75)).length;
  const competing=votes.some(v=>Math.abs(v.center-offset)>3.5&&v.count>=probes.length*.5);
  const clear=probes.filter(p=>p.clear).length;
  let state='uncertain',reason='mixed-ink';
  if(opening)reason='possible-opening';
  else if(competing)reason='multiple-strokes';
  else if(agreeing>=probes.length*2/3){
    state=Math.abs(offset)<=tolerance?'supported':'shifted';
    reason='parallel-stroke';
  }else if(clear>=probes.length*.78){
    state='clear';reason='no-dark-boundary';
  }
  return {from:from.map(round),to:to.map(round),axis,state,reason,
    samples:probes.length,agreeing,clear,
    offsetPx:reason==='parallel-stroke'?round(offset):null};
}

function compare(image,lines,tolerance){
  check(lines.length&&tolerance>=0&&tolerance<=3);
  const details=lines.map(edge=>measure(image,edge,tolerance));
  const comparison={edges:details.length,supported:0,shifted:0,clear:0,uncertain:0,maxOffsetPx:null};
  for(const edge of details){
    comparison[edge.state]++;
    if(edge.offsetPx!==null)comparison.maxOffsetPx=Math.max(comparison.maxOffsetPx,Math.abs(edge.offsetPx));
  }
  const status=comparison.shifted||comparison.clear?'flagged':comparison.uncertain?'unknown':'matched';
  return {status,comparison,details};
}

// Leave the reference panel untouched. Pair it with the registered trace.
// A displaced stroke is drawn separately so no automatic snapping occurs.
function overlay(image,details){
  const xs=details.flatMap(e=>[e.from[0],e.to[0]]),ys=details.flatMap(e=>[e.from[1],e.to[1]]);
  const left=Math.floor(Math.min(...xs))-20,top=Math.floor(Math.min(...ys))-20;
  const w=Math.ceil(Math.max(...xs))+21-left,h=Math.ceil(Math.max(...ys))+21-top;
  check(left>=0&&top>=0&&left+w<=image.width&&top+h<=image.height);
  const scale=Math.max(w,h)>220?3:4,gap=12,panel=w*scale;
  const out=new PNG({width:2*panel+gap,height:h*scale});
  const put=(x,y,color)=>out.data.writeUInt32BE(color,4*(y*out.width+x));
  for(let y=0;y<out.height;y++)for(let x=0;x<out.width;x++){
    const i=left+Math.floor((x%(panel+gap))/scale),j=top+Math.floor(y/scale);
    put(x,y,x>=panel&&x<panel+gap?0x142036ff:image.data.readUInt32BE(4*(j*image.width+i)));
  }
  function stroke({from,to,axis},offset,color){
    const rgb=Buffer.from([...colors[color],255]).readUInt32BE();
    const start=from.map((v,i)=>Math.round((v+(i===axis?offset:0)-[left,top][i]+.5)*scale));
    const length=Math.round((to[1-axis]-from[1-axis])*scale);
    for(let k=0;k<=Math.abs(length);k++)for(let d=-2;d<=2;d++){
      const p=start.slice();
      p[1-axis]+=k*Math.sign(length);
      p[axis]+=d;
      put(panel+gap+p[0],p[1],Math.abs(d)===2?0x142036ff:rgb);
    }
  }
  for(const edge of details)if(edge.state==='shifted')stroke(edge,edge.offsetPx,'observed');
  for(const edge of details)stroke(edge,0,edge.state);
  return PNG.sync.write(out);
}
module.exports={PNG,compare,overlay};
