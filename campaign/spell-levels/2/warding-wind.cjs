'use strict';
// XGE p. 170. The wind follows its caster. Derive effects from current
// positions, never leave a permanent deafened condition on the sheet.
const {isDeepStrictEqual:equal}=require('node:util');
const {field}=require('./moonbeam.cjs');
const Wind=require('./gust-of-wind.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const id='warding-wind';
const rule=field({id,range:null,seconds:600,save:false,
  inspect(s,a,f,scene){
    check(Wind.footprint(s,scene,f.place,a.actor).length);
    return {};
  },create:Wind.create});
function spec(row,grant){
  check(equal(row.components,['V'])&&equal(row.range,['point','self',null]));
  const effect=rule.spec({...row,components:['V','S']},grant);
  return {...effect,component:{verbal:true}};
}
function handler(lookup){return {...rule.handler(lookup),spec}}
function inside(s,place,path,scene){
  return S.active(s,place).some(r=>r.spell===id&&Wind.cells(s,r,scene).some(p=>S.has(path,p)));
}
function deafened(s,k,scene){
  const u=subject(s,k);
  check(u.kind!=='object'&&!u.dead&&(u.width??1)===1);
  return inside(s,u.place,[u.position],scene)&&!Conditions.immunities(s,k).has('deafened')&&
    !Conditions.prevents(s,k,'deafened',true);
}
function ranged(s,place,path,scene){
  Z.sight(s,place,path,{clear:true,visible:true,cover:0});
  return {disadvantage:Number(inside(s,place,path,scene))};
}
const sweep=(s,e,draw,scene)=>Wind.sweep(s,e,draw,scene,id);
module.exports=Object.freeze({...rule,spec,handler,deafened,ranged,sweep,step:Wind.step,gases:Wind.gases});
