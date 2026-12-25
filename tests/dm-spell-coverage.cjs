'use strict';
// Independently reconstruct the case dimensions. No client or host unlocks.
// Only reviewed receipts can move a row from unverified to partial here.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const lib=require('./spell-source-join.cjs'),L=require('./spell-levels.cjs');
const base=path.join(__dirname,'../evidence/production/spells');
const read=f=>fs.readFileSync(path.join(base,f));
const sha=file=>crypto.createHash('sha256').update(read(file)).digest('hex');
const json=file=>JSON.parse(read(file));
const signature='800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677';
assert.equal(sha('1.8/r3/worklist.json'),signature);
const book=json('1.8/r3/worklist.json');
const expected=new Map(book.spells.map(x=>[x.id,x]));
const scenes=['board','room','field'];
const owners=[46,79,88,75,53,62,48,28];
function keys(id){
  const d=lib.lookup(id);
  const modes=[d.level?'slot':'cantrip'];
  if(d.tags.includes('ritual'))modes.push('ritual');
  return d.casting.flatMap(([n,t])=>modes.flatMap(m=>scenes.map(scene=>[id,m,n,t,scene].join('/'))));
}
const partial={
  'fire-bolt':['6.1/r3-fire-bolt/receipt.md','Wizard attack'],
  goodberry:['6.2/r3-goodberry/receipt.md','created item and time'],
  'lesser-restoration':['6.3/r3/receipt.md','restoration and recovery'],
  'death-ward':['6.5/r3/receipt.md','16 Cleric casts, field and board'],
  'dimension-door':['6.5/r3/receipt.md','8 isolated traveler configurations'],
  polymorph:['6.5/r3/receipt.md','8 isolated form configurations'],
  'animate-objects':['6.6/r3/receipt.md','6 isolated object configurations'],
  'wall-of-force':['6.6/r3/receipt.md','6 isolated planar walls'],
  'flame-strike':['6.6/r3/receipt.md','20 Cleric casts, field and board'],
  'greater-restoration':['6.6/r3/receipt.md','72 Cleric casts, field and board'],
  regenerate:['6.8/r3/receipt.md','restoration and duration'],
};
function world(m,level){
  const task='6.'+(level+1);
  assert.equal(m.task,task);assert.equal(m.edition,lib.edition);assert.equal(m.inventory,signature);
  assert.equal(m.total,owners[level]);assert.equal(m.qualified,0);
  const ids=lib.entries.filter(s=>s.level===level).map(s=>s.id);
  assert.deepEqual(m.records.map(x=>x.id),ids);
  assert.equal(m.partial,m.records.filter(r=>r.evidence).length);
  const newRows={};
  for(const r of m.records){
    const x=expected.get(r.id);
    assert.equal(x.owner,task);assert.equal(x.source,r.book);assert.equal(x.page,r.page);
    assert.deepEqual(r.scenes,keys(r.id));assert.deepEqual(x.castRanks,r.ranks);
    assert.deepEqual(r.grants,x.access);assert.deepEqual(r.decisions,x.decisions);
    assert.deepEqual(r.shared,x.mechanics);assert.deepEqual(r.open,x.blocked);
    assert.equal(r.scope,r.evidence?'partial':'unverified');
    if(r.evidence){
      const {scope,file,sha256}=r.evidence;
      assert(/^[3456]\.\d\/world-r\d+\/[a-z0-9-]+\.json$/.test(file));
      assert.equal(sha(file),sha256);newRows[r.id]=[file,scope];
    }
  }
  return newRows;
}
const incoming={};
for(const [task,hash] of [
  ['6.4','c6b543f83e41fb981eeed7e81322b12f15a2c53a067d237f7a966bfaf101e764'],
  ['6.7','de4a858dc7c186174841d822998c53123a3800c4e2a405b3ad24b6cf319dfa70'],
  ['5.7','2bdd4bd4ca58ba061fd2abeb030b4faefdff0f6ff87092aaa742d58d6099a66c']]){
  const file=task+'/world-r12/matrix.json';
  assert.equal(sha(file),hash);incoming[task]=hash;
  const m=json(file);
  if(task==='5.7'){
    assert.equal(m.inventory,signature);assert.equal(m.qualified,0);
    assert.deepEqual(m.records.map(r=>r.id),book.spells.filter(x=>x.mechanics.includes(task)).map(x=>x.id));
    for(const r of m.records){
      const x=expected.get(r.id);
      assert.deepEqual(r.clauses,x.option.clauses.map(pair=>pair[0]));
      assert.deepEqual(r.facets,x.decisions);assert.equal(r.verified,false);
    }
  }else Object.assign(partial,world(m,Number(task.at(-1))-1));
}
for(const id of ['mass-healing-word','heal']){
  const targets=[];
  for(const rank of expected.get(id).castRanks)for(const actor of ['hero','ally'])for(const mode of ['board','field','room']){
    const healing=id==='heal';
    targets.push({id,rank,actor,mode,restored:true,hp:healing?70+10*(rank-6):2*rank,rolls:healing?0:rank-2});
  }
  assert.deepEqual(json(partial[id][0]),targets);
}
function coverage(){
  const levels=[],spells=[],sources={},grants={},contexts={},prior={},proofs={};
  let cases=0,held=0,links=0;
  for(const [level,count] of owners.entries()){
    const rows=L.group(level);
    assert.equal(rows.length,count);
    const records=[];
    for(const r of rows){
      const {id,owner,source,page,access,castRanks}=r;
      const ranks=level?Array.from({length:8-level},(_,i)=>level+i):[0];
      assert.deepEqual(castRanks,ranks);
      const sceneKeys=keys(id);
      assert.deepEqual(book.reviews.filter(s=>s.id===id).map(s=>s.key),sceneKeys);
      for(const key of sceneKeys){
        const scene=key.split('/').at(-1);
        contexts[scene]=(contexts[scene]||0)+1;
        cases+=2*(key.split('/')[1]==='ritual'?1:ranks.length);
      }
      sources[source]=(sources[source]||0)+1;
      for(const k of ['held','candidates'])for(const ref of access[k]){
        const g=ref.split('/')[0];grants[g]??={candidates:0,held:0};grants[g][k]++;
        links++;if(k==='held')held++;
      }
      const p=partial[id],d=L.decisions(id);
      const status=p?'partial':'unverified';
      const row={id,owner,source,page,ranks,scenes:sceneKeys,decisions:d,grants:access,
        clauses:r.option.clauses.map(c=>c[0]),shared:r.mechanics,prior:r.status,status,
        open:r.blocked.filter(x=>x!=='confirm modes and grant routes').concat('verify decision and funding cases')};
      if(p){
        row.receipt=p[0];row.scope=p[1];
        proofs[p[0]]??=sha(p[0]);
      }
      records.push(row);spells.push(row);
      prior[r.status]=(prior[r.status]||0)+1;
    }
    levels.push({level,owner:'6.'+(level+1),ids:count,partial:records.filter(x=>x.receipt).length,
      scenes:records.reduce((n,r)=>n+r.scenes.length,0),qualified:0});
  }
  assert.equal(new Set(spells.map(s=>s.id)).size,479);
  assert.equal(new Set(spells.flatMap(s=>s.scenes)).size,1542);
  assert.equal(links,9081);assert.equal(held,1077);
  assert.equal(Object.keys(partial).length,spells.filter(s=>s.receipt).length);
  return {revision:3,edition:lib.edition,inventory:signature,overlay:require('./dm-spell-parameters.cjs').sha256,
    incoming,owners:levels,sources,grants,contexts,prior,proofs,
    totals:{ids:spells.length,partial:Object.keys(partial).length,qualified:0,sceneRankSeatReviews:cases,
      grantReferences:links,held},spells};
}
function validate(data,truth){
  assert.deepEqual(data.totals,truth.totals);assert.deepEqual(data.proofs,truth.proofs);
  assert.equal(data.inventory,signature);assert.equal(data.edition,lib.edition);
  assert.equal(data.spells.length,truth.spells.length);
  data.spells.forEach((s,i)=>assert.deepEqual(s,truth.spells[i]));
  assert.deepEqual(Object.keys(data),Object.keys(truth));
  for(const k of Object.keys(data))if(k!=='spells')assert.deepEqual(data[k],truth[k]);
}
if(require.main===module){
  const data=coverage();
  const emit=(name,o)=>{
    const file=path.join(base,name+'/r3',name==='6'?'coverage.json':'matrix.json');
    if(process.argv[2]==='--record'){
      fs.mkdirSync(path.dirname(file),{recursive:true});
      const rows=o.spells.map(s=>JSON.stringify(s)).join(',\n');
      const {spells,...header}=o;
      fs.writeFileSync(file,JSON.stringify(header).slice(0,-1)+',"spells":[\n'+rows+'\n]}\n',{flag:'wx'});
    }
    validate(JSON.parse(fs.readFileSync(file)),o);
  };
  for(const owner of ['6.5','6.6'])emit(owner,{edition:lib.edition,inventory:signature,overlay:data.overlay,
    totals:data.owners.find(r=>r.owner===owner),spells:data.spells.filter(x=>x.owner===owner)});
  emit('6',data);
  for(const f of [v=>v.spells.pop(),v=>v.spells[1]=v.spells[0],v=>v.spells[0].ranks.push(7),
    v=>v.spells[0].scenes.pop(),v=>v.spells[0].grants.candidates.pop(),v=>v.spells[0].decisions={},
    v=>v.spells[0].status='qualified',v=>v.edition='old',v=>v.proofs={},v=>v.totals.qualified++]) {
    const corrupt=structuredClone(data);f(corrupt);assert.throws(()=>validate(corrupt,data));
  }
  console.log('PASS',data.totals, data.owners.map(s=>s.partial+'/'+s.ids).join(' '),'10 denials');
}
module.exports={coverage};
