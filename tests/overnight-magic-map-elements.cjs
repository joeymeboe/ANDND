'use strict';
// Scoped refresh when a measured reader adds element selectors to a
// previously verified display shape. Never carry forward changed policies.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {inventory}=require('../campaign/magic-map-inventory.cjs');
const session=require('../campaign/magic-session.cjs'),map=require('../campaign/magic-map.cjs');
const {peer,view}=require('./overnight-magic-map-fixtures.cjs');
const dir=path.resolve(__dirname,'../evidence/production/spells/overnight/map-host');
const read=k=>fs.readFileSync(path.join(dir,k),'utf8');
const old=read('modes.ndjson').trim().split('\n').map(JSON.parse);
const {rows,summary}=inventory();
const existing=JSON.parse(read('diff.json')),pins=JSON.parse(read('summary.json')).pins;
for(const [p,sha] of Object.entries(pins))if(p!=='campaign/magic-map-inventory.cjs')assert.equal(summary.pins[p],sha,p);
for(const r of rows){
  r.diff=[r.decision,r.kind,r.material].join('/');
  assert(existing[r.diff]?.ordinaryEqual);
}
const stable=a=>a.filter(r=>r.group!=='measured-element').map(({reason,...r})=>r);
assert.deepEqual(stable(old),stable(rows));
const elements=[];
for(const r of rows.filter(r=>r.group==='measured-element')){
  const element=r.mode.split('/')[1];
  for(const actor of ['hero','ally']){
    const v=view(actor),state={actor,revision:2},before={actor,revision:1,pending:{op:'battle',key:{action:r.id,element}}};
    v.encounter=true;
    v.magic=session.project(v,state,before,['turn','attack'].map(cause=>({cause,line:'Impact.',audience:[actor],target:actor})));
    assert.equal(v.magic.events[0].material,r.material);
    assert.equal(v.magic.events[0].kind,r.kind);
    assert.equal(map.attach(v,peer),v);
  }
  elements.push(element);
}
const proof=JSON.parse(read('proof.json'));
proof.references=rows.length;proof.measuredElementsBothSeats=elements;
if(process.argv[2]==='--receipt'){
  fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'proof.json'),JSON.stringify(proof,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'modes.ndjson'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
}
console.log(elements.length,'measured choices compact, both viewers');
