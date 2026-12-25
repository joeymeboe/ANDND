'use strict';
const rule=require('../../../campaign/spell-levels/3/aura-of-vitality.cjs');
console.log(JSON.stringify(require('../../spell-world/pulse.cjs').run(rule)));
