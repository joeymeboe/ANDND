'use strict';
// Append-only comparison. A second receipt cannot count an ID twice.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const lib=require('./spell-source-join.cjs'),L=require('./spell-levels.cjs');
const root=path.join(__dirname,'../evidence/production/spells');
const read=f=>fs.readFileSync(path.join(root,f));
const hash=f=>crypto.createHash('sha256').update(read(f)).digest('hex');
const previous='6/r3/coverage.json',world='5.7/world-r17/referrals.json';
const prior=JSON.parse(read(previous)),refs=JSON.parse(read(world));
assert.equal(hash(previous),'11500629dbca2c6e12a1e39828e04af1fcb5e16d6e34fc54c2246e14a104c935');
assert.equal(hash(world),'f19dd1d204f8f6babfddeaa379518af727034cec36da57ad41fe95ae358f4f25');
const additions={
 'hold-person':[['4.3/r3/receipt.md','single concentration and individual repeat saves'],
    ['8.2/r4/earned.sha256','host confirmation and repeat scheduling']],
 'hold-monster':[['6.6/r4/receipt.md','Bard slots, mixed targets and release'],
    ['8.2/r4/earned.sha256','host scheduling and four earned Bard histories']],
 'mass-cure-wounds':[['6.6/r4/receipt.md','chosen subset at all three ranks']],
 'scorching-ray':[['3.7/r3/receipt.md','shared attack resolution']]
};
function join(r){
  assert.equal(r.edition,lib.edition);assert.equal(r.inventory,prior.inventory);
  assert.equal(r.prior,prior.incoming['5.7']);
  const old=JSON.parse(read('5.7/world-r12/matrix.json'));
  const ids=[...old.records.map(x=>x.id),'unseen-servant','skywrite','beast-sense','tongues',
    'arcane-eye','create-homunculus','heroes-feast','true-seeing'];
  assert.deepEqual(r.records.map(x=>x.id).sort(),ids.sort());
  const supplements=new Map();
  for(const row of r.records){
    const x=prior.spells.find(s=>s.id===row.id);
    assert.equal(row.qualified,false);assert.equal(x.owner,row.owner);
    assert.deepEqual(L.decisions(x.id),row.decisions);
    if(row.laterPartial){
      const {scope,file,sha256}=row.laterPartial;
      assert.equal(sha256,hash(file));
      supplements.set(x.id,[file,scope]);
    }
  }
  const proofs={},spells=[],counts=[];
  for(let n=0;n<=7;n++){
    const source=L.group(n),owner='6.'+(n+1);
    let partial=0;
    for(const x of source){
      const {id}=x,p=prior.spells.find(s=>s.id===id),entries=[];
      assert.equal(p.owner,owner);assert.deepEqual(x.castRanks,p.ranks);assert.deepEqual(x.access,p.grants);
      if(p.receipt){assert.equal(prior.proofs[p.receipt],hash(p.receipt));entries.push([p.receipt,p.scope])}
      if(supplements.has(id))entries.push(supplements.get(id));
      if(Object.hasOwn(additions,id))entries.push(...additions[id]);
      for(const [file] of entries)proofs[file]=hash(file);
      assert.equal(entries.length,new Set(entries.map(([k])=>k)).size);
      if(entries.length)partial++;
      spells.push({id,owner,status:entries.length?'partial':'unverified',entries});
    }
    if(r.totals[owner])assert.equal(r.totals[owner].partial,partial);
    counts.push({owner,ids:source.length,partial,qualified:0});
  }
  assert.equal(spells.length,479);
  return {revision:4,previous:hash(previous),referrals:hash(world),inventory:prior.inventory,edition:lib.edition,
    inputs:proofs,counts,totals:{ids:spells.length,partial:counts.reduce((n,c)=>n+c.partial,0),qualified:0},spells};
}
const combined=join(refs);
const file='6/r4/receipts.json',out=path.join(root,file);
if(process.argv[2]==='--record'){
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.writeFileSync(out,JSON.stringify(combined,null,2)+'\n',{flag:'wx'});
}
assert.deepEqual(JSON.parse(read(file)),combined);
for(const change of [x=>x.records.pop(),x=>x.records.push(x.records[0]),x=>x.records[0].decisions={},
  x=>x.records[1].qualified=true,x=>x.records.find(r=>r.laterPartial).laterPartial.sha256='stale',x=>x.inventory='old']){
  const bad=structuredClone(refs);change(bad);assert.throws(()=>join(bad));
}
console.log('PASS',combined.totals,combined.counts.map(row=>row.partial).join('/'),'6 denials',hash(file));
