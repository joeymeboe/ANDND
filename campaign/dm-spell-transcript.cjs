'use strict';
// Successful DMG p. 200 copy proof. Rebuild the Int (Arcana) check from
// its original trusted skill and dice. Later advancement cannot change it.
const {isDeepStrictEqual:equal}=require('node:util');
const Roll=require('./spell-engine/rolls.cjs');
const check=v=>{if(!v)throw Error('Invalid spell transcription.')};
function skill(level,int,proficiency,rank){
  check(Number.isSafeInteger(int)&&int>=-5&&int<=10&&[0,1,2].includes(proficiency));
  const mod=int+proficiency*(2+Math.floor((level-1)/4));
  return {kind:'check',dc:10+rank,mod};
}
function validate(origin,row,actor,level){
  check(origin.kind==='transcribed-scroll'&&origin.actor===actor&&typeof origin.instance==='string'&&
    /^[a-z][a-z0-9-]{0,45}$/.test(origin.instance)&&Number.isSafeInteger(origin.revision)&&origin.revision>=0);
  const spec=skill(level,origin.int,origin.proficiency,row.level);
  const result=Roll.resolve(spec,()=>origin.roll.die[0]);
  check(equal(result,origin.roll)&&result.passes);
}
module.exports=Object.freeze({skill,validate});
