'use strict';
// A witnessed point is not evidence of who is in the area, or their odds.
const assert=require('node:assert/strict');
const {setup}=require('./overnight-access.cjs');
const {create,funded}=require('../../campaign/spell-build/integration/overnight-access.cjs');
const id='flame-strike';
const {s,g,opts:{library,geometryFor}}=setup('ally',['heal'],[id]);
g.permitted.ally=[id];
const point=s.units.ally.position;
for(const unit of Object.values(s.units))unit.saves={dex:0};
s.casters.ally.components.items=[{id:'pouch',type:'components',quantity:1,owner:'ally'}];
const {measured}=require('../../campaign/spell-build/integration/overnight-world-area.cjs');
const policies=measured(library,[id],(s,actor,id,rank)=>rank===6?['fire','radiant'].map(boost=>({
  reviewed:true,actor,id,rank,revision:s.revision,stamp:s.sceneStamp,
  label:'At caster · '+boost,targets:[],point,boost})):[]);
let reads=0;
const api=create({library,geometryFor,...funded(library,geometryFor,policies),witnessFor(){reads++}});
const rows=api.preview(s,'ally');
assert.equal(rows.length,2);
assert.notEqual(rows[0].key,rows[1].key);
assert.match(rows[0].cost,/Slot 6 .*Extra fire/);
assert.match(rows[0].estimate,/10 ft radius, 40 ft high .*5d6 fire .*4d6 radiant .*Save chance unknown/);
assert.match(rows[1].estimate,/4d6 fire .*5d6 radiant/);
assert(!/guardian|shade|binding|position/.test(JSON.stringify(rows)));
s.units.hero.saves.dex=8;
assert.deepEqual(api.preview(s,'ally'),rows);
assert.equal(reads,0);
console.log('N3 point-only preview passed for both level-six Flame Strike boosts');
