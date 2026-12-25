'use strict';
const assert=require('node:assert/strict');
const {build}=require('../../campaign/engine-batch/characters.cjs');
const {plain}=require('../../campaign/character-build/validate.cjs');
const {library}=require('../../campaign/character-build/spells.cjs');
const result=build(),{rows,summary}=result;
plain(result);
const index=new Map(rows.map(r=>[r.id,r]));
assert.equal(index.size,rows.length);
assert.equal(rows.length,summary.registrations+summary.modeRows);
assert.deepEqual([summary.classes,summary.races,summary.feats,summary.mystic],[119,92,29,13]);
assert.deepEqual([summary.previewed,summary.modeRows,summary.powerProbes,summary.failures],[107,408,1874,0]);
assert.equal(summary.reuseDenials,summary.examples+summary.allyExamples);
for(const {id,state,issues,data} of rows){
  assert.equal(state==='ready',!issues.length,id);
  assert(issues.every(i=>i.code&&i.action));
  assert(data.spells.every(spell=>library.lookup(spell)?.id===spell),id);
  if(data.parentKey)assert.equal(index.get(data.parentKey).data.id,data.parent);
  if(data.route==='held'){
    assert.equal(state,'held',id);
    assert.deepEqual(data.examples,[]);
  }else if(data.kind==='class'){
    assert.deepEqual(data.examples.map(t=>t.level),data.levels,id);
    assert.equal(data.allyThrough,data.levels.at(-1),id);
    assert(data.examples.every(e=>e.hp>0),id);
  }else if(data.power){
    assert.equal(data.probes,data.levels.flat().length,id);
    if(data.excluded)assert.equal(state,'held',id);
  }
}
const cls=id=>index.get('class/'+id+'@2014.creator2.44');
assert.equal(cls('rogue').data.examples.at(-1).path,'mastermind');
assert.deepEqual(cls('mastermind').data.examples.map(e=>e.level),[3,4,5]);
assert(cls('subclass-tce-artificer-alchemist').issues.some(i=>i.code==='parent-held'));
for(const suffix of ['2014','nieb'])assert.equal(index.get('feat/feat-phb-durable@'+suffix).state,'held');
assert.deepEqual(index.get('feat/feat-bmt-cartomancer@2014').data.examples[0].projectedSpells,['prestidigitation']);
const drow=index.get('race/Drow@creator2').data.examples;
assert(!drow.find(e=>e.level===4).projectedSpells.includes('darkness'));
assert(drow.find(e=>e.level===5).projectedSpells.includes('darkness'));
const mystic=id=>index.get(id+'@mystic.2017.1');
assert.deepEqual(mystic('class/mystic-unbound').data.examples.map(e=>e.limit),[2,2,3,3,5]);
const lore=mystic('mystic-discipline/nomadic-mind/item-lore');
assert.equal(lore.state,'review');
assert.deepEqual(lore.data.spells,['identify']);
const dependent=mystic('mystic-discipline/exp-nomadic-legend/exp-bestow-knowledge');
assert.equal(dependent.state,'held');
assert.equal(index.get(dependent.data.prerequisiteKey).state,'review');
console.log('PASS offline character projections',summary);
