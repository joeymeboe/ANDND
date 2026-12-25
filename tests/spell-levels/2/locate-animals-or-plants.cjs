'use strict';
const {assert}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const h=require('../../../campaign/spell-levels/2/locate-animals-or-plants.cjs');
const f=fixture(h,'ally'),{a,actor}=f;
const row={kind:'plant',ref:'private-herb',matches:true,permitted:true,feet:26400,bearing:'north',blocked:false};
Object.assign(a,{observer:actor,ref:row.ref,complete:true,familiar:true,kind:row.kind,
  candidates:[{...row,feet:27000,bearing:'east'},row]});
const n=paid(f,undefined,a.ref);
assert.deepEqual(n.witnesses,{ally:['The nearest match is 26400 feet away (north).']});
console.log('Locate Animals or Plants · nearest match at five miles, caster alone.');
