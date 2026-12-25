// PHB 2014 p. 287. The initial piercing save is separate from both
// the once-per-turn entry and the end-of-turn slashing save.
'use strict';
const {wall}=require('../../spell-world/surfaces.cjs');
module.exports=wall({id:'wall-of-thorns',range:120,length:60,height:10,diameter:20,
  material:'handful-of-thorns',dice:rank=>{
    const dice={ability:'dex',count:rank+1,sides:8};
    return {appear:{...dice,type:'piercing'},enter:{...dice,type:'slashing'}};
  }});
