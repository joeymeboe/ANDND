'use strict';
const {spirit,resist}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'summon-draconic-spirit',level:5,source:'ftd',page:21,feet:60,
  type:'dragon',species:'draconic-spirit',material:'dragon-engraving',forms:['chromatic','metallic','gem'],
  body(rank,form){
    const resist=form==='gem'?['force','necrotic','psychic','radiant','thunder']:
      ['acid','cold','fire','lightning','poison'];
    return {ac:14+rank,hp:50+10*(rank-5),speed:30,width:2,initiative:2,fly:60,swim:30,blindsight:30,
      conditionImmunities:['charmed','frightened','poisoned'],resist,
      strike:{dice:[1,6],flat:4+rank,type:'piercing',range:10,
        breath:{save:'dex',half:true,feet:30,shape:'cone',dice:[2,6],types:resist}}};
  }});
module.exports=Object.freeze({...base,resist});
