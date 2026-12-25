// Isolated host adapter. No UI-supplied geometry, grant, roll or cost.
'use strict';
const {create}=require('../spell-decision.cjs');
const {adapt}=require('./scene.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
function check(v){if(!v)throw Error('Changed or unavailable casting context.')}
function open(library,geometryFor,handlers=[]){
  function context(state,choice){
    const g=geometryFor(state,choice.actor);
    check(require('./pending.cjs').ordinary(state)&&g&&g.mode===state.context&&g.stamp===state.sceneStamp&&typeof g.stamp==='string'&&g.stamp.length>0);
    check(g.permitted?.[choice.actor]?.includes(choice.id)&&!state.travelPending);
    if(g.mode==='rest')check(g.allowedDuringRest?.includes(choice.id));
    if(!['board','room'].includes(g.mode))check(g.actor===choice.actor);
    return g;
  }
  function scene(s,a){
    const g=geometryFor(s,a);
    if(s.effects?.some(e=>e.spell==='fog-cloud'&&e.surface?.place===g.id))
      return require('../spell-build/integration/world-scene.cjs').scene(s,a,g);
    return adapt(s,g,a);
  }
  const engine=create(library,scene,handlers);
  const quote=(s,q)=>{
    const {mode,id,stamp}=context(s,q);
    return {mode,id,stamp,approval:engine.quote(s,q)};
  };
  function confirm(s,q,ticket,replace,draw){
    check(equal(quote(s,q),ticket));
    return engine.commit(s,q,ticket.approval,replace,draw);
  }
  function advance(s,revision,seconds,interrupt,draw){
    check(s.pending);
    if(!interrupt)context(s,s.pending.choice);
    return engine.progress(s,revision,seconds,interrupt,draw);
  }
  return {quote,confirm,advance,scene};
}
module.exports={open};
