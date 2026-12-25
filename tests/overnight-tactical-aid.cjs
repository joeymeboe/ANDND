'use strict';
// Public yard and real House clock. Only the catalog lookup is replaced.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const {compileFunction}=require('node:vm');
const {Square:S,Characters:C,createTactics}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const L=require('../campaign/dm-house-lifecycle43.cjs');
const aid=require('../campaign/session-aid43.cjs');
const H=C.house43,K=H.creator,doc=require('../campaign/square.json');
const file=require.resolve('../campaign/dm-house-board43.cjs'),load=createRequire(file),mod={exports:{}};
compileFunction(readFileSync(file,'utf8'),['require','module'],{filename:file})(id=>id==='./house-board-data.cjs'?
  {map:()=>doc}:load(id),mod);
const board=mod.exports.bind();
function begin(caster='hero',seed=11,ally='cleric'){
  const partyBuild=K.party(K.defaults('cleric'),{...K.defaults(ally),name:'Pip'});
  const s=E.start({inventory:{entry:'yard'}},{play:'d'.repeat(32),seed,partyBuild});
  s.actor=caster;
  for(const level of [2,3]){
    const a=s.sheets[caster],picks=H.level(a,level).picks;
    if(level===3)picks['growth-spell-prepared'][0]='aid';
    H.checkAdvance(a,{level,picks});
    s.sheets[caster]=C.growth.apply(a,{level,picks});
  }
  s.sheets[caster]=C.longRest(s.sheets[caster]);
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,0,1];
  let cast;
  aid.collect(E,s,(_,key,label,verb,h)=>{if(key.target==='both')cast=h},()=>true);
  cast.run([]);return s;
}
function enter(s,solo=false){
  if(solo)s.members.ally.place='away';
  s.actor='hero';
  const f=s.fight={party:solo?['hero']:['hero','ally'],hp:[37],place:'yard'};
  const initial=structuredClone(s),actors=Object.fromEntries(Object.entries(initial.sheets).map(([k,v])=>[k,{...v,potions:0}]));
  const incoming=L.enter(initial,initial.fight);
  if(s.senses)incoming.fieldFocus=s.senses.map(({until,...r})=>({...r,seconds:until-s.clock}));
  board.create(s,f,[]);
  const b=f.board,input={seed:b.initialSeed,actors,members:f.party,...incoming};
  const T=createTactics(S.map(doc).adapter({floor:'yard',positions:f.start,foe:{q:3,r:1}}));
  T.validate(b,input);
  assert.deepEqual(T.create(input,'yard',{guardian:37},b.rolls),b);
  const forged=structuredClone(b);
  forged.units.hero.fieldAid.sources[0].expires++;
  assert.throws(()=>T.validate(forged,input));
  for(const id of f.party){
    const u=b.units[id],v=aid.read(s,id);
    assert.deepEqual([u.hp,u.maxHp],[v.hp,v.maxHp]);
    assert.equal(u.profile.maxHp,C.profile(s.sheets[id]).maxHp);
  }
  return b;
}
function act(s,action){
  const cmd=action?{kind:'act',aim:{action}}:null;
  const cold=structuredClone(s),rows=[],other=[];
  const result=board.advance(s,cmd,rows);
  assert.equal(board.advance(cold,cmd,other),result);
  assert.deepEqual([cold,other],[s,rows]);
  for(const id of s.fight.party){
    const u=s.fight.board.units[id],v=aid.read(s,id);
    assert.deepEqual([u.hp,u.maxHp],[v.hp,v.maxHp]);
    C.profile(s.sheets[id]);
  }
  assert(!Object.hasOwn(s.fight,'aidThrough'));
  return rows;
}
{
  // Absent caster does not take a turn. Both deadlines survive a retreat.
  const s=begin('ally'),base=s.sheets.hero.hp;
  s.members.hero.drain=2;aid.write(s,'hero',base+3);
  const b=enter(s,true);
  assert(!b.units.ally);assert(!JSON.stringify(b.units.hero.fieldAid).includes('ally'));
  assert.equal(b.units.hero.maxHp,base+3);
  act(s);act(s,'withdraw');
  assert(s.fight.board.result);
  s.fight=null;
  assert.equal(aid.read(s,'hero').until,28800);assert.equal(aid.read(s,'ally').until,28800);
  const hp=aid.read(s,'hero').hp;
  E.tick(s,28800-s.clock,[]);
  assert.equal(aid.read(s,'hero').hp,Math.max(0,hp-5));
  assert(!s.aid);
}
{
  const s=begin();E.tick(s,28800-s.clock-5,[]);
  enter(s);act(s);
  assert.equal(s.actor,'hero');act(s,'end');
  assert.equal(s.actor,'ally');
  const rows=act(s,'end');
  assert.equal(s.fight.board.round,2);
  assert.equal(rows.filter(r=>r.cause.startsWith('aid.expired.')).length,2);
  assert(!s.aid);assert(!s.fight.board.units.ally.fieldAid);
}
{
  const s=begin();E.tick(s,28800-s.clock-1,[]);
  aid.write(s,'ally',3);s.senses=[{caster:'ally',id:'detect-magic',until:s.clock+600}];
  enter(s);act(s);act(s,'end');
  const rows=act(s,'end');
  const b=s.fight.board,u=b.units.ally;
  assert.equal(u.hp,0);assert(!u.dead);assert(u.prone);assert(!u.fieldFocus);assert(!s.senses);
  assert.equal(u.failures,0);assert.equal(b.rolls.filter(r=>r.kind==='concentration').length,0);
  assert.equal(rows.filter(r=>r.target==='ally'&&r.cause.startsWith('aid.expired.')).length,1);
  assert(!s.aidRecovery);
}
{
  const s=begin();E.tick(s,28800-s.clock-2,[]);
  aid.write(s,'ally',4);
  enter(s);act(s);
  const rows=act(s,'withdraw');
  assert(s.fight.board.result);assert.equal(s.sheets.ally.hp,0);
  assert.equal(s.members.ally.status,'alive');
  assert.equal(rows.filter(r=>r.target==='ally'&&r.cause.startsWith('aid.expired.')).length,1);
  assert(!s.aid);
}
{
  // A waiting recipient also loses Aid on time. Combat cannot grant a
  // death save to a character who never joined the tactical order.
  const s=begin();E.tick(s,28800-s.clock-1,[]);
  aid.write(s,'ally',3);enter(s,true);act(s);act(s,'withdraw');
  assert.deepEqual(s.aidRecovery,{ally:true});assert.equal(s.sheets.ally.hp,0);
  assert.equal(s.members.ally.status,'alive');assert(!s.fight.board.units.ally);
}
{
  const s=begin('hero',11,'pugilist');
  for(const level of [2,3,4]){
    const a=s.sheets.ally,picks=H.level(a,level).picks;
    H.checkAdvance(a,{level,picks});
    s.sheets.ally=C.growth.apply(a,{level,picks});
  }
  const a=s.sheets.ally;
  a.pugilist.deep=6;a.pugilist.exhaustion=3;
  s.members.ally.exhaustion=3;s.members.ally.drain=2;
  aid.write(s,'ally',24);
  const cap=Math.floor(C.profile(a).maxHp/2);
  const lethal=structuredClone(s);
  lethal.members.ally.drain=cap+5;
  aid.write(lethal,'ally',4);
  assert.deepEqual(E.tick(lethal,6,[]),['ally']);
  assert.equal(lethal.members.ally.status,'lost');
  const field=structuredClone(s);
  E.tick(field,6,[]);
  assert.equal(C.profile(field.sheets.ally).maxHp,cap);
  assert.equal(aid.read(field,'ally').hp,cap+3);
  enter(s);act(s);
  for(let n=0;s.fight.board.round===1&&n<2;n++)act(s,'end');
  assert.equal(s.fight.board.round,2);
  const u=s.fight.board.units.ally;
  assert.equal(u.profile.maxHp,cap);
  assert.equal(u.maxHp,cap+3);assert.equal(u.hp,cap+3);
}
console.log('PASS Aid transfer · measured House board, replay, overflow, split party, withdrawal, round expiry, downing and focus loss.');
