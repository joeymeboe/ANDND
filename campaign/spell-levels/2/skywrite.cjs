'use strict';
// XGE p. 165. A stationary message reference, not a broadcast of the
// private table. Check present sight and literacy for each observer.
const {privateRule}=require('./silence.cjs');
const {check,choice,sync,valid}=require('../../spell-rulings/host.cjs');
const {text,localSenses}=require('../../spell-rulings/knowledge.cjs');
const {cloud}=require('../../spell-rulings/senses.cjs');
const {hash}=require('../../spell-world/surfaces.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='skywrite';
function approved(s,actor,key){
  const m=choice(s.skyMessages,key);
  check(m.author===actor&&m.reviewed===true&&valid(m.language)&&text(m.words).split(/\s+/u).length<=10);
  return hash([actor,key,m.language,m.words]);
}
const rule=privateRule({id,range:['point','sight',null],duration:['timed','hour',1],
  inspect(s,a,f,scene){
    check(a.skyReviewed===true&&a.visibleSky===true&&typeof a.strongWind==='boolean'&&
      !localSenses(s,a.actor).blinded);
    const point=f.cell(a.skyPoint),ray=scene.ray(s.units[a.actor].position,point);
    check(scene.knownPoint(a.actor,point)&&ray?.clear===true&&ray.visible===true);
    return {place:f.place,point,message:a.message,digest:approved(s,a.actor,a.message),strongWind:a.strongWind};
  },
  apply(s,r,{strongWind,...data}){
    if(strongWind){s.effects=s.effects.filter(x=>x!==r);s.last.local.dispersed=true;return}
    Object.assign(r,data,{anchor:true,visibleSkyAtCast:true,stationary:true});
  }});
function read(s,e,scene){
  sync(s,e);
  const r=s.effects.find(x=>x.spell===id&&x.instance===e.instance&&inTime(s,x)&&!x.suppressed);
  if(!r||e.permitted!==true||e.canSee!==true||e.strongWind!==false||s.units[e.actor].place!==r.place)return null;
  check(scene.revision===s.revision&&r.place===scene.id&&approved(s,r.caster,r.message)===r.digest);
  const from=s.units[e.actor].position,ray=scene.ray(from,r.point);
  if(!scene.knownPoint(e.actor,r.point)||ray?.clear!==true||ray.visible!==true)return null;
  return cloud(s,r.caster,r.instance,s.skyMessages,e);
}
function disperse(s,e){
  sync(s,e);
  const r=s.effects.find(x=>x.spell===id&&x.instance===e.instance&&inTime(s,x)&&!x.suppressed);
  check(r&&e.place===r.place&&e.reviewed===true&&e.kind==='wind'&&e.strongWind===true&&
    !s.pending&&!s.interrupt&&!s.focusSave&&!s.review);
  const n=structuredClone(s);n.effects.splice(s.effects.indexOf(r),1);
  n.revision++;return Links.reconcile(s,n);
}
module.exports=Object.freeze({...rule,read,disperse});
