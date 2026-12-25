// Save-based cantrips with host-measured recipients. The private decision
// names a current scene, never a character level, damage roll or DC.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp}=require('../spell-rulings/host.cjs');
const {action}=require('../spell-levels/5/destructive-wave.cjs');
const Saves=require('./saves.cjs');
const integer=Number.isSafeInteger;
function count(level){
  check(integer(level)&&level>=1&&level<=20);
  return 1+Number(level>=5)+Number(level>=11)+Number(level>=17);
}
function cantrip({id,range,components,ability,type,sides,select,duration,apply,material,onEmpty=false}){
  function handler(lookup){
    check(typeof lookup==='function');
    function measure(s,q,scene,target,dc){
      const a=choice(lookup(s,q.actor),q.decision);
      check(q.rank===0&&q.mode==='cantrip'&&a.rank===0&&a.actor===q.actor&&a.spell===id&&
        a.reviewed===true&&a.revision===s.revision&&scene.revision===s.revision&&
        stamp(s.sceneStamp)&&s.sceneStamp===a.stamp&&a.place===s.units[q.actor].place&&
        scene.id===a.place&&s.places?.[a.place]?.authorized===true&&equal(q.targets,a.subjects)&&
        q.targets.every(k=>s.units[k]?.place===a.place)&&dc>0);
      const selection=select(s,q,scene,a);
      const level=s.casters[q.actor].characterLevel;
      const die=typeof sides==='function'?sides(selection):sides;
      const effect={dc,save:{ability,half:false},damage:{type,sides:die,count:count(level)}};
      Saves.validate(s,q,effect,selection);
      const auras=Saves.hasAuras(s)?Saves.measure(s,effect,selection,scene):null;
      return {level,selection,effect,auras};
    }
    function finish(s,c,{detail},draw,link,scene){
      const {selection,effect}=detail;
      // A local continuation has paid. The measured defenses still belong
      // to the frame immediately before the outer revision increment.
      const stage={...s,revision:scene.revision};
      const events=!selection.ids.length&&!onEmpty?[]:apply(stage,c,selection,effect,draw,scene);
      Object.assign(s,stage,{revision:c.instance});
      return events;
    }
    return action({id,level:0,components,range,duration,material,substitutable:!!material,
      target:{kind:'local'},measure,apply:finish});
  }
  return Object.freeze({id,level:0,handler,count});
}
module.exports={cantrip,count};
