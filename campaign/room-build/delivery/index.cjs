'use strict';
// Desktop only. The observation reader must authorize the entire visible
// slice, markers and routes before calling this adapter, including on hits.
const {createHash}=require('node:crypto');
const {measure}=require('../render/indexed-png.cjs');
const check=ok=>{if(!ok)throw Error('Room frame unavailable')};
const text=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/[\0-\x1f\x7f]/.test(s);
const index=(n,length)=>Number.isInteger(n)&&n>=0&&n<length;
const revision=n=>Number.isSafeInteger(n)&&n>=0;

// Copy only phone fields. Neither action names nor projected points survive
// between frames. Labels and badges reference the very same current choice.
function controls(size,actors,portals,actions){
  check(Array.isArray(actors)&&actors.length&&Array.isArray(portals)&&portals.length<=64);
  const point=id=>{check(index(id,size));return id};
  const optional=id=>id===null?null:point(id);
  const slots=Array.from(actors,optional);
  check(slots.some(id=>id!==null));
  const ids=new Set();
  let count=0;
  const exits=Array.from(portals,p=>{
    const {available,label,choice}=p;
    check(!p.hidden&&!p.secret&&p.visible!==false&&p.discovered!==false&&
      typeof available==='boolean'&&text(label,256));
    const badge={at:optional(p.at),point:point(p.point)};
    if(!available||p.disabled)return {...badge,available:false,label,steps:[]};
    check(text(choice,128)&&!ids.has(choice)&&
      actions.filter(a=>a.id===choice).length===1&&actions.some(a=>a.id===choice&&a.label===label));
    ids.add(choice);
    check(Array.isArray(p.steps)&&(count+=p.steps.length)<=4096);
    const steps=Array.from(p.steps,step=>{
      check(index(step.actor,slots.length)&&slots[step.actor]!==null);
      return {actor:step.actor,point:point(step.point)};
    });
    return {...badge,choice,available,label,steps};
  });
  return {actors:slots,portals:exits};
}

function create(render){
  // Keep just one pair in this host reader. A different session, actor,
  // width, scene or approved slice replaces it. Walking can reuse the pair.
  let entry=null,generation=0;
  function clear(){entry=null;generation++}

  function frame(request,limits){
    const ticket=++generation;
    try{
      const {stamp,current,signal,house,session,visible,scene,width,anchors,actors,portals}=request;
      const {play,actor,head,revision:turn}=stamp;
      function fresh(){
        const live=current();
        check(live.play===play&&live.actor===actor&&live.head===head&&live.revision===turn&&
          house.head===head&&house.actor===actor&&session.actor===actor&&
          !session.paused&&(!session.encounter||request.terrainOnly===true&&portals.length===0)&&
          !signal?.aborted&&ticket===generation);
      }
      fresh();
      check(text(play,128)&&text(head,128)&&text(actor,128)&&revision(turn)&&
        (text(scene,256)||revision(scene))&&(width===320||width===390)&&visible?.version===1&&
        Array.isArray(anchors)&&anchors.length>0&&anchors.length<=8192);
      const input=controls(anchors.length,actors,portals,session.actions);
      // The renderer always delivers both rotations together in fixed order.
      const key=createHash('sha256').update(JSON.stringify([play,actor,scene,width,visible])).digest('hex');
      if(entry&&(entry.key!==key||turn<entry.turn||turn===entry.turn&&entry.head!==head))entry=null;
      const pair=entry?.pair??render(visible,width);
      check(pair.width===width&&pair.height===276);
      const views=Array.from(pair.views(anchors),({image,points})=>{
        check(Array.isArray(points)&&points.length===anchors.length);
        return {image,points:Array.from(points,p=>{
          check(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
            p[0]>=0&&p[0]<width&&p[1]>=0&&p[1]<276);
          return [p[0],p[1]];
        })};
      });
      const result={width,height:pair.height,actors:input.actors,views,portals:input.portals};
      check(measure(result,house,session,limits).fits);
      fresh();
      entry={key,turn,head,pair};
      return result;
    }catch{
      // Never reuse the prior frame, retry a command or replace text on failure.
      if(ticket===generation)clear();
      return null;
    }
  }
  return Object.freeze({frame,clear});
}
module.exports=Object.freeze({create});
