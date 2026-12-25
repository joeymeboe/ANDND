'use strict';
const {spirit}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'summon-aberration',level:4,source:'tce',page:109,
  type:'aberration',species:'aberrant-spirit',material:'platinum-vial',forms:['beholderkin','slaad','star-spawn'],
  body(rank,form){
    const claw=form==='slaad',eye=form==='beholderkin';
    return {ac:11+rank,hp:40+10*(rank-4),speed:30,initiative:0,immune:['psychic'],
      ...eye?{fly:30,hover:true}:claw?{regeneration:5}:{aura:{save:'wis',feet:5,dice:[2,6],type:'psychic'}},
      strike:{dice:[1,claw?10:8],flat:3+rank,type:claw?'slashing':'psychic',range:eye?150:5,blocksHealing:claw}};
  }});
module.exports=base;
