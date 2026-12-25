// TCE p. 114. The ghostly form adds flight with hovering.
'use strict';
const {spirit}=require('../../spell-rulings/summons.cjs');
module.exports=spirit('summon-undead',3,114,'undead-spirit',
  ['ghostly','putrid','skeletal'],'gilded-skull',30000,
  (rank,form)=>({page:114,type:'undead',size:'medium',ac:11+rank,
    hp:(form==='skeletal'?20:30)+10*(rank-3),speed:30,fly:form==='ghostly'?40:0,hover:form==='ghostly'}));
