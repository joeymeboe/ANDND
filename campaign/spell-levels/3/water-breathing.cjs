'use strict';
// PHB 2014 p. 287. Add water to the measured respiratory modes. This does
// not grant a swimming speed or change the creature's ordinary breathing.
const {active,protection}=require('./intellect-fortress.cjs');
const id='water-breathing';
function canBreathe(s,target,medium,natural){
  if(typeof natural!=='boolean'||typeof medium!=='string'||!medium||!s.units[target])
    throw Error('Missing breathing facts.');
  return natural||(medium==='water'&&!!active(s,target,id));
}
module.exports=Object.freeze({...protection({id,components:'VSM',duration:['hour',24],
  ritual:true,focus:false,sight:true,willing:true,max:()=>10,material:'reed-or-straw'}),canBreathe});
