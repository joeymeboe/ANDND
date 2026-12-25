'use strict';
const rule=require('../../../campaign/spell-levels/6/summon-fiend.cjs');
const {checkContracts}=require('../3/summon-fey.cjs');
function run(){
  return checkContracts(rule,112,'fiendish-spirit',['demon','devil','yugoloth'],'ruby-vial-with-blood',60000,
    (rank,form)=>[112,'fiend','large',[18,19][rank-6],
      ({demon:[50,65],devil:[40,55],yugoloth:[60,75]})[form][rank-6],40,
      form==='demon'?40:0,form==='devil'?60:0,false]);
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
