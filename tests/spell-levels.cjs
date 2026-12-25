// Read-only handoff for independent level owners. No runtime registration.
'use strict';
const assert=require('node:assert/strict');
const lib=require('./spell-source-join.cjs');
const control=require('./spell-cases.cjs');
const report=require('../evidence/production/spells/1.8/r3/worklist.json');
const options=require('../campaign/dm-spell-options.json');
const grants=require('./dm-spell-grants.cjs');
const index=grants.index();
assert.equal(report.schema,'spell-gap/3');
assert.equal(report.sidecars.find(f=>f.file.endsWith('dm-spell-grants.json')).sha256,grants.sha256);
const assertLevel=n=>assert(Number.isInteger(n)&&n>=0&&n<=7,'expected spell level 0–7');
assert.equal(report.edition,lib.edition);
assert.equal(options.baseSha256,lib.hash);
function group(level){
  assertLevel(level);
  const owner='6.'+(level+1);
  const rows=report.spells.filter(r=>r.owner===owner);
  assert.deepEqual(rows.map(x=>x.id),lib.entries.filter(r=>r.level===level).map(x=>x.id));
  for(const row of rows){
    assert.equal(row.level,level);
    assert.deepEqual(row.option,options.rows.find(x=>x.id===row.id));
    assert.deepEqual([...row.access.candidates,...row.access.held].sort(),[...index.bySpell[row.id]].sort());
    assert.equal(row.decisions.id,row.id);
  }
  return structuredClone(rows);
}
function one(id){
  const row=lib.lookup(id);
  assert(row&&row.id===id,'use a canonical ID');
  const scope=group(row.level).find(r=>r.id===id);
  return {edition:lib.edition,revision:report.revision,definition:row,scope,
    scenes:structuredClone(report.reviews.filter(r=>r.id===id))};
}
// In 1.5, shape(q, library) checks the five release controls only. Here the
// extended case also binds edition, base-level owner and declared slot rank.
// This validates a test vector. Actual entitlement comes from the host.
function validate(level,q){
  assertLevel(level);
  control.shape(q);
  const s=lib.resolve({edition:q.edition,id:q.spell});
  assert.equal(s.level,level,'wrong level owner');
  assert(['cantrip','slot','ritual','use'].includes(q.mode));
  assert(Number.isInteger(q.rank)&&q.rank>=level&&q.rank<=7);
  assert.equal(q.cost.slot,q.mode==='slot'?q.rank:0);
  if(q.mode==='ritual')assert(q.rank===level&&s.tags.includes('ritual'));
  if(q.mode==='cantrip')assert(level===0&&q.rank===0);
  if(q.mode==='slot')assert(level>0);
  if(q.mode==='use')assert.equal(level===0,q.rank===0);
  if(q.route==='ordinary')assert(s.classes.includes(q.grant)&&q.mode!=='use');
  else {
    assert(q.route==='exception'&&typeof q.grantRef==='string');
    const scope=report.spells.find(row=>row.id===s.id);
    assert(scope.access.candidates.includes(q.grantRef),'unapproved candidate reference');
    const [key,n]=q.grantRef.split('/');
    const g=index.groups.get(key),t=g.routes[Number(n)-1];
    assert(g.id===q.grant&&g.kind!=='class'&&!g.review&&t.spells.includes(s.id));
    if(t.castRank!==undefined)assert.equal(q.rank,t.castRank);
  }
}
function compare(level,q,observed){
  validate(level,q);
  control.compare(q,observed);
}
function check(){
  const counts=Array.from({length:8},(_,i)=>group(i).length);
  assert.deepEqual(counts,[46,79,88,75,53,62,48,28]);
  const vector={edition:lib.edition,actor:'ally',spell:'regenerate',rank:7,grant:'cleric',
    route:'ordinary',context:'field',trigger:'minute',target:'hero',mode:'slot',
    cost:{slot:7,actions:1,seconds:60},rolls:[[8,4],[8,4],[8,4],[8,4]],
    end:{hp:33},visible:[],reject:'interrupted'};
  validate(7,vector);
  const high=one('regenerate');
  assert.equal(high.scope.owner,'6.8');
  assert.equal(high.scenes.length,3);
  assert.throws(()=>one('diminishing-repose'));
  for(const q of control.cases)validate(lib.lookup(q.spell).level,
    {...q,edition:lib.edition,route:'ordinary',rank:lib.lookup(q.spell).level});
  for(const patch of [{edition:'old'},{rank:6},{rank:8},{cost:{...vector.cost,slot:6}},
    {mode:'ritual',cost:{...vector.cost,slot:0}},{route:'exception'},{grant:'monk'}])
    assert.throws(()=>validate(7,{...vector,...patch}));
  assert.throws(()=>validate(6,vector));
  const pick={...vector,route:'exception',grant:'class-phb-bard',grantRef:'class-phb-bard/2'};
  validate(7,pick);
  assert.throws(()=>validate(7,{...pick,grantRef:'class-phb-bard/1'}));
  assert.throws(()=>validate(7,{...pick,grant:'unknown'}));
  assert.throws(()=>validate(7,{...pick,grantRef:'unknown/2'}));
  assert.throws(()=>compare(7,vector,{actor:'ally',cost:vector.cost,rolls:vector.rolls,end:{hp:32},visible:[]}));
  console.log('PASS levels',counts.join('/'),'canonical IDs, grant and clause references, 7 example vectors, 13 rejected changes');
}
if(require.main===module){
  const [, ,flag,value]=process.argv;
  if(flag==='--level'){
    const rows=group(Number(value));
    for(const row of rows)console.log(row.owner,row.id,row.source,row.page,row.status);
  }else if(flag==='--spell')console.log(JSON.stringify(one(value),null,2));
  else{assert.equal(flag,undefined);check()}
}
// The historical scope is immutable. The reviewed supplement is opt-in.
const decisions=id=>require('./dm-spell-parameters.cjs').get(id);
module.exports={group,one,validate,compare,decisions};
