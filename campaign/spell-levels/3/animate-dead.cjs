// 2014 PHB p. 212. Track each distinct original and each current owner.
'use strict';
const {build}=require('../../spell-rulings/raised.cjs');
module.exports=build({id:'animate-dead',level:3,page:212,feet:60,material:{id:'animation-materials'},
  capacity:(rank,reassert)=>(reassert?4:1)+2*(rank-3),
  bodies:{bones:'skeleton',corpse:'zombie'}});
