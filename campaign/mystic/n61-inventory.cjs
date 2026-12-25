'use strict';
// Delta against the accepted N54 table. Missing, duplicate and obsolete
// assignments fail the review report instead of silently changing totals.
const assert=require('node:assert/strict');
const base=structuredClone(require('./n54-inventory.cjs'));
const {ids}=require('./n61-grants.cjs');
const cards=[...require('./n61-card-spells.cjs').names,'exp-card-reaper'];
const holds={
  3:'Bleeding amount, trigger, duration and removal unspecified.',
  11:'Water Sphere is a 6-psi above-limit stub in the UA table. Need reviewed nested effect and authority for the surge exception.',
  19:'Bright light radius and lifetime unspecified.',
  20:'Darkness cloud radius is 20 feet. No lifetime or light interaction ruling. Card Exile uses a different spell.',
  21:'Hostile Intellect Devourer needs approved statistics, placement, initiative and cleanup.',
  34:'Ice surface placement, dimensions, lifetime, slip and terrain checks unspecified.',
  41:'Doom trigger for the 20-foot threshold, distance accounting and consequence unspecified.',
  44:'Fog extent, obscuration, overlapping clouds and lifetime unspecified.'
};
function add(rows,keys){
  const pending=new Set(keys);
  for(const item of rows){
    if(pending.delete(item.roll??item.id)){
      assert.equal(item.status,'held');
      item.batch='N61';item.status='bounded';delete item.gap;
    }else if(item.status==='held'){
      assert(holds[item.roll]);item.gap=holds[item.roll];
    }
  }
  assert.equal(pending.size,0);
}
add(base.cards,cards);add(base.surges,ids);
assert.equal(base.surges.filter(r=>r.status==='held').length,Object.keys(holds).length);
base.cards.find(r=>r.id==='exp-card-coin').extended='N61';
base.cards.find(r=>r.id==='exp-card-reaper').houseSeconds=60;
if(require.main===module)process.stdout.write(JSON.stringify(base,null,2)+'\n');
module.exports=base;
