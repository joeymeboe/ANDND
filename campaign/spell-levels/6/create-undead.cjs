// 2014 PHB p. 229. Ranks 6 and 7 permit ghouls only. Already controlled
// creatures retain their current hit points and orders on reassertion.
'use strict';
const {build}=require('../../spell-rulings/raised.cjs');
function recipe(quantity){
  const need=(id,minCopper=0,n=1)=>({id,minCopper,quantity:n,consume:false});
  return {alternatives:[[
    need('grave-dirt-pot'),need('brackish-water-pot'),need('black-onyx',15000,quantity)
  ]]};
}
module.exports=build({id:'create-undead',level:6,page:229,feet:120,material:recipe(1),recipe,
  copper:15000,night:true,capacity:rank=>rank-3,bodies:{corpse:'ghoul'}});
