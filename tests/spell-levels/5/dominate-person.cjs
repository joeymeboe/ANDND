'use strict';
const {suite}=require('../4/dominate-beast.cjs');
suite(require('../../../campaign/spell-levels/5/dominate-person.cjs'),
  'humanoid','wizard',9,{5:60,6:600,7:3600});
