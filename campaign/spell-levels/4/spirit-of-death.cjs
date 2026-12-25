'use strict';
const {spirit}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'spirit-of-death',level:4,source:'bmt',page:50,feet:60,
  type:'undead',species:'reaper-spirit',material:'gilded-death-card',forms:['reaper'],
  body(rank){
    return {ac:11+rank,hp:40+10*(rank-4),speed:30,initiative:3,fly:30,hover:true,immune:['poison','necrotic'],
      conditionImmunities:['charmed','exhaustion','frightened','paralyzed','poisoned'],
      strike:{dice:[1,8],flat:3+rank,type:'necrotic',range:5,onlyHaunted:true,advantage:true}};
  }});
module.exports=base;
