// Inside the closed operation table. Replay is always fed the replica's
// locally constructed plan, never one from a packet or a saved campaign.
function appendPrepared(frame,{owner,request}){
  'use strict';
  const {scope,previous,plan,next}=owner;
  const stamp=value=>hash(JSON.stringify(table.get('inputs').ordered(value)));
  if(previous!==null||!plan||stamp(next)!==plan.after||
     stamp(plan.transaction.request)!==stamp(request))return {status:'hold'};
  const append=table.get('commit')(frame,{scope,request,previous,plan});
  return append.status==='append'?{status:'conditional',append,next}:{status:'hold'};
}
function checkPrefixEntry(frame,input){
  'use strict';
  // A pending selection still has to answer the reviewed replacement rule.
  // An immediate effect already has the reconstructed, server-owned plan.
  return Object.hasOwn(input.owner,'plan')?appendPrepared(frame,input):table.get('resolve')(frame,input);
}
