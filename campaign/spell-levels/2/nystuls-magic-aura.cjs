'use strict';
// PHB 263. Change a reviewed detection result, never the subject's sheet,
// the observer's clearance, or the underlying school of a spell.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {object}=require('./arcane-lock.cjs');
const id='nystuls-magic-aura',day=86400;
const schools=['abjuration','conjuration','divination','enchantment','evocation','illusion','necromancy','transmutation'];
function inspect(s,q,o,scene,frame){
  const [target]=q.targets,u=subject(s,target),item=u.kind==='object';
  check(o.touch===true&&o.target===target&&u.place===o.place&&o.historyReviewed===true&&
    Number.isSafeInteger(o.day)&&o.day>=0&&typeof o.magical==='boolean');
  if(item){
    object(s,q,o,frame);
    check(!u.wornBy&&!u.heldBy&&!u.carriedBy&&o.mask===null);
  }else check(u.willing===true&&!u.dead);
  check(o.aura!==null||o.mask!==null);
  if(o.aura!==null)check(o.aura==='nonmagical'?o.magical:schools.includes(o.aura));
  if(o.mask!==null)check(Conditions.knownType(o.mask));
  const terms={aura:o.aura,mask:o.mask,object:item?u.instance:null};
  const history=s.auraHistory?.[q.actor]?.[target];
  const days=history&&history.day===o.day-1&&equal(history.terms,terms)?history.days+1:1;
  return {terms,day:o.day,days,target,positions:frame.positions};
}
function apply(s,c,d){
  const {terms,target,days,day:today}=d;
  ((s.auraHistory??={})[c.actor]??={})[target]={terms,day:today,days};
  s.effects.push({spell:id,target,instance:c.instance,caster:c.actor,rank:c.rank,concentration:false,
    start:s.clock,until:days>=30?null:s.clock+day,...terms});
}
function active(s,k){
  const u=s.units[k];
  if(!u||u.destroyed)return null;
  return s.effects.findLast(e=>e.spell===id&&e.target===k&&!e.suppressed&&Conditions.inTime(s,e)&&
    (e.object===null||e.object===u.instance))??null;
}
function detect(s,f){
  check(f.permitted===true);
  const r=active(s,f.id);
  if(!r)return f;
  if(f.kind==='type')return {...f,type:r.mask??f.type};
  check(f.kind==='magic');
  if(!r.aura)return f;
  return {...f,magical:r.aura!=='nonmagical',school:r.aura==='nonmagical'?null:r.aura};
}
module.exports=Object.freeze({...ceremony({id,level:2,casting:[1,'action'],range:['point','touch',null],
  target:{kind:'either',range:5,sight:false},duration:['timed','hour',24],
  material:'silk-square',inspect,apply}),detect,active});
