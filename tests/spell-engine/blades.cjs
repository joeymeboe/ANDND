'use strict';
const {room,cast}=require('./cantrips.cjs');
function fixture(h,actor){
  const f=room(h,actor),{a,s,other}=f;
  const item={id:'held',type:'melee-weapon',owner:actor,quantity:1,copper:10,held:true,instance:'test-1'};
  Object.assign(s.casters[actor].components,{items:[item],freeHands:0,canSpeak:false});
  s.units[actor].melee={id:item.id,instance:item.instance,reviewed:true,ordinary:true,reach:5,
    attack:6,ability:'str',flat:3,sides:6,count:1,type:'slashing',magical:false};
  s.units[other].ac=14;
  Object.assign(a,{item:item.id,instance:item.instance});
  return f;
}
module.exports={fixture,cast};
