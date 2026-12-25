// XGE 2014 rules, p. 152. One measured five-foot cube. A burning object,
// its current fire and a timed visual effect have distinct identities.
'use strict';
const {check,subject,valid,stamp}=require('../../spell-rulings/host.cjs');
const {define}=require('../../spell-world/elements.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const id='control-flames';
function object(s,k,place,position){
  const u=subject(s,k);
  check(u.kind==='object'&&stamp(u.instance)&&u.place===place&&u.destroyed===false&&
    key(u.position)===key(position)&&Object.values(s.units).filter(x=>
      x.kind==='object'&&x.instance===u.instance).length===1);
  const holders=[u.heldBy,u.carriedBy,u.wornBy].filter(x=>x!=null);
  check(new Set(holders).size<=1);
  if(holders.length){
    const holder=subject(s,holders[0]);
    check(holder.kind!=='object'&&holder.place===place&&key(holder.position)===key(position));
  }
  return u;
}
function flame(s,k,place,position){
  const u=object(s,k,place,position);
  check(u.normalFlame===true&&u.burning===true&&stamp(u.flameSerial));
  return {token:k,object:u.instance,serial:u.flameSerial};
}
function visible(scene,actor,k,p){
  check(scene.known(actor,k)&&scene.entities.some(x=>
    x.id===k&&x.kind==='object'&&key(x.position)===key(p)));
}
function matching(s,e){
  const f=e.element,u=s.units[f?.token];
  return !!u&&u.kind==='object'&&u.burning===true&&u.normalFlame===true&&
    u.destroyed===false&&u.instance===f.object&&u.flameSerial===f.serial;
}
// Call in the same host revision after another effect puts a fire out.
// An ordinary relight gets a fresh serial, even on the very same torch.
function reconcile(s){
  const next=structuredClone(s);
  next.effects=next.effects.filter(e=>e.spell!==id||matching(s,e));
  return next;
}
function inspect(s,q,scene,o){
  const {mode,token,place}=o,p=q.point;
  check(o.visible===true&&o.fits===true&&['extend','quench','light','shape'].includes(mode));
  visible(scene,q.actor,token,p);
  const source=flame(s,token,place,p);
  if(mode==='extend'){
    const d=o.direction;
    check(o.fuelReviewed===true&&o.ordinaryFuel===true&&[d.q,d.r,d.z].every(Number.isSafeInteger));
    const map=graph(restricted(s,place));
    const to=map.position({q:p.q+d.q,r:p.r+d.r,z:(p.z??0)+d.z});
    const edge=map.edge(p,to);
    check(distance(p,to)===5&&edge?.spread&&edge.feet===5);
    visible(scene,q.actor,o.fuel,to);
    const u=object(s,o.fuel,place,to);
    check(u.heldBy==null&&ignite({...u}));
    return {timed:false,mode,source,to,fuel:o.fuel,fuelInstance:u.instance};
  }
  if(mode==='quench'){
    check(o.complete===true);
    const flames=[];
    for(const [k,u] of Object.entries(s.units)){
      if(u.kind!=='object'||u.place!==place||!u.burning||u.destroyed||key(u.position)!==key(p))continue;
      check(typeof u.normalFlame==='boolean');
      if(u.normalFlame)flames.push(flame(s,k,place,p));
    }
    check(flames.some(f=>f.token===token));
    return {timed:false,mode,source,flames};
  }
  // The host chooses from a reviewed palette and symbol library. Do not
  // accept scripts, raw descriptions or compound a repeated alteration.
  check(o.appearanceReviewed===true);
  const existing=s.effects.filter(t=>t.spell===id&&t.element?.token===token&&
    inTime(s,t)&&matching(s,t));
  if(mode==='light'){
    const {areaFactor=1,color=null}=o;
    check([0.5,1,2].includes(areaFactor)&&(color===null||valid(color))&&(areaFactor!==1||color!==null));
    check(!existing.some(x=>x.element.light&&((color&&x.element.light.color)||
      (areaFactor!==1&&x.element.light.areaFactor!==1))));
    return {timed:true,mode,source,light:{areaFactor,color}};
  }
  const {form,symbol,animation}=o;
  check(!existing.some(x=>x.element.shape)&&o.simple===true&&['object','creature','place'].includes(form)&&
    valid(symbol)&&valid(animation));
  return {timed:true,mode,source,shape:{form,symbol,animation}};
}
function apply(s,c,data,link){
  if(link){
    const {mode,source}=data;
    Object.assign(link.element,{object:source.object,serial:source.serial,[mode]:data[mode]});
    return;
  }
  if(data.mode==='quench'){
    for(const {token} of data.flames){
      s.units[token].burning=false;
      delete s.units[token].flameSerial;
    }
  }else{
    const u=s.units[data.fuel];
    check(u.instance===data.fuelInstance&&ignite(u));
    u.normalFlame=true;u.flameSerial='spark-'+c.instance;
  }
  const changed=data.mode==='quench'?data.flames.map(f=>f.token):[data.fuel];
  s.effects=s.effects.filter(t=>t.spell!==id||!changed.includes(t.element?.token));
}
const rule=define({id,range:60,cap:3,inspect,apply});
function active(s,place,token){
  return rule.active(s,place,token).filter(e=>matching(s,e)&&s.units[e.element.token].place===place);
}
// This private projection modifies the measured areas, never the radius.
// Visibility and light occlusion are determined by the scene host.
function presentation(s,place,token){
  check(valid(token));
  const rows=active(s,place,token);
  if(!rows.length)return null;
  let factor=1,color=null,shape=null;
  for(const {element:e} of rows){
    if(e.light?.color)color=e.light.color;
    if(e.light&&e.light.areaFactor!==1)factor=e.light.areaFactor;
    if(e.shape)shape=structuredClone(e.shape);
  }
  return {brightAreaFactor:factor,dimAreaFactor:factor,color,shape};
}
module.exports=Object.freeze({...rule,active,presentation,reconcile});
