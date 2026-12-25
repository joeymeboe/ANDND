'use strict';
// Public cross-branch comparison only. Feed host witnesses through the
// assembled reader and player. Reuse their resolved world frames unchanged
// for simultaneous vs isolated draws on one orbit and one camera sweep.
const F=require('./overnight-magic-map-fixtures.cjs'),host=require('../campaign/magic-map.cjs');
function packet(width){
  const {vines,wall,block}=F.shapes(),v=block.v,o=v.frame.orbit;
  v.frame.width=width;
  // A taller synthetic wall covers the complete group viewed from +Y.
  o.xyz=[[-1,-1,-.04],[4,-1,-.04],[4,5,-.04],[-1,5,-.04],
    [-2,4.3,-.04],[5,4.3,-.04],[5,4.3,7],[-2,4.3,7]];
  o.cuts=[[0,1]];o.tri[2][4]=o.tri[3][4]=0;
  v.magic.active=[F.ward().magic.active[0],vines.v.magic.active[0],wall.v.magic.active[0]];
  const witnesses=[vines,wall,block].map(f=>({...f.row,...host.identity(v)}));
  return host.attach(v,F.peer,undefined,witnesses);
}
async function compare(v){
  const check=(ok,reason)=>{if(!ok)throw Error(reason)};
  const f=v.frame,w=f.width,h=f.height,items=MagicMap.read(v)?.items;
  check(items?.length===4,'join');
  const board=document.createElement('div'),slot=document.createElement('div');
  document.body.replaceChildren(board,slot);
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  for(const view of f.views)view.image=c.toDataURL();
  const room=RoomView.mount(board,f,()=>{throw Error('unexpected input')},{view:v});
  check(await room.ready,'mount');
  let resolved,shown,poses;
  const observed={...room,effects(callback){
    const paint=(pen,frame)=>{shown=frame.mapShown.slice();callback(pen,frame)};
    paint.worldFrames=(party,points)=>{
      poses=party;
      return resolved=callback.worldFrames(party,points);
    };
    return room.effects(paint);
  }};
  slot.innerHTML=MagicPlayer.html(v);
  const player=MagicPlayer.mount(slot,v,{fresh:true,room:observed,still:true});
  await Promise.resolve();
  check(resolved?.length===4&&shown?.length===4&&slot.querySelector('.magic-on-map'),'placement');
  player.dispose();room.dispose();
  const orbit=RoomOrbit.create(f.orbit,w,h,f.floor),point=i=>orbit.world(f.orbit.points[i]);
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  for(const item of items){
    const frame=resolved.find(a=>a.cue.id===item.id);
    if(item.legs)check(same(item.legs,[[0,3]])&&same(frame.from,point(0))&&same(frame.targets,[point(3)]),'stop');
    else if(item.faces)check(same(frame.pieces,item.faces.map(tri=>tri.map(point))),'mask');
    else check(same(frame.point,point(0).map((x,i)=>i===2?x+.48:x)),'actor');
  }
  const gl=WebGLRenderingContext.prototype,upload=gl.bufferData;
  let trace;
  gl.bufferData=function(k,data,usage){
    if(usage===this.STREAM_DRAW&&k===this.ARRAY_BUFFER)
      trace.push(JSON.stringify(Array.from(data).filter((_,i)=>i%5<3)));
    return upload.apply(this,arguments);
  };
  function draw(frames){
    const ids=[];trace=[];
    orbit.draw(ctx,poses,frames,ids);
    check(same(ids,frames.map(f=>f.cue.id)),'order');
    return {trace,pixels:ctx.getImageData(0,0,w,h).data};
  }
  try{
    const counts=[];
    orbit.rotate(-.63*w/(2*Math.PI),0);
    for(let k=0;k<3;k++){
      if(k===1){orbit.rotate(w/2,0);orbit.zoom(1.45)}
      if(k===2){orbit.rotate(.06*w,13);orbit.pan(5,-3)}
      const naked=draw([]),separate=resolved.flatMap(frame=>draw([frame]).trace);
      const group=draw(resolved);
      check(group.trace.length===12&&same(group.trace.sort(),separate.sort()),'union');
      let changed=0;
      for(let i=0;i<naked.pixels.length;i+=4)
        if([0,1,2,3].some(j=>naked.pixels[i+j]!==group.pixels[i+j]))changed++;
      check(k?changed>0:changed===0,'coverage');
      counts.push(changed);
    }
    return {width:w,synthetic:true,items:4,pieces:12,vertexDifferences:0,changedPixels:counts};
  }finally{gl.bufferData=upload;orbit.dispose()}
}
module.exports=async(browser,url,width)=>{
  const p=await browser.newPage({offline:true,viewport:{width,height:width===320?568:844}});
  try{
    await p.goto(url);
    console.log(JSON.stringify(await p.evaluate(compare,packet(width))));
  }finally{await p.close()}
};
