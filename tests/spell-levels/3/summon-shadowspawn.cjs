'use strict';
const rule=require('../../../campaign/spell-levels/3/summon-shadowspawn.cjs');
const {checkContracts}=require('./summon-fey.cjs');
function run(){
  return checkContracts(rule,113,'shadow-spirit',['fury','despair','fear'],'gem-with-tears',30000,
    rank=>[114,'monstrosity','medium',[14,15,16,17,18][rank-3],[35,50,65,80,95][rank-3],40,0,0,false]);
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
