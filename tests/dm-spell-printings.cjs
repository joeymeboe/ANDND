'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const root='../evidence/production/spells/',input=root+'1.4/r4-audit/unmatched.json';
const raw=fs.readFileSync(require.resolve(input)),missing=JSON.parse(raw);
const lib=require('./spell-source-join.cjs');
const lists=require('../campaign/dm-spell-lists.cjs');
const p=require('../campaign/dm-spell-printings.json');
const rights=require('../campaign/dm-spell-grants.json');
assert.equal(p.audit,crypto.createHash('sha256').update(raw).digest('hex'));
assert.equal(p.baseSha256,lib.hash);
function verify(rows){
  const ref=Object.entries(missing).flatMap(([k,ids])=>ids.map(id=>k+'/'+id));
  assert.deepEqual(rows.map(x=>x.book+'/'+x.id).sort(),ref.sort());
  assert.equal(new Set(ref).size,101);assert.equal(new Set(rows.map(x=>x.id)).size,97);
  for(const r of rows){
    const d=lib.lookup(r.id);
    assert(d.id===r.id&&d.reprints.includes(r.book));
    if(r.kind==='spell'){
      if(r.book==='eepc'){
        assert(d.source==='xge'&&d.reprints.includes('pota')&&r.index.length&&
          r.index.every(n=>n>=12&&n<=14)&&r.page>=15&&r.page<=24);
      }else if(r.book==='rmr')assert(d.source==='phb'&&r.page>=50&&r.page<=61);
      else assert(r.id==='linked-glyphs'&&r.book==='aitfr-fcd'&&r.page===11);
      assert(lists.hasSource(d,[r.book]));
    }else{
      assert(!lists.hasSource(d,[r.book]));
      if(r.kind==='trait'){
        const g=rights.groups.find(g=>g.id===r.route);
        assert(g?.kind==='ancestry'&&g.routes.some(t=>t.spells.includes(r.id)));
      }else assert(r.kind==='exclude'&&r.id==='gust'&&r.book==='tce'&&r.page===50);
    }
  }
  assert.deepEqual(rows,p.rows);
}
verify(p.rows);
for(const change of [a=>a.pop(),a=>a.push(a[0]),a=>a[0].page++,a=>a.at(-1).kind='spell',
  a=>a.at(-2).route='class-wizard',a=>a[1].index=[]]){
  const a=structuredClone(p.rows);change(a);assert.throws(()=>verify(a));
}
for(const [id,book] of [['gust','tce'],['gust','erlw'],['shape-water','egw'],['wall-of-water','mot']]){
  const host={actor:'hero',cls:'wizard',level:13,books:[book]};
  assert(!lists.lists(lib,host).options.includes(id));
  assert(lists.lists(lib,{...host,books:['xge']}).options.includes(id));
  assert(lists.hasSource(lib.lookup(id),['eepc']));
}
console.log('PASS 101 references, 97 IDs · 97 spell entries, 3 trait associations, 1 excluded reference, 6 corruptions rejected');
