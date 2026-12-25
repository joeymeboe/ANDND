'use strict';
const rule=require('../../../campaign/spell-levels/3/summon-undead.cjs');
const {checkContracts}=require('./summon-fey.cjs');
function run(){
  return checkContracts(rule,114,'undead-spirit',['ghostly','putrid','skeletal'],'gilded-skull',30000,
    (rank,form)=>[114,'undead','medium',[14,15,16,17,18][rank-3],
      (form==='skeletal'?[20,30,40,50,60]:[30,40,50,60,70])[rank-3],30,0,
      form==='ghostly'?40:0,form==='ghostly']);
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
