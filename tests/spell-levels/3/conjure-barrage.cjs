'use strict';
const h=require('../../../campaign/spell-levels/3/conjure-barrage.cjs');
const {test}=require('../../spell-world/bursts-paid.cjs');
console.log(JSON.stringify(['hero','ally'].flatMap(k=>[3,4,5,6,7].map(rank=>test(h,k,rank)))));
