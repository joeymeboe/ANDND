// PHB 2014 p. 218. Entry and start of turn, no appearance damage.
'use strict';
const {wall}=require('../../spell-world/surfaces.cjs');
module.exports=wall({id:'blade-barrier',range:90,length:100,height:20,diameter:60,
  dice:()=>({enter:{ability:'dex',type:'slashing',count:6,sides:10}})});
