// Trusted operations for compiler64 v2. The catalog verifies all references
// before bundling. No player command supplies an effect, price or roll.
const Gameplay67=(()=>{
  'use strict';
  function bind(data,core,combat){
    if(data?.version!==1)throw Error('Unsupported gameplay version');
    throw Error('Retired gameplay binding');
  }
  return {bind};
})();
if(typeof module!=='undefined')module.exports=Gameplay67;
