'use strict';
const {handler,penalty,recover}=require('../../dm-spell-revival.cjs');
module.exports=Object.freeze({...handler('raise-dead'),penalty,recover});
