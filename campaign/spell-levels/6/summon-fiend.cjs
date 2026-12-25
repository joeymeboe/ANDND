// TCE p. 112. Large spirits require a measured two-by-two landing.
'use strict';
const {spirit}=require('../../spell-rulings/summons.cjs');
module.exports=spirit('summon-fiend',6,112,'fiendish-spirit',
  ['demon','devil','yugoloth'],'ruby-vial-with-blood',60000,
  (rank,form)=>({page:112,type:'fiend',size:'large',ac:12+rank,
    hp:({demon:50,devil:40,yugoloth:60})[form]+15*(rank-6),
    speed:40,climb:form==='demon'?40:0,fly:form==='devil'?60:0,demon:form==='demon'}));
