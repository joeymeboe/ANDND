'use strict';
// PHB 254. Roll once for the initial occupants. Entry and turn end
// are independent exposures. The swarm obscures lightly.
const {spread}=require('../../spell-engine/spread.cjs');
const {geometry}=require('../../spell-world/surfaces.cjs');
module.exports=Object.freeze(spread({id:'insect-plague',range:300,type:'piercing',
  material:'swarm-components',sides:10,base:4,kind:'end',appear:true,geometry}));
