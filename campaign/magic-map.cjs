'use strict';
// Optional presentation only. The finished session view is trusted input.
// Never accept witness rows from a peer or produce a cue from geometry.
const limits=require('./reply-limits.cjs');
const {max,negotiate,identity,context,bound,dense,owner,allowed,bytes,read,supportsActor}=
  require('../game/magic-map-wire.js');
// Optional private host input. Each positive result covers one public cue.
// A segment is a whole witnessed corridor, including both endpoints. A
// surface fragment is already clipped by the authority, never a hull.
function located(r,c,ctx){
  if(!bound(r,ctx.head)||r.disclosed!==true||r.phase!==c.phase)return null;
  const id=c.id;
  switch(r.mode){
    case 'recipient':return {id,actor:ctx.party.findIndex(p=>p.slot===r.slot)};
    case 'impact':return r.approved===true?{id,point:r.point}:null;
    case 'path':{
      if(!Array.isArray(r.segments)||!r.segments.length)return null;
      if(c.phase!=='block'&&!dense(r.segments,c.count))return null;
      const legs=[];
      for(const s of r.segments){
        if(s?.disclosed!==true||s.clear!==true)return null;
        if(s.blocked===true){
          // Never read an intended destination or a concealed continuation.
          if(c.phase!=='block'||legs.length||s.stopDisclosed!==true)return null;
          return {id,legs:[[s.from,s.stop]]};
        }
        if(s.blocked!==false||c.phase==='block')return null;
        legs.push([s.from,s.to]);
      }
      return {id,legs};
    }
    case 'surface':{
      if(!dense(r.fragments,1,max.faces)||!r.fragments.every(f=>f?.disclosed===true&&
        f.clipped===true&&dense(f.points,3)))return null;
      return {id,faces:r.fragments.map(f=>f.points.slice())};
    }
    default:return null;
  }
}
function project(view,witnesses=[]){
  try{
    const ctx=context(view);
    if(!ctx||!dense(witnesses,0,max.items))return null;
    const items=[];
    for(const c of ctx.cues){
      const matches=witnesses.filter(r=>r?.id===c.id);
      const item=owner(c)?{id:c.id,actor:0}:matches.length===1?located(matches[0],c,ctx):null;
      if(!item||!allowed(item,c,ctx))continue;
      if(bytes({...ctx.head,items:[...items,item]})<=max.bytes)items.push(item);
    }
    return items.length?{...ctx.head,items}:null;
  }catch{return null}
}
function attach(view,peer,budget=limits.file,witnesses=[]){
  if(!view||typeof view!=='object')return view;
  let base=view;
  if(Object.hasOwn(base,'magicMap')){base={...view};delete base.magicMap}
  try{
    if(!negotiate(peer).magicMap||!Number.isSafeInteger(budget.session))return base;
    const magicMap=project(base,witnesses);
    if(!magicMap)return base;
    const out={...base,magicMap};
    return bytes(out)<=budget.session?out:base;
  }catch{return base}
}
module.exports=Object.freeze({max,negotiate,identity,read,project,attach,supportsActor});
