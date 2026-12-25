'use strict';
const {spirit}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'summon-celestial',level:5,source:'tce',page:110,
  type:'celestial',species:'celestial-spirit',material:'golden-reliquary',forms:['defender','avenger'],
  body(rank,form){
    const guard=form==='defender';
    return {ac:11+rank+(guard?2:0),hp:40+10*(rank-5),speed:30,width:2,initiative:2,fly:40,
      conditionImmunities:['charmed','frightened'],resist:['radiant'],healingTouch:{dice:[2,8],flat:rank},
      strike:guard?{dice:[1,10],flat:3+rank,type:'radiant',range:5,temp:[1,10]}:
        {dice:[2,6],flat:2+rank,type:'radiant',range:150,long:600}};
  }});
module.exports=base;
