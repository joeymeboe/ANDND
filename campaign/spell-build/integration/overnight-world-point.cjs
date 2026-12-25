'use strict';
// One correct point and one observed recipient. The host, never this
// adapter, owns the choice of center and the public wording for that center.
const {bind,describe}=require('../bind.cjs');
const {scene,sceneCapabilities}=require('./world-scene.cjs');
const id='mass-cure-wounds';
function atPoint(library,choiceFor){
  const row=library.lookup(id),[handler]=bind(library,[id]);
  if(describe(row).decision||typeof choiceFor!=='function'||typeof handler.bind!=='function')
    throw Error('No approved point policy.');
  return [{id,offers(s,actor,rank,g){
    if(!['field','room','board'].includes(s.context)||s.context!==g.mode||
      !Number.isSafeInteger(rank)||rank<row.level||rank>7||!s.casters[actor]||s.units[actor]?.dead)return [];
    const c=choiceFor(s,actor,id,rank,g);
    if(!c||c.actor!==actor||c.stamp!==s.sceneStamp||c.revision!==s.revision||c.reviewed!==true||
      typeof c.id!=='string'||typeof c.label!=='string'||!c.label.trim()||!c.point||
      Object.keys(c).some(k=>!['actor','stamp','revision','reviewed','id','label','point'].includes(k))||
      Object.keys(c.point).some(k=>!['q','r','z'].includes(k)))return [];
    const u=s.units[c.id];
    if(!u||u.hidden||u.dead||u.destroyed||u.kind==='object'||u.place!==g.id||
      !g.observers?.[actor]?.ids?.includes(c.id))return [];
    const {target:spec}=handler.spec({rank,characterLevel:s.casters[actor].characterLevel});
    const point={...c.point},targets=[c.id];
    if(!sceneCapabilities(s,g,{actor,id,revision:s.revision,stamp:s.sceneStamp,spec,targets:[],point,
      needs:['point','measured-range','sight']}).ready)return [];
    // Reuse the real sphere and its checked selection without publishing
    // unselected IDs or guessing visibility through a wall.
    try{handler.bind(scene(s,actor,g),actor,spec,targets,point)}catch{return []}
    return [{targets,point,target:c.label}];
  }}];
}
module.exports=Object.freeze({id,atPoint});
