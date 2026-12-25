'use strict';
// The caller settles exactly one ordinary melee hit, on a private staged
// copy. The journal owns revision and dice order, including retaliation.
const shield=require('../spell-levels/4/fire-shield.cjs');
const {check}=require('./host.cjs');
function retaliation(s,attacker,event,draw,serial){
  if(!event.attack?.passes)return;
  const target=event.id,source=shield.active(s,target);
  if(!source)return;
  // A lethal hit can require a simultaneous death/trigger decision.
  check(!s.units[target].dead);
  const report=shield.retaliate(s,{reviewed:true,kind:'attack',instance:source.instance,
    attacker,target,revision:s.revision,stamp:s.sceneStamp,serial,melee:true,passes:true},draw);
  if(report)event.retaliation=report;
}
module.exports={retaliation};
