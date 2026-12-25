'use strict';
const {assert,point}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const h=require('../../../campaign/spell-levels/2/find-traps.cjs');
const f=fixture(h),{a,actor}=f;
const hazard={place:a.place,position:point(24),intentional:true,harmful:true,permitted:true,
  generalOnly:true,nature:'poison',secret:'unseen-plate'};
Object.assign(a,{observer:actor,complete:true,hazards:[hazard,{...hazard,position:point(25),nature:'frost'},
  {...hazard,position:point(2),nature:'falling',intentional:false}]});
const n=paid(f,undefined,hazard.secret);
assert.deepEqual(n.witnesses,{hero:['You sense a trap that threatens poison.']});
console.log('Find Traps · intentional harm through 120 feet with no trigger disclosure.');
