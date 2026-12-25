'use strict';
// Review of the 391 deferred origins. No row is a grant on its own.
const assert=require('node:assert/strict');
const {index,sha256}=require('./dm-spell-grants.cjs'),all=index();
const data=require('../campaign/dm-spell-conditions.json');
const W=require('../campaign/dm-spell-wands.cjs');
const local=require('../evidence/production/spells/1.6/r3/local.json');
const rows=[...all.groups.values()].filter(g=>g.review);
function audit(input){
  assert.equal(input.grantSha256,sha256);assert.equal(input.revision,4);
  assert.deepEqual(input.rows.map(r=>r.id),rows.map(g=>g.id));
  const counts={},edges={},positions=new Set(),authorized=[];
  let total=0;
  for(const [i,r] of input.rows.entries()){
    const g=rows[i];
    const size=g.routes.reduce((n,t)=>n+t.spells.length,0);
    const k=r.disposition;
    counts[k]=(counts[k]||0)+1;edges[k]=(edges[k]||0)+size;total+=size;
    if(r.owner[0]==='xml'){
      assert.equal(g.id,'xml-item-'+r.owner[1]);
      const x=local.rows[r.owner[1]];
      assert.equal(x.src,g.source);
      if(k==='alias'){
        const target=all.groups.get(r.to);
        assert.equal(target.source,x.src);
        assert.equal(target.kind,'reward');assert.equal(target.page,232);
        assert.deepEqual(target.routes.flatMap(t=>t.spells),x.edges.map(t=>t[0]));
      }else assert.equal(r.authority,'local-item');
    }else if(r.authority==='setting-option'){
      assert.equal(k,'hold');assert.equal(g.review,'setting-material');
      assert.deepEqual(r.owner,[g.index,g.source,g.page]);
    }else{
      assert.equal(r.owner[0],g.index);assert(Number.isSafeInteger(r.owner[1])&&r.owner[1]>=1);
      const p=r.owner.join('/');
      assert(!positions.has(p));positions.add(p);
      assert(!r.markers.includes('qualified'));
      if(k==='conditional'){
        assert.equal(g.source,'dmg');assert.equal(r.authority,'held-attuned-wand');
        assert.equal(r.max,7);assert.equal(r.attune,'spellcaster');
        assert.deepEqual(r.dcHints,[r.dc]);assert(r.diceHints.includes('1d6+1'));
        for(const flag of ['charge','activation','holding','dawn','cast','destroy'])
          assert(r.markers.includes(flag));
        authorized.push(g.id);
      }else assert.equal(k,'hold');
    }
    if(k!=='conditional')assert.throws(()=>W.offers({group:r.id,held:true,holder:'hero',remaining:1,
      instance:'test',attunementVerified:true,spellcasterVerified:true,attunedTo:'hero'},'hero'));
    assert.deepEqual(r,data.rows[i]);
  }
  assert.equal(total,1077);assert.equal(positions.size,372);
  assert.deepEqual(authorized,['dmg-item-276','dmg-item-279','dmg-item-280','dmg-item-284','dmg-item-285']);
  return {conditions:W.sha256,counts,edges,positions:positions.size,nonGrantControls:input.rows.length-authorized.length};
}
const result=audit(data);
for(const change of [a=>a.pop(),a=>a.push(a[0]),a=>a[0].owner[1]++,a=>a[0].disposition='conditional',
  a=>a.find(r=>r.disposition==='alias').to='class-cleric',a=>a.find(r=>r.dc).dc=19,
  a=>a.find(r=>r.dc).markers=[],a=>a.find(r=>r.disposition==='conditional').extraPerRank++]) {
  const m=structuredClone(data);change(m.rows);assert.throws(()=>audit(m));
}
console.log(JSON.stringify({...result,rejections:8}));
