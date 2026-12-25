// Public tabletop fixtures only. Exercise creator 2 through the shared
// tactical reducer, then replay real Square commands from canonical JSON.
'use strict';
const BoardSample=require('./class-board54.cjs');
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Area:A,Characters:C,Square:S,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth;
const adjacent={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const far={...adjacent,start:{hero:[1,1],ally:[2,2]}};
const attack={action:'strike',target:'guardian'},plain={...attack,action:'plain-strike'};
const act=aim=>({kind:'act',aim}),count=(b,kind)=>b.rolls.filter(r=>r.kind===kind).length;
const cold=x=>JSON.parse(A.canonical(x));
function draft(cls,options={},origin='Human'){
  const d=K.defaults(cls);d.origin=origin;
  for(const [key,value] of Object.entries(options))d.picks['gear-'+key]=[value];
  return K.adjust(d);
}
function start(hero,ally=draft('fighter'),seed=1356,doc=adjacent){
  const party=K.party(hero,{...ally,name:'Echo'});
  const state=BoardSample.actors(doc,seed,hero.cls,party);
  const s=BoardSample.engage(doc,state);
  const b=s.battle,map=S.map(doc).adapter(s);
  return {s,b,map,T:createTactics(map)};
}
function step(s,intent,doc=adjacent){
  return BoardSample.roll(doc,s,{kind:'tactic',actorId:BoardSample.owner(s),intent,revision:s.revision});
}
function advanced(cls,subclass,options={},seed=1356){
  const {s,map,T}=start(draft(cls,options),draft('fighter'),seed);
  let a=s.actors.hero;
  for(const level of [2,3]){
    const chosen=level===3?{'growth-subclass':[subclass]}:{};
    a=G.apply(a,{level,picks:G.options(a,level,chosen).picks});
  }
  const actors={...s.actors,hero:a};
  const b=T.create({...s,seed,actors},s.floor);
  assert.equal(T.owner(b),'hero');
  return {T,b,map};
}
test('initiative follows the trained Bard profile on creation and replay',()=>{
  const {s,T}=start(draft('bard'));
  let hero=s.actors.hero;
  for(const level of [1,2,3]){
    if(level>1)hero=G.apply(hero,{level,picks:G.options(hero,level,{}).picks});
    const current={...s,actors:{...s.actors,hero}};
    const b=T.create(current,s.floor);
    const face=b.rolls.find(r=>r.kind==='initiative'&&r.actorId==='hero').value;
    assert.equal(b.units.hero.initiative,face+C.profile(hero).mods.dex+Number(level>1));
    T.validate(cold(b),current);
    const wrong=cold(b);wrong.units.hero.initiative--;
    assert.throws(()=>T.validate(wrong,current));
  }
});
test('every new class has one primary action and only the active actor can confirm',()=>{
  for(const cls of Object.keys(K.classes)){
    const {b,T}=start(draft(cls));
    const strikes=T.actions(b).filter(x=>x.id==='strike');
    assert.equal(strikes.length,1,cls);assert(!strikes[0].reason);
    assert(strikes[0].label.includes(b.units.hero.profile.weapon));
    assert(!T.preview(b,attack).reason);
    assert(T.preview(b,{...attack,target:'ally'}).reason);
    assert(T.preview(b,{...attack,target:'missing'}).reason);
    const pre=T.step(b,'hero',{kind:'aim',aim:attack});
    assert.equal(pre.rolls.length,b.rolls.length);assert(pre.units.hero.action);
    assert.throws(()=>T.step(pre,'ally',{kind:'confirm'}));
    const cancel=T.step(pre,'hero',{kind:'cancel'});
    assert.equal(cancel.rolls.length,b.rolls.length);assert(cancel.units.hero.action);
    const hit=T.step(pre,'hero',{kind:'confirm'});
    assert(!hit.units.hero.action);assert.equal(hit.units.hero.extra,0);
    assert.equal(count(hit,'attack'),b.units.hero.profile.primary.kind==='ranged'?2:1);
    assert.throws(()=>T.step(hit,'hero',act(attack)));
  }
});
test('board range, blocked sight, close threats, long distance and small size affect the same roll and preview',()=>{
  const {s,b,map,T}=start(draft('rogue',{ready:'shortbow'}),undefined,1356,far);
  assert(b.units.hero.hasAmmo);assert.equal(T.preview(b,attack).sneak,1);
  const remote=step(s,act(attack),far);
  assert.equal(count(remote.battle,'attack'),1);assert.equal(count(remote.battle,'sneak'),1);
  assert.deepEqual(BoardSample.verify(cold(far),cold(remote)),remote);
  const ctx={actor:BoardSample.owner(s),revision:s.revision,play:'public-profile-test'};
  const text=T.preview(b,attack).text;
  assert.match(text,/Sneak Attack/);
  assert.match(T.actions(b).find(a=>a.id==='strike').label,/Shortbow/);
  const confirmed=BoardSample.confirm(far,s,attack);
  assert.deepEqual(confirmed.battle.units,remote.battle.units);
  const wrong=cold(remote);wrong.battle.units.hero.hasAmmo=false;
  assert.throws(()=>BoardSample.verify(cold(far),wrong));
  const none=structuredClone(b);none.units.hero.hasAmmo=false;
  assert(T.preview(none,attack).reason);assert.throws(()=>T.step(none,'hero',act(attack)));
  const source=draft('rogue',{mode:'funds','buy-1':'shortbow',ready:'shortbow'});
  assert.equal(K.review(source).gear.attack.id,'unarmed');
  const distance=feet=>createTactics({...map,distance:(a,c)=>
    [a.id,c.id].includes('hero')&&[a.id,c.id].includes('guardian')?feet:map.distance(a,c)});
  assert.equal(distance(80).preview(b,attack).sneak,1);
  const long=distance(85);assert.equal(long.preview(b,attack).sneak,undefined);
  assert.match(long.preview(b,attack).text,/Disadvantage/);
  assert.equal(count(long.step(b,'hero',act(attack)),'attack'),2);
  assert(distance(325).preview(b,attack).reason);
  const blocked=createTactics({...map,sight:()=>({clear:false,visible:false})});
  assert(blocked.preview(b,attack).reason);
  const close=start(draft('rogue',{ready:'shortbow'}));
  assert.equal(close.T.preview(close.b,attack).sneak,undefined);
  assert.equal(count(close.T.step(close.b,'hero',act(attack)),'attack'),2);
  const small=start(draft('barbarian',{},'Halfling'));
  assert.match(small.T.preview(small.b,attack).text,/Disadvantage/);
  assert.equal(count(small.T.step(small.b,'hero',act(attack)),'attack'),2);
  const short=start(draft('fighter'),undefined,1356,far);
  assert(short.T.preview(short.b,attack).reason);
});
test('Sneak Attack follows active finesse or ranged attack, actor, reach and once-per-turn consent',()=>{
  const {b,T}=start(draft('fighter'),draft('rogue',{ready:'dagger'}),2);
  assert.equal(T.owner(b),'ally');
  assert.equal(T.preview(b,attack).sneak,1);
  const chosen=T.step(b,'ally',act(attack));
  assert.equal(chosen.units.ally.sneakUsed,true);assert.equal(chosen.units.hero.sneakUsed,undefined);
  assert(chosen.rolls.slice(b.rolls.length).every(r=>r.actorId==='ally'));
  const declined=T.step(b,'ally',act(plain));assert.equal(count(declined,'sneak'),0);
  chosen.units.ally.action=true;
  assert.equal(T.preview(chosen,attack).sneak,undefined);
  assert.throws(()=>T.step(chosen,'ally',act(plain)));
  b.units.hero.hp=0;assert.equal(T.preview(b,attack).sneak,undefined);
  b.units.guardian.prone=true;assert.equal(T.preview(b,attack).sneak,1);
  const no=start(draft('rogue',{mode:'funds','buy-1':'mace'}));
  assert.equal(no.T.preview(no.b,attack).sneak,undefined);
  assert(!no.T.actions(no.b).some(x=>x.id==='plain-strike'));
  const miss=start(draft('rogue',{primary:'shortsword'}),undefined,1334);
  assert.equal(miss.T.step(miss.b,'hero',act(attack)).units.hero.sneakUsed,undefined);
  const high=advanced('rogue','thief',{primary:'shortsword'},1521);
  assert.equal(high.T.preview(high.b,attack).sneak,2);
  const crit=high.T.step(high.b,'hero',act(attack));
  assert.equal(count(crit,'sneak'),4);assert.equal(count(crit,'damage'),2);
});
test('critical doubles dice once, flat damage once, d12 and the Half-Orc feature replay from cold state',()=>{
  const {s,b,T}=start(draft('barbarian',{},'Half-Orc'),undefined,1521);
  const next=step(s,act(attack)),result=next.battle;
  const rolls=result.rolls.slice(b.rolls.length);
  assert.equal(rolls[0].value,20);assert.deepEqual(rolls.map(r=>r.sides),[20,12,12,12]);
  assert.equal(b.units.guardian.hp-result.units.guardian.hp,
    rolls.slice(1).reduce((sum,d)=>sum+d.value,b.units.hero.profile.damage));
  assert.deepEqual(BoardSample.verify(cold(adjacent),cold(next)),next);
  assert.deepEqual(T.step(b,'hero',act(attack),rolls),result);
  assert.throws(()=>T.step(b,'hero',act(attack),rolls.slice(1)));
  const fixed=start(draft('fighter',{mode:'funds'}),undefined,1521);
  assert.equal(fixed.b.units.hero.profile.primary.id,'unarmed');
  const hit=fixed.T.step(fixed.b,'hero',act(attack));assert.equal(count(hit,'damage'),0);
  assert.equal(fixed.b.units.guardian.hp-hit.units.guardian.hp,1+fixed.b.units.hero.profile.mods.str);
  const normal=start(draft('fighter',{martial:'greatsword'}),undefined,1521);
  assert.equal(count(normal.T.step(normal.b,'hero',act(attack)),'damage'),4);
  const champion=advanced('fighter','champion',{},196);
  const hard=champion.T.step(champion.b,'hero',act(attack));
  assert.equal(hard.rolls.find(r=>r.kind==='attack').value,19);
  assert.equal(count(hard,'damage'),2);
});
test('opportunities use the actual melee reach and cannot be made by a ranged primary',()=>{
  const ranged=draft('rogue',{ready:'shortbow'});
  for(const [d,reach] of [[draft('fighter',{martial:'glaive'}),10],[draft('wizard'),5],[ranged,0]]){
    const state=start(d,ranged,1597);
    const T=createTactics({...state.map,ai:()=>({path:[{q:4,r:0},{q:5,r:0}],target:null})});
    let b=T.step(state.b,'hero',act({action:'end'}));
    if(T.owner(b)==='ally')b=T.step(b,'ally',act({action:'end'}));
    assert.equal(T.owner(b),'guardian');
    b=T.step(b,'guardian',{kind:'auto'});
    if(reach){
      assert.equal(b.pending.kind,'opportunity');assert.equal(b.pending.actorId,'hero');
      assert.equal(state.map.distance(b.units.hero,b.units.guardian),reach);
      T.validate(b,state.s);
      b=T.step(b,'hero',{kind:'react',accept:true});
      assert.equal(count(b,'attack'),1);assert.equal(b.units.hero.reaction,false);
    }else assert.equal(count(b,'attack'),0);
    assert.equal(b.pending,null);assert.equal(b.units.guardian.q,5);
  }
});
test('Second Wind, Action Surge and caster paths preserve ownership and costs',()=>{
  const {b,T}=advanced('fighter','eldritch-knight');
  assert.throws(()=>T.step(b,'hero',act({action:'wind'})));
  assert.throws(()=>T.step(b,'hero',act({action:'surge'})));
  b.units.hero.hp-=12;
  const next=T.step(b,'hero',act({action:'wind'}));
  const recovered=next.rolls.at(-1);assert.equal(recovered.kind,'wind');assert.equal(recovered.sides,10);
  assert.equal(next.units.hero.hp,Math.min(next.units.hero.maxHp,b.units.hero.hp+recovered.value+3));
  assert(!next.units.hero.bonus);assert(next.units.hero.action);
  assert.equal(next.units.ally.wind,1);assert.equal(next.units.hero.wind,0);
  assert.throws(()=>T.step(next,'hero',act({action:'wind'})));
  const first=T.step(next,'hero',act(attack));
  const extra=T.step(first,'hero',act({action:'surge'}));
  assert(extra.units.hero.action);assert(!extra.units.hero.bonus);assert.equal(extra.units.hero.surge,0);
  const second=T.step(extra,'hero',act(attack));assert(!second.units.hero.action);
  assert.throws(()=>T.step(second,'hero',act({action:'surge'})));
  for(const [cls,path] of [['fighter','eldritch-knight'],['rogue','arcane-trickster']]){
    const {T,b}=advanced(cls,path);
    const menu=T.actions(b);
    assert(menu.some(x=>x.id==='strike'&&!x.reason));
    assert(menu.some(x=>x.slots&&b.units.hero.profile.prepared.includes(x.id)));
  }
});
