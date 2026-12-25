// Fizban's Treasury of Dragons p. 19. Only actual caster movement produces
// the trail. A paid cast, rotation, stationary turn or another mover does not.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const stride=require('../../spell-world/stride.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const R=require('../../spell-world/recurring.cjs');
const id='ashardalons-stride';
function active(s,actor){
  return s.effects.find(x=>x.caster===actor&&x.spell===id&&x.concentration&&!x.suppressed&&inTime(s,x));
}
function mobility(s,actor){
  const src=active(s,actor);
  return {extra:src?20+5*(src.rank-3):0,preventsOpportunity:!!src};
}
function begin(s,actor,base){
  check(Number.isSafeInteger(base)&&base>=0);
  const n=S.localStep(s,s.units[actor].place,t=>({world:stride.begin(t,actor,base+mobility(t,actor).extra)})).world;
  n.stride.walkingBase=base;return n;
}
function refresh(s){
  const {subject:k,walkingBase:base,spent}=s.stride;
  check(Number.isSafeInteger(base)&&base>=0);
  const speed=base+mobility(s,k).extra;
  // Expenditure above the original speed remains spent after losing focus.
  const staged={...s,stride:{...s.stride,base:Math.max(speed,spent)}};
  const n=S.localStep(staged,s.units[k].place,t=>({world:stride.refresh(t)})).world;
  if(spent>=speed)n.units[k].remaining=0;
  return n;
}
function create(s,source){
  check(Number.isSafeInteger(s.turnNo));
  source.heated={};
  if(s.stride?.subject===source.caster){
    s.stride.walkingBase??=s.stride.base;
    const n=refresh(s);s.stride=n.stride;s.units=n.units;
  }
}
function loose(u){
  if(u.kind!=='object')return !u.dead;
  check(['heldBy','wornBy','carriedBy'].every(k=>Object.hasOwn(u,k)));
  return !u.destroyed&&!u.heldBy&&!u.wornBy&&!u.carriedBy;
}
function step(s,e,scene,draw){
  const k=e.actor,u=subject(s,k),src=active(s,k);
  check(src?.instance===e.instance&&e.reviewed===true&&!s.spellPath&&
    (e.kind==='forced'||s.stride?.subject===k&&Number.isSafeInteger(s.stride.walkingBase)));
  R.frame(s,scene,u.place);
  const input=e.kind==='walk'?refresh(s):s;
  const result=Z.step(input,e,draw),n=result.world,link=active(n,k);
  if(!link||S.same(u.position,n.units[k].position))return result;
  check(!n.pendingContacts&&!result.events.length);
  const at=n.units[k].position,ids=[];
  for(const [target,v] of Object.entries(n.units)){
    if(target===k||v.place!==u.place||link.heated[target]===s.turnNo||distance(at,v.position)>5||!loose(v))continue;
    const ray=scene.ray(at,v.position,target);
    check(typeof ray?.clear==='boolean'&&(v.width??1)===1);
    if(ray.clear)ids.push(target);
  }
  if(ids.length){
    const packet={type:'fire',...dice(draw,6,link.rank-2)};
    for(const id of ids){
      link.heated[id]=s.turnNo;
      const event={id};
      damage(n,event,packet,{},draw);result.events.push(event);
    }
  }
  return result;
}
module.exports={...R.rule({id,level:3,range:null,bonus:true,
  inspect:(s,a)=>{check(a.self===a.actor);return {}},create}),mobility,begin,refresh,step};
