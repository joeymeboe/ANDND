// Derived case dimensions only. Do not publish this as cast permissions.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const digest=file=>crypto.createHash('sha256').update(fs.readFileSync(require.resolve(file))).digest('hex');
const lib=require('./spell-source-join.cjs');
const path='../campaign/dm-spell-parameters.json',data=require(path);
const sha256='ffad59005e50dd4ab7583c02ada31e56a8a000e68ed7302b3a98102cf4f198a2';
const base='../evidence/production/spells/1.8/r3/worklist.json',work=require(base);
assert.equal(digest(path),sha256);
assert.equal(digest(base),'800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677');
assert.equal(lib.edition,work.edition);
function validate(overlay){
  assert.equal(overlay.revision,4);
  assert.equal(overlay.baseSha256,lib.hash);
  assert.equal(overlay.modeSha256,digest('../campaign/dm-spell-modes.json'));
  assert.deepEqual(overlay.rows.map(r=>r.id),work.spells.filter(s=>s.decisions.review).map(s=>s.id));
  const rows=new Map(overlay.rows.map(x=>[x.id,x]));
  const out=new Map();
  for(const s of work.spells){
    const old=s.decisions;
    assert.equal(old.id,s.id);
    const r=rows.get(s.id);
    if(r){
      assert.deepEqual(r.ref,[s.source,s.page]);
      assert.deepEqual(r,data.rows[rowsIndex.get(s.id)]);
      assert.equal(typeof r.subject,'string');
      for(const k of ['parameters','triggers','follow']){
        if(!Object.hasOwn(r,k))continue;
        assert(Array.isArray(r[k])&&r[k].length);
        assert.equal(r[k].length,new Set(r[k]).size);
        for(const v of r[k])assert(/^[a-z0-9-]+$/.test(v));
      }
    }
    const result=structuredClone(r||old);
    assert(!Object.hasOwn(result,'review'));
    assert(result.structure?.length||result.facets?.length||result.parameters?.length||result.subject);
    out.set(s.id,result);
  }
  assert.equal(out.size,479);
  return out;
}
const rowsIndex=new Map(data.rows.map((x,i)=>[x.id,i]));
const all=validate(data);
function get(id){
  assert(all.has(id),'expected canonical ID');
  return structuredClone(all.get(id));
}
if(require.main===module){
  for(const change of [v=>v.rows.pop(),v=>v.rows.push(v.rows[0]),v=>v.revision=3,v=>v.modeSha256='',
    v=>v.rows[0].ref[1]++,v=>v.rows[0].id='acidsplash',v=>v.rows[0].subject='other',
    v=>delete v.rows.find(r=>r.id==='flame-strike').parameters,v=>v.rows[0].grant=true]){
    const m=structuredClone(data);change(m);assert.throws(()=>validate(m));
  }
  assert.throws(()=>get('diminishing-repose'));
  const copy=get('flame-strike');copy.parameters.length=0;
  assert.deepEqual(get('flame-strike').parameters,['upcast-fire-or-radiant']);
  assert.deepEqual(get('death-ward').triggers,['zero-hp','instant-death']);
  assert.equal(get('chaos-bolt').structure.length,8);
  const count=k=>data.rows.filter(r=>r[k]).length;
  console.log('PASS',all.size,'IDs,',data.rows.length,'subject supplements,',count('parameters'),'choice sets,',
    count('follow'),'follow-ups,',count('triggers'),'trigger sets, 10 denials');
}
module.exports={sha256,get};
