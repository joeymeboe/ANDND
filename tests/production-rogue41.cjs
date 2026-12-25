// Public encounter with adjacent party members. No campaign data or user saves.
'use strict';
const BoardSample=require('./class-board54.cjs');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {Area:A,Square:S,DMTactics:D,createTactics,Characters:C}=require('../campaign/game-runtime.cjs');
const K=C.creator,base=require('../campaign/square.json');
const doc={...base,startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const attack={action:'strike',target:'guardian'},plain={...attack,action:'plain-strike'};
const act=aim=>({kind:'act',aim});
const count=(b,kind)=>b.rolls.filter(x=>x.kind===kind).length;
const cold=s=>JSON.parse(JSON.stringify(s));
function battle(seed=1356,lead='rogue',other='fighter',adjust=x=>x){
  const draft=K.party(adjust(K.defaults(lead)),K.defaults(other));
  const b=BoardSample.actors(doc,seed,lead,draft);
  return BoardSample.engage(doc,b);
}
function fixture(seed){
  const s=battle(seed),b=s.battle,T=createTactics(S.map(doc).adapter(s));
  assert.equal(T.owner(b),'hero');
  return {T,b};
}
function resolve(s,label){
  const aim=label.includes('without')?plain:attack;
  const T=createTactics(S.map(doc).adapter(s)),preview=T.preview(s.battle,aim).text;
  const spent=BoardSample.confirm(doc,s,aim);
  BoardSample.verify(doc,cold(spent));
  assert.deepEqual(T.step(cold(s.battle),BoardSample.owner(s),act(aim)).units,spent.battle.units);
  const next={board:spent},offer={preview,label:preview};
  return {next:next.board.battle,offer};
}
test('rapier, both tactical choices, cold receipts and forged consumption',()=>{
  const s=battle(),b=s.battle,u=b.units.hero,p=u.profile;
  assert.equal(p.weapon,'Rapier');
  assert.equal(p.attack,p.mods.dex+p.proficiency);
  assert.equal(p.damage,p.mods.dex);
  const {next,offer}=resolve(s,'Attack Dire wolf');
  assert.match(offer.preview,/Sneak Attack \+1d6/);
  const added=next.rolls.slice(b.rolls.length);
  assert.deepEqual(added.map(r=>[r.kind,r.sides]),[['attack',20],['damage',8],['sneak',6]]);
  assert.equal(b.units.guardian.hp-next.units.guardian.hp,added[1].value+added[2].value+p.damage);
  assert.equal(next.units.hero.sneakUsed,true);
  assert.equal(next.units.hero.action,false);
  assert.equal(next.units.hero.extra,0);
  assert.equal(next.units.hero.bonus,true);
  const skip=resolve(s,'Attack Dire wolf without Sneak Attack').next;
  assert.equal(count(skip,'sneak'),0);
  assert.equal(skip.units.hero.sneakUsed,undefined);
  assert.equal(skip.units.guardian.hp-next.units.guardian.hp,added[2].value);
  const forged=cold(BoardSample.roll(doc,s,{kind:'tactic',actorId:'hero',intent:act(attack),revision:s.revision}));
  delete forged.battle.units.hero.sneakUsed;
  assert.throws(()=>BoardSample.verify(cold(doc),forged));
});
test('advantage, cancellation, reach, prone, conscious ally and spent-use boundaries',()=>{
  const {T,b}=fixture(),a=b.units.hero,t=b.units.guardian,ally=b.units.ally;
  const eligible=()=>!!T.preview(b,attack).sneak;
  assert(eligible());
  ally.hp=0;assert(!eligible());
  t.prone=true;assert(eligible());
  a.prone=true;assert(!eligible());
  ally.hp=1;assert(eligible());
  t.prone=false;assert(!eligible());
  a.prone=false;ally.r=4;assert(!eligible());
  assert.throws(()=>T.step(b,'hero',act(plain)));
  assert.equal(count(T.step(b,'hero',act(attack)),'sneak'),0);
  ally.r=2;ally.invisible=true;assert(eligible());
  t.dodge=true;assert(!eligible());
  a.invisible=true;assert(eligible());
  a.invisible=false;t.dodge=false;
  const used=T.step(b,'hero',act(attack));
  assert.throws(()=>T.step(used,'hero',act(attack)));
  // A second grant of an action on the *same* turn cannot grant a second use.
  used.units.hero.action=true;
  assert.equal(count(T.step(used,'hero',act(attack)),'sneak'),1);
});
test('critical doubles both sets of dice, never the ability bonus; miss leaves the use free',()=>{
  const {T,b}=fixture(1521);
  const next=T.step(b,'hero',act(attack));
  const rolls=next.rolls.slice(b.rolls.length);
  assert.equal(rolls[0].value,20);
  assert.deepEqual(rolls.map(r=>r.sides),[20,8,8,6,6]);
  assert.equal(b.units.guardian.hp-next.units.guardian.hp,
    rolls.slice(1).reduce((n,r)=>n+r.value,b.units.hero.profile.damage));
  assert.deepEqual(T.step(b,'hero',act(attack),rolls),next);
  assert.throws(()=>T.step(b,'hero',act(attack),rolls.slice(0,-1)));
  const miss=fixture(1334).b,after=T.step(miss,'hero',act(attack));
  assert.equal(after.units.guardian.hp,miss.units.guardian.hp);
  assert.equal(after.units.hero.sneakUsed,undefined);
  assert.equal(after.rolls.length,miss.rolls.length+1);
});
test('opportunity attack rechecks from the pre-move square on the enemy turn',()=>{
  const s=battle(1597);
  // The published AI seeks contact. Script a retreat on the real grid
  // so the reaction and its continuation are observable independently.
  const T=createTactics({...S.map(doc).adapter(s),ai:()=>({path:[{q:4,r:0}],target:null})});
  let b=T.step(s.battle,'hero',act(attack));
  assert.equal(count(b,'sneak'),1);
  b=T.step(b,'hero',act({action:'end'}));
  if(T.owner(b)==='ally')b=T.step(b,'ally',act({action:'end'}));
  assert.equal(T.owner(b),'guardian');
  assert.equal(b.units.hero.sneakUsed,undefined);
  b=T.step(b,'guardian',{kind:'auto'});
  assert.equal(b.pending.kind,'opportunity');
  assert.equal(b.pending.actorId,'hero');
  assert.equal(b.pending.sneak,1);
  const react=(accept,fields={})=>T.step(structuredClone(b),'hero',{kind:'react',accept,...fields});
  const hit=react(true);
  assert.equal(count(hit,'sneak'),2);
  assert.equal(hit.pending.actorId,'ally');
  assert.equal(hit.pending.sneak,undefined);
  const moved=T.step(hit,'ally',{kind:'react',accept:false});
  assert.equal(moved.pending,null);
  assert.equal(moved.units.guardian.q,4);
  assert.equal(moved.units.hero.sneakUsed,undefined);
  assert.equal(count(react(true,{plain:true}),'sneak'),1);
  assert.equal(count(react(false),'sneak'),1);
  assert.throws(()=>react(false,{plain:true}));
});
test('a rogue companion uses their own initiative, attack and resources',()=>{
  const s=battle(2,'fighter','rogue');
  assert.equal(BoardSample.owner(s),'ally');
  const {next,offer}=resolve(s,'Attack Dire wolf');
  assert.match(offer.label,/Sneak Attack/);
  assert.equal(next.units.ally.wind,0);
  assert.equal(next.units.ally.action,false);
  assert.equal(next.units.hero.wind,1);
});
test('two adjacent rogues keep their own uses when each accepts a reaction',()=>{
  const s=battle(1597,'rogue','rogue',d=>({...d,name:'Skye'}));
  const T=createTactics({...S.map(doc).adapter(s),ai:()=>({path:[{q:4,r:0}],target:null})});
  let b=T.step(s.battle,'hero',act({action:'end'}));
  assert.equal(T.owner(b),'guardian');
  b=T.step(b,'guardian',{kind:'auto'});
  assert.equal(b.pending.sneak,1);
  b=T.step(b,'hero',{kind:'react',accept:true});
  assert.equal(T.owner(b),'ally');
  assert.equal(b.pending.sneak,1);
  assert.equal(b.units.hero.sneakUsed,true);
  const after=T.step(b,'ally',{kind:'react',accept:true});
  assert.deepEqual(after.rolls.filter(r=>r.kind==='sneak').map(r=>r.actorId),['hero','ally']);
});
test('manual ability extremes give legal initiative, attack, HP, speed and slot values',()=>{
  for(const n of [3,18])for(const cls of ['fighter','wizard','rogue']){
    const s=battle(1356,cls,cls==='fighter'?'wizard':'fighter',d=>{
      d.ability.method='manual';
      for(const k of C.abilities)d.ability.base[k]=n;
      return K.adjust(d);
    });
    const {profile:p,hp,move}=s.battle.units.hero,m=n===3?-3:4;
    assert.equal(p.mods.dex,m);
    assert.equal(hp,p.hitDie+m);
    assert.equal(move,cls==='fighter'&&n===3?20:30);
    if(cls==='wizard'){
      assert.equal(p.maxPrepared,Math.max(1,1+m));
      assert.equal(p.spellAttack,m+2);
    }else assert.equal(p.attack,m+2);
    BoardSample.verify(cold(doc),cold(s));
  }
});
