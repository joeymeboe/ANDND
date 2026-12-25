'use strict';
// TCE 107. The second recipient is optional. The leap is not an attack
// against that creature and never inherits the primary critical multiplier.
const {blade}=require('../../spell-engine/blades.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
function follow(s,c,d,mod,events,draw,scene){
  const [,id]=c.targets;
  if(!id)return;
  const event={id,jump:true};
  damage(s,event,{type:'fire',...dice(draw,8,d.count-1,mod)},{magical:true,auraScene:scene},draw);
  events.push(event);
}
module.exports=Object.freeze(blade({id:'green-flame-blade',type:'fire',leap:true,follow}));
