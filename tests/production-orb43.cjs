// Public Beacon Watch. 2014 Chromatic Orb has one attack, one target and a
// reusable diamond owned by the caster. No 2024 bounce on matching dice.
// https://media.wizards.com/2014/downloads/dnd/HoardDragonQueen_Supplement1_PF.pdf#page=24
'use strict';
const BoardSample=require('./class-board54.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Square:S,createTactics,DMTactics:DM}=require('../campaign/game-runtime.cjs');
const K=C.creator2,id='chromatic-orb',stone='diamond-50';
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
function draft(cls='sorcerer',mode='purchase'){
  const d=K.defaults(cls),p=d.picks;
  if(cls==='wizard'){
    p['class-book'][0]=id;p['class-prepared'][0]=id;
  }else p['class-known'][0]=id;
  if(mode!=='kit'){
    p['gear-mode']=['funds'];
    for(let i=1;i<=(cls==='wizard'?4:3);i++)p['gear-die-'+i]=[mode==='poor'?'1':'4'];
    p['gear-buy-1']=[stone];
    if(cls==='wizard')p['gear-buy-2']=['book'];
  }
  return K.adjust(d);
}
const caster=draft(),party=(d=caster,ally=d,map=doc,seed=1832)=>
  BoardSample.actors(map,seed,d.cls,K.party(d,{...ally,name:'Nova'}));
const start=(d,ally,map=doc,seed)=>BoardSample.engage(map,party(d,ally,map,seed));
const command=(s,intent,map=doc,actorId=s.battle.active)=>BoardSample.roll(map,s,{kind:'tactic',actorId,intent,revision:s.revision});
const orb=(element,slot=1)=>({action:id,target:'guardian',slot,element});
const cast=(s,element,map)=>command(s,{kind:'act',aim:orb(element)},map);
const rules=(s,map=doc)=>createTactics(S.map(map).adapter(s));
const cold=(s,map=doc)=>{
  assert.deepEqual(BoardSample.verify(structuredClone(map),structuredClone(s)),s);return s;
};
const shots=b=>b.rolls.filter(r=>r.kind===id);
const ctx=s=>({actor:BoardSample.owner(s),revision:s.revision,play:'orb-check'});

test('A 50 gp diamond is a real starting purchase. A focus or someone else’s stone cannot substitute',()=>{
  const {actor,profile}=K.review(caster);
  assert.equal(profile.copper,7000);
  assert.equal(actor.inventory.filter(i=>i.type===stone&&i.quantity===1).length,1);
  for(const mode of ['poor','kit']){
    const s=start(draft('sorcerer',mode),caster);
    assert.equal(s.battle.units.hero.profile.orbDiamond,undefined);
    assert.equal(s.battle.units.ally.profile.orbDiamond,true);
    assert.equal(s.battle.units.hero.hasFocus,mode==='kit');
    assert.match(rules(s).preview(s.battle,orb('fire')).reason,/diamond/i);
    assert.throws(()=>cast(s,'fire'));
    assert.equal(s.actors.hero.slots[0],2);
    const other=cold(cast(command(s,{kind:'act',aim:{action:'end'}}),'fire'));
    assert.equal(other.actors.ally.slots[0],1);
    assert.deepEqual(other.actors.ally.inventory,s.actors.ally.inventory);
    const forged=structuredClone(s);forged.battle.units.hero.profile.orbDiamond=true;
    assert.throws(()=>BoardSample.verify(structuredClone(doc),forged));
  }
});

test('Six explicit elements agree through board and DM, with no bounce on double d8s',()=>{
  const s=start(caster,caster,doc,1835),context=ctx(s);
  assert.equal(s.battle.units.hero.hasFocus,false);
  for(const element of ['acid','cold','fire','lightning','poison','thunder']){
    assert(rules(s).preview(s.battle,orb(element)).text.includes(element+' damage'));
    const after=cold(BoardSample.confirm(doc,s,orb(element)));
    assert.deepEqual(after.foe,cast(s,element).foe);
    assert.deepEqual(shots(after.battle).map(r=>r.value),[12,3,6,3]);
    assert.equal(after.foe.hp,25);
    assert.equal(after.actors.hero.slots[0],1);
    assert.equal(after.actors.ally.slots[0],2);
    assert.equal(after.battle.units.hero.action,false);
    assert.deepEqual(after.actors.hero.inventory,s.actors.hero.inventory);
    assert(after.battle.log.some(line=>line.includes('Chromatic Orb · '+element)));
  }
  const planned=command(s,{kind:'aim',aim:orb('fire')});
  const altered=structuredClone(planned);altered.battle.aim.element='cold';
  assert.throws(()=>BoardSample.verify(doc,altered));
  const changed=cast(s,'cold');
  assert.throws(()=>BoardSample.confirm(doc,changed,orb('fire')));
  for(const invalid of [null,undefined,'light','radiant','Fire','__proto__',['cold']])assert.throws(()=>cast(s,invalid));
  assert.throws(()=>command(s,{kind:'act',aim:{action:'fire-bolt',target:'guardian',element:'fire'}}));
});

test('A miss still costs a slot, a critical doubles damage dice and level two adds one d8',()=>{
  const wizard=draft('wizard');
  for(const [seed,dice,hp] of [[1846,0,37],[1845,6,15]]){
    const s=start(wizard,wizard,doc,seed),after=cold(cast(s,'acid'));
    assert.equal(shots(after.battle).filter(r=>r.sides===8).length,dice);
    assert.equal(after.foe.hp,hp);
    assert.equal(after.actors.hero.slots[0],1);
    assert.deepEqual(after.actors.hero.inventory,s.actors.hero.inventory);
  }
  const s=party();
  for(const level of [2,3]){
    const {picks}=C.growth.options(s.actors.hero,level);
    s.actors.hero=C.growth.apply(s.actors.hero,{level,picks});
  }
  s.actors.hero=C.longRest(s.actors.hero);
  const T=rules(s),b=T.create(s,s.floor,{guardian:s.foe.hp});
  const use={kind:'act',aim:orb('lightning',2)},result=T.step(b,'hero',use);
  assert.deepEqual(shots(result).map(r=>r.sides),[20,8,8,8,8]);
  assert.deepEqual(result.units.hero.slots,[4,1,0]);
  assert.deepEqual(T.step(b,'hero',use,result.rolls.slice(b.rolls.length)),result);
});

test('Poison immunity and magical silence refuse blocked elements before charging',()=>{
  const armor={...doc,encounter:{...doc.encounter,template:'animated-armor',at:[2,4]}};
  const quiet=structuredClone(doc);quiet.floors[0].silence=[doc.encounter.at];
  for(const [map,element,reason] of [[armor,'poison',/immune/],[quiet,'thunder',/Silence/]]){
    const s=start(caster,caster,map);
    assert.match(rules(s,map).preview(s.battle,orb(element)).reason,reason);
    assert.throws(()=>cast(s,element,map));
    assert.equal(s.actors.hero.slots[0],2);
    assert.equal(cold(cast(s,'acid',map),map).actors.hero.slots[0],1);
  }
});

test('On an isolated cold-resistant target the selected element controls resistance',()=>{
  const s=party(),adapter=S.map(doc).adapter(s),layout=adapter.get(s.floor);
  const enemies=structuredClone(layout.enemies);
  enemies.guardian.resistances=['cold'];
  const T=createTactics({...adapter,get:()=>({...layout,enemies})});
  const b=T.create(s,s.floor,{guardian:s.foe.hp});
  T.validate(b,s);
  const hit=element=>T.step(b,'hero',{kind:'act',aim:orb(element)});
  const regular=hit('fire'),resisted=hit('cold');
  assert.deepEqual(shots(regular),shots(resisted));
  assert.equal(regular.units.guardian.hp,29);
  assert.equal(resisted.units.guardian.hp,33);
});
