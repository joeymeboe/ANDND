'use strict';
// XGE p. 165. The instantaneous five-foot radius grants no lingering
// terrain change. Either reviewed component may be substituted normally.
const {areaSpell}=require('./aganazzars-scorcher.cjs');
module.exports=Object.freeze(areaSpell({id:'snillocs-snowball-swarm',range:90,radius:5,
  materials:['piece-of-ice','white-rock-chip'],ability:'dex',type:'cold',sides:6}));
