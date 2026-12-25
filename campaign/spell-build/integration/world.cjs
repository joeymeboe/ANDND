'use strict';
// Private, explicitly registered pilot handlers. No module name, callback,
// spell permission or scene evidence comes from the supplied definition.
const {isProxy}=require('node:util').types;
const motion=require('./world-wind.cjs');
const terrain=require('./world-terrain.cjs');
const sensory=require('./world-sensory.cjs');
const objects=require('./world-objects.cjs');
const {sceneCapabilities,scene}=require('./world-scene.cjs');
const {step,reconcile,due,end}=require('./world-turns.cjs');
const byId=new Map();
for(const family of [motion,terrain,sensory,objects]){
  for(const d of family.definitions){
    if(byId.has(d.id)||!Object.isFrozen(d)||!d.template||
      !Object.values(d).every(x=>x===null||['string','boolean'].includes(typeof x)||Number.isFinite(x)))
      throw Error('Invalid world definition.');
    byId.set(d.id,{d,family});
  }
}
const definitions=Object.freeze([...byId.values()].map(x=>x.d)
  .sort((a,b)=>a.level-b.level||(a.id<b.id?-1:1)));
function build(input,lookup){
  const bad=()=>{throw Error('Unreviewed world spell.')};
  if(!input||typeof input!=='object'||isProxy(input)||Object.getPrototypeOf(input)!==Object.prototype||
    typeof lookup!=='function')bad();
  const id=Object.getOwnPropertyDescriptor(input,'id')?.value;
  const pair=byId.get(id);
  if(!pair)bad();
  const {d,family}=pair;
  if(Reflect.ownKeys(input).length!==Object.keys(d).length)bad();
  for(const key of Object.keys(d)){
    const prop=Object.getOwnPropertyDescriptor(input,key);
    if(!prop?.enumerable||!Object.hasOwn(prop,'value')||prop.value!==d[key])bad();
  }
  return family.build(d,lookup);
}
module.exports=Object.freeze({
  definitions,build,sceneCapabilities,scene,step,due,end,reconcile,
  jumpReach:motion.jumpReach,fitsGap:motion.fitsGap,
  hand:objects.hand,cargo:objects.cargo,moved:objects.moved,
  escape:terrain.escape,disarm:terrain.disarm,inspectTrap:terrain.inspectTrap,wind:terrain.wind,sight:terrain.sight,
  move:sensory.move,dismiss:sensory.dismiss,interact:sensory.interact,inspect:sensory.inspect,
  view:sensory.view,illumination:sensory.illumination,trigger:sensory.trigger,cue:sensory.cue,
  refreshLights:sensory.reconcile
});
