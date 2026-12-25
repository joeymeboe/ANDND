'use strict';
const assert=require('node:assert/strict');
const {open}=require('../campaign/spell-library.cjs');
const row={id:'melfs-acid-arrow',name:'Melf’s Acid Arrow',level:2,school:'evocation',classes:['wizard'],tags:[],source:'phb'};
const data=JSON.stringify({revision:1,sources:[{id:'phb'},{id:'srd'}],spells:[row]});
const aliases={'acid-arrow':row.id}, old=open(data,{aliases});
const ref=JSON.parse(JSON.stringify(old.reference('Acid Arrow')));
assert.equal(old.lookup("Melf's Acid Arrow"),old.resolve(ref));
assert.equal(old.entries.length,1);
assert.deepEqual(open(data,{aliases,expected:old.edition}).resolve(ref),row);
assert.throws(()=>open(data,{expected:old.edition}),/edition/);
assert.throws(()=>old.resolve({...ref,id:'acid-arrow'}),/unknown/);
assert.throws(()=>old.lookup(row.id).classes.push('bard'));
const revised=open(data.replace('evocation','different'),{aliases});
assert.throws(()=>revised.resolve(ref),/edition/);
assert.deepEqual(old.resolve(ref),row);
for(const patch of [{level:8},{source:'missing'},{level:-1},{classes:['wizard','wizard']},{id:'bad id'}]){
  const batch=JSON.parse(data);
  Object.assign(batch.spells[0],patch);
  assert.throws(()=>open(JSON.stringify(batch)));
}
for(const patch of [{},{id:'other',source:'srd'},{id:'acid-arrow',name:'Another spell'}]){
  const batch=JSON.parse(data);
  batch.spells.push({...row,...patch});
  assert.throws(()=>open(JSON.stringify(batch),{aliases}),/duplicate|ambiguous/);
}
assert.throws(()=>open(data,{aliases:{missing:'none'}}),/unknown/);
assert.throws(()=>open('{"revision":2}'),/unsupported/);
console.log('PASS revision 1 keys, reprints, renamed alias, old lookup, conflicting editions, immutable metadata and rejected collisions');
