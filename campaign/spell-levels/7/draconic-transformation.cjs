'use strict';
// FTD p. 19. These are live source benefits. They never reveal a hidden
// creature or authorize a move, landing or fall without world measurements.
const {breath}=require('../2/dragons-breath.cjs');
const rule=breath({id:'draconic-transformation',level:7,size:60,
  material:{id:'dragon-statuette',minCopper:50000},types:['force'],formula:()=>({count:6,sides:8})});
const flight=(s,k)=>rule.active(s,k)?require('../../spell-world/altitude.cjs').speed(s,k,60):0;
const blindsight=(s,k)=>rule.active(s,k)?30:0;
module.exports=Object.freeze({...rule,flight,blindsight});
