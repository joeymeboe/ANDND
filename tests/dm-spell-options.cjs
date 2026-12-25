'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const catalog=require('../campaign/dm-spell-sources.json');
const options=require('../campaign/dm-spell-options.json');
const extra=require('../campaign/dm-spell-candidates.json');
const collections=require('../evidence/production/spells/1.1/collections.json');
const sha=createHash('sha256').update(fs.readFileSync(require.resolve('../campaign/dm-spell-sources.json'))).digest('hex');
const slug=name=>name.normalize('NFKD').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
function check(o,other) {
  assert.equal(o.baseSha256,sha);
  assert.equal(o.revision,1);
  assert.deepEqual(o.rows.map(r=>r.id),catalog.spells.map(s=>s.id));
  let clauses=0,modes=0,scaling=0,character=0,facets=0;
  for(const [i,r] of o.rows.entries()){
    const def=catalog.spells[i], paths=r.clauses.map(c=>c[0]);
    assert(paths.length && paths.some(p=>p.startsWith('e.')));
    assert.equal(new Set(paths).size,paths.length);
    clauses+=paths.length;
    for(const [p,tags] of r.clauses){
      assert.match(p,/^[he](?:\.(?:\d+|entries|items|rows))+$/);
      assert(Array.isArray(tags)&&tags.every(t=>/^[a-z-]+$/.test(t)));
      if(p.startsWith('h.')||tags.includes('scaling'))assert(r.scale.some(e=>e.path===p));
    }
    for(const [p,k] of r.modes){
      assert(paths.some(s=>s===p||s.startsWith(p+'.')));
      assert.match(k,/^[a-z0-9-]+$/);
      modes++;
    }
    if(r.facets){
      assert(r.facets.length&&r.facets.every(v=>/^[a-z0-9-]+$/.test(v)));
      assert.equal(new Set(r.facets).size,r.facets.length);
      facets++;
    }
    for(const e of r.scale){
      assert(paths.includes(e.path));
      assert(e.levels.every(v=>Number.isInteger(v)&&v>0&&v<=20));
      assert(e.dice.every(v=>/^\d+d\d+$/.test(v)));
      if(e.kind==='higher-slot'){
        assert(e.path.startsWith('h.')&&e.levels.length);
        assert(def.level>0);
        scaling++;
      }
    }
    assert.equal(r.scale.some(e=>e.kind==='higher-slot'),def.tags.includes('higher-slot'));
    assert.equal(!!r.characterDice,def.tags.includes('cantrip-scaling'));
    if(r.characterDice||r.beams){
      assert.equal(def.level,0);
      assert(r.scale.some(e=>e.kind==='character'&&[5,11,17].every(l=>e.levels.includes(l))));
      for(const table of r.characterDice||[r.beams])assert([5,11,17].every(l=>table[l]));
      character++;
    }
  }
  const find=id=>o.rows.find(s=>s.id===id);
  assert.deepEqual(find('eldritch-blast').beams,{1:1,5:2,11:3,17:4});
  assert.equal(find('toll-the-dead').characterDice.length,2);
  assert.deepEqual(find('chromatic-orb').facets,['acid','cold','fire','lightning','poison','thunder']);
  assert.equal(find('hex').facets.length,7);
  assert.equal(find('teleport').modes.filter(m=>m[1]==='table-row').length,7);
  assert.equal(find('symbol').modes.length,8);
  assert.equal(other.baseSha256,sha);
  const all=Object.values(collections).flatMap(c=>c.files);
  assert.equal(all.length,17);
  assert(all.every(f=>f.sha.length===40 && Array.isArray(f.spells)));
  const missing=all.flatMap(f=>f.spells).map(slug).filter(id=>!o.rows.some(x=>x.id===id));
  assert.deepEqual(missing,other.spells.map(s=>s.id));
  assert.deepEqual(other.spells.map(s=>s.level),[4,7]);
  for(const s of other.spells){
    assert(other.sources.some(v=>v.id===s.source&&v.disposition==='review'));
    assert(!s.classes.length&&!s.optionalClasses.length&&s.tags.includes('restricted'));
  }
  assert.deepEqual([clauses,modes,scaling,character,facets],[1631,304,177,24,126]);
  return {clauses,modes,scaling,character,facets,separate:missing.length};
}
const result=check(options,extra);
const faults=[
 o=>o.rows.pop(), o=>o.rows[0].clauses.pop(),
 o=>o.rows.find(x=>x.id==='hex').scale=[],
 o=>o.rows.find(x=>x.id==='teleport').modes.pop(),
 o=>o.rows.find(x=>x.id==='eldritch-blast').beams[5]=1,
 (o,e)=>e.spells[1].classes.push('wizard'),(o,e)=>e.spells.pop()
];
for(const change of faults){
 const args=structuredClone([options,extra]);
 change(...args);
 assert.throws(()=>check(...args),assert.AssertionError);
}
console.log(JSON.stringify({...result,rejected:faults.length}));
