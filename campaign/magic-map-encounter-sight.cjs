'use strict';
// A travel cell is a personal visit, not the only source of combat
// knowledge. Require an independent, live measured target decision.
// Never add a cell to the observer or infer a location from a hit.
const attacks=require('./session-room-attacks.cjs');
const {isDeepStrictEqual:eq}=require('node:util');
function measured(before,after,i,zone){
  const cmd=before.pending?.key,f=before.fight,k=before.actor;
  if(before.pending?.op!=='battle'||cmd?.action!=='fire-bolt'||cmd.key!==i||
    !Number.isInteger(i)||!f||f.board||f.reaction||f.used||!f.hp[i]||
    f.lead!==k||k!==after.actor||f.id!==after.fight?.id||f.slot!==after.fight.slot||
    !eq(f.origins,after.fight.origins)||!eq(before.members[k].cells,after.members[k].cells))return false;
  // Re-evaluate the native visible-target menu at exactly the committed
  // pre-cast balance. No manufactured ability, slot, target or range.
  // The native gate checks same-floor, measured reciprocal edges, sight,
  // turn, funds and body occlusion. The caller also requires one edge,
  // a signed viewer, current hit, approved slice and empty footprint.
  let eligible=false;
  attacks.options(before,i,'',place=>place===f.place?zone:null,(id,index)=>{
    if(index===i&&attacks.handles(id))eligible=true;
  });
  return eligible;
}
module.exports=Object.freeze({measured});
