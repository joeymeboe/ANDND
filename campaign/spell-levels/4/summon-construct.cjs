'use strict';
const {spirit}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'summon-construct',level:4,source:'tce',page:111,
  type:'construct',species:'construct-spirit',material:'ornate-lockbox',forms:['metal','clay','stone'],
  body(rank,form){
    return {ac:13+rank,hp:40+15*(rank-4),speed:30,initiative:0,resist:['poison'],
      conditionImmunities:['charmed','exhaustion','frightened','incapacitated','paralyzed','petrified','poisoned'],
      temper:form,strike:{dice:[1,8],flat:4+rank,type:'bludgeoning',range:5}};
  }});
module.exports=base;
