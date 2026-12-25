'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {open}=require('../campaign/spell-library.cjs');
const path=require('node:path');
const aliases=require('../campaign/dm-spell-aliases.json');
const census=require('../evidence/production/spells/1.2/census.json');
const bytes=fs.readFileSync(path.join(__dirname,'../campaign/dm-spell-sources.json'));
const expected='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const lib=open(bytes,{aliases,expected});
function verify(){
  const raw=JSON.parse(bytes),levels=Array(8).fill(0);
  for(const row of lib.entries){
    levels[row.level]++;
    const ref=lib.reference(row.id);
    assert.equal(lib.resolve(JSON.parse(JSON.stringify(ref))),row);
    assert.equal(lib.lookup(row.name),row);
    for(const alias of row.aliases)assert.equal(lib.lookup(alias),row,alias);
    for(const id of row.reprints)assert(raw.sources.some(s=>s.id===id),row.id+' reprint '+id);
  }
  for(const [key,id] of Object.entries(aliases))assert.equal(lib.lookup(key).id,id);
  for(const s of census.spells){
    assert.equal(lib.lookup(s.id)?.level,s.level,s.id);
    assert.equal(lib.reference(s.id).id,s.id);
  }
  assert.deepEqual(levels,[46,79,88,75,53,62,48,28]);
  console.log('PASS',raw.sources.length,'sources,',lib.entries.length,'round trips,',Object.keys(aliases).length,
    'aliases,',census.spells.length,'release IDs with matching base levels. Edition',lib.edition);
  require('./spell-cases.cjs').verify(lib);
}
if(require.main===module)verify();
module.exports=lib;
