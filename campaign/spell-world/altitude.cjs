'use strict';
// Keep actual flight speed separate from a controlled descent. The latter
// prevents impact without granting horizontal movement or restoring flight.
function speed(s,k,feet){
  const flight=require('../spell-levels/2/earthbind.cjs').flight(s,k,feet);
  if(!flight||require('../spell-levels/4/freedom-of-movement.cjs').active(s,k))return flight;
  const reduced=require('../spell-build/pilot/attacks-riders.cjs').speed(s,k,flight);
  return require('../spell-levels/7/power-word-pain.cjs').speed(s,k,reduced);
}
function descending(s,k){
  return require('../spell-levels/2/earthbind.cjs').descending(s,k);
}
function held(s,k){
  return descending(s,k)||require('../spell-levels/2/levitate.cjs').heldAloft(s,k);
}
function settled(s,k){
  return !s.pendingLevitation?.length&&(!s.effects||!held(s,k));
}
module.exports={speed,descending,held,settled};
