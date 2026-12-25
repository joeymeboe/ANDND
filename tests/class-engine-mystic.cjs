'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {coverage}=require('../campaign/character-build/class-engine/mystic-coverage.cjs');
const powers=require('../campaign/character-build/mystic/powers.cjs');

const report=coverage(),{summary,rows}=report;
assert.deepEqual(JSON.parse(JSON.stringify(report)),report);
assert.deepEqual(summary,{
  scope:'offline',through:'mystic-235',maxLevel:5,
  prices:{total:509,supported:396,held:113},
  focus:{total:71,supported:69,held:2},talents:{total:12,supported:12,held:0},
  modes:{total:260,supported:186,partial:1,held:73,withHolds:74},excluded:65
});
assert.equal(new Set(rows.map(r=>r.id)).size,592);
assert(rows.every(r=>r.status==='held'?!!r.reason:r.status==='supported'&&!Object.hasOwn(r,'reason')));
assert.deepEqual(rows.filter(r=>r.kind==='focus'&&r.status==='held').map(r=>r.power),
  ['exp-psionic-skirmishing','exp-mastery-of-life-and-death']);
const prices=mode=>rows.filter(r=>r.mode===mode).map(r=>[r.cost,r.status]);
assert.deepEqual(prices('exp-provoke'),[[1,'supported'],[2,'held'],[3,'held'],[4,'held'],[5,'held']]);
assert.deepEqual(prices('exp-delirium'),[[2,'supported']]);
assert.deepEqual(prices('bestial-claws'),[1,2,3,4,5].map(cost=>[cost,'supported']));
assert.equal(rows.filter(r=>r.runtimeMinimum>r.minimum).length,8);
assert.deepEqual(rows.filter(r=>r.mode==='grasp-boost').map(r=>r.runtimeMinimum??r.minimum),[3,3,3,5,5]);
assert.equal(rows.find(r=>r.mode==='exp-bestow-knowledge').runtimeMinimum,5);

// Alter only this process's views. Neither the evidence nor the writer is edited.
const read=fs.readFileSync;
function drift(suffix,alter,error){
  fs.readFileSync=(file,...args)=>{
    const text=read(file,...args);
    return file.endsWith(suffix)?alter(text):text;
  };
  try{assert.throws(coverage,error)}finally{fs.readFileSync=read}
}
drift('/mystic-235/delta.json',s=>s.replace('"cost": 1','"cost": 2'),/Mystic evidence/);
drift('/mystic/n188-immortal.cjs',s=>s+'\n',/Mystic writer/);
const tier=powers.tiers.find(t=>t.mode==='bestial-claws'),original=tier.levels;
tier.levels=[];
try{assert.throws(coverage,/bestial-claws/)}finally{tier.levels=original}
assert.deepEqual(coverage(),report);
console.log('Offline Mystic coverage through N235 and drift refusals passed');
