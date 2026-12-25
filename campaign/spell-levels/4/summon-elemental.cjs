'use strict';
const {spirit}=require('../../dm-spell-spirits.cjs');
const base=spirit({id:'summon-elemental',level:4,source:'tce',page:111,
  type:'elemental',species:'elemental-spirit',material:'gold-inlaid-vial',forms:['air','earth','fire','water'],
  body(rank,form){
    const fire=form==='fire';
    const extra={air:{fly:40,hover:true,resist:['lightning','thunder']},
      earth:{burrow:40,resist:['piercing','slashing']},water:{swim:40,resist:['acid']},fire:{}};
    return {ac:11+rank,hp:50+10*(rank-4),speed:40,initiative:2,...extra[form],
      immune:fire?['poison','fire']:['poison'],amorphous:form!=='earth',
      conditionImmunities:['exhaustion','paralyzed','petrified','poisoned','unconscious'],
      strike:{dice:[1,10],flat:4+rank,type:fire?'fire':'bludgeoning',range:5}};
  }});
module.exports=base;
