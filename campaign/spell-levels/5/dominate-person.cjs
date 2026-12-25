'use strict';
// PHB 2014 p. 235. The same charm and command rules begin one slot higher.
const {domination}=require('../4/dominate-beast.cjs');
module.exports=Object.freeze(domination('dominate-person',5,'humanoid'));
