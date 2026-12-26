'use strict';
const BoardSample=require('./class-board54.cjs');
// Cross every ordered class pair on a public board. Do not manufacture
// turns or edit derived stats to reach a desired initiative or check.
const assert=require('node:assert/strict');
const {Area:A,Characters:C,Square:S,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const rules=require('../campaign/production-rules.cjs').createRules(C);
// C.3.3 uses the release-filtered starter and exactly the original 12
// classes. Keep the expanded rules comparison independently runnable.
const core=process.argv.includes('--core'),K=core?C.house43.creator:C.creator2;
const classes=core?Object.keys(require('../evidence/production/death-house/classes43-options.json').groups):Object.keys(K.classes);
const origins=Object.keys(K.origins),backgrounds=Object.keys(K.backgrounds);
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const cold=x=>JSON.parse(A.canonical(x));
const check={kind:'skill',ability:'wis',skill:'Perception',dc:11};
const aim={action:'strike',target:'guardian'};
const counts={},rosters={hero:{},ally:{}};
function build(i,n,id){
  const origin=origins[n%origins.length],background=backgrounds[n%backgrounds.length];
  const d=K.adjust({...K.defaults(classes[i]),name:id==='hero'?'Ans':'Sam',origin,background});
  const seen=rosters[id];seen[origin]=true;seen[background]=true;
  return d;
}
function exercise(draft,id){
  const other=id==='hero'?'ally':'hero';
  const seed=id==='hero'?1356:2;
  let state=BoardSample.engage(doc,BoardSample.actors(doc,seed,draft.cls,draft));
  assert.equal(BoardSample.owner(state),id);
  const a=state.actors[id],p=C.profile(a),b=state.battle;
  const result=rules.compare(a,check,[10]);
  assert.equal(result.actor,id);
  assert.equal(result.modifier,p.skills.Perception);
  assert.equal(result.success,10+p.skills.Perception>=check.dc);
  assert.throws(()=>rules.compare(a,{...check,skill:'Unlisted'},[10]));
  const T=createTactics(S.map(doc).adapter(state));
  assert(!T.preview(b,aim).reason);
  assert(T.preview(b,{...aim,target:other}).reason);
  const before=A.canonical(b);
  const plan=T.step(b,id,{kind:'aim',aim});
  const cancel=T.step(plan,id,{kind:'cancel'});
  assert.deepEqual(cancel.units,b.units);assert.deepEqual(cancel.rolls,b.rolls);
  assert.throws(()=>T.step(plan,other,{kind:'confirm'}));
  assert.equal(A.canonical(b),before);
  const command={kind:'tactic',actorId:id,intent:{kind:'act',aim},revision:state.revision};
  const next=BoardSample.roll(doc,state,command);
  assert.equal(next.battle.units[id].action,false);
  assert.deepEqual(next.actors[other],state.actors[other]);
  assert.throws(()=>BoardSample.roll(doc,next,command));
  const saved=cold(next);
  assert.deepEqual(BoardSample.verify(cold(doc),saved),next);
  saved.actors[other].slots[0]++;
  assert.throws(()=>BoardSample.verify(cold(doc),saved));
}
assert.equal(classes.length,core?12:15);
for(const [i,a] of classes.entries()){
  counts[a]=0;
  for(const [j,b] of classes.entries()){
    const n=i*classes.length+j;
    const draft=K.party(build(i,n,'hero'),build(j,classes.length**2-1-n,'ally'));
    for(const role of ['hero','ally']){
      try{exercise(draft,role)}catch(error){console.error(a,b,role);throw error}
    }
    counts[a]++;
  }
}
for(const role of ['hero','ally'])
  for(const key of [...origins,...backgrounds])assert(rosters[role][key]);
console.log('PASS',JSON.stringify(counts));
const pairs=classes.length**2;
console.log(pairs+' pairs, '+2*pairs+' active checks, '+2*pairs+' encounter decisions and cold replays, both roles, 9 origins, 13 backgrounds. Bad skills, wrong targets, wrong actors, stale commands and altered resources rejected.');
