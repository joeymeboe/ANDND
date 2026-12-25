'use strict';
// Group the accepted prices once, independent of class, Order and role.
const {coverage}=require('../character-build/class-engine/mystic-coverage.cjs');
function build(){
  const {rows,summary}=coverage(),pendingByFamily={},delayed=[];
  const entries=rows.map(data=>{
    const {id,family,status,reason,kind,runtimeMinimum}=data;
    const issues=[];
    if(status==='held'){
      if(kind==='mode')pendingByFamily[family]=(pendingByFamily[family]??0)+1;
      issues.push({code:'held-'+kind,action:reason});
    }else if(runtimeMinimum){
      delayed.push(id);
      issues.push({code:'later-activation',action:'Review the earlier legal levels before offering this effect at its source minimum.'});
    }
    return {id,group:family,data,issues,state:status==='held'?'held':issues.length?'review':'ready'};
  });
  return {rows:entries,summary:{...summary,pendingByFamily,delayed:delayed.length}};
}
module.exports={build};
