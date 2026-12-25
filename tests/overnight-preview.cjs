'use strict';
// Public synthetic rooms and a disposable board. No House sources or saves.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Characters:C,Square:S,createTactics,CreatorCasting43,SpellPractice}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const personal=require('../campaign/session-powers43.cjs').create(E);
const battle=require('../campaign/dm-house-battle43.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const {present}=require('../campaign/session-spell-preview.cjs');
const K=C.creator2;
const party=cls=>K.party(K.defaults(cls),{...K.defaults('fighter'),name:'Pip'});
function scene(cls,ally='fighter'){
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:248,partyBuild:K.party(K.defaults(cls),{...K.defaults(ally),name:'Pip'})});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'test',until:99999};s.sheets.ally.hp--;
  return s;
}
function collect(fn){
  const offers=[];
  fn((op,key,label,verb)=>offers.push({op,key,label,verb,id:String(offers.length)}));
  return offers;
}
function check(s,offers){
  const old=structuredClone(offers),shown=present(s,offers);
  assert.equal(shown.length,offers.length);
  for(const [i,a] of shown.entries()){
    const pending=offers[i],label='Confirm · '+pending.label;
    const cancel={label:'Cancel',op:'cancel'};
    const pair=present({...s,pending},[{label,op:'confirm'},cancel]);
    assert.equal(pair[0].label,'Confirm · '+a.label);
    assert.equal(pair[1],cancel);
    assert.deepEqual(a,{...pending,label:a.label});
    assert(a.label.startsWith(pending.label));
    if(a.label!==pending.label)assert(Buffer.byteLength(pair[0].label)<=192);
  }
  assert.deepEqual(offers,old);
  return shown;
}
test('personal Life domain and one missing HP, actor changes, one real personal debit',()=>{
  const s=scene('cleric'),raw=collect(push=>personal.options(s,push)),before=structuredClone(s);
  const shown=check(s,raw);
  const find=id=>shown.find(o=>o.key.id===id&&o.key.target==='ally');
  assert.match(find('cure-wounds').label,/Action · slot 1 · Heal 7–14 HP \(roll\)$/);
  assert.match(find('healing-word').label,/Bonus action · slot 1 · Heal 7–10 HP \(roll\)$/);
  assert.match(find('guidance').label,/\+1d4 · Action$/);
  assert.deepEqual(s,before);
  const {id,...choice}=raw[Number(find('cure-wounds').id)];
  personal.perform(s,choice,[]);
  assert.equal(s.sheets.ally.hp,before.sheets.ally.hp+1);
  assert.equal(s.sheets.hero.slots[0],before.sheets.hero.slots[0]-1);
  const reverse=scene('fighter','cleric');
  reverse.actor='ally';reverse.sheets.hero.hp--;
  const other=check(reverse,collect(push=>personal.options(reverse,push)));
  assert.match(other.find(o=>o.key.id==='cure-wounds'&&o.key.target==='hero').label,/Heal 7–14 HP \(roll\)/);
});
test('room actions use real local offers with no defense reads, rolls or state changes',t=>{
  t.mock.method(Math,'random',()=>assert.fail('draw'));
  for(const [cls,expected] of [
    ['wizard',{'fire-bolt':'1–10 fire on hit','ray-of-frost':'1–8 cold on hit',missile:'6–15 force base'}],
    ['cleric',{'sacred-flame':'1–8 radiant base · DEX save DC 13 negates'}],
    ['warlock',{'eldritch-blast':'1–10 force on hit'}]
  ]){
    const s=scene(cls);s.fight={party:['hero'],order:['hero','enemies'],index:0,effects:{hero:{},ally:{}},hp:[10]};
    const raw=collect(push=>battle.options(s,{label:'Test foe'},push));
    const before=structuredClone(s);
    const shown=check(s,raw);
    assert.deepEqual(s,before);
    for(const [id,text] of Object.entries(expected)){
      const a=shown.find(o=>o.key.action===id);
      assert(a.label.includes(text),a.label);
      assert(!a.label.includes('%'));
    }
    // The reaction type is authorized to price a response. No target or roll is needed.
    const reactionOnly=new Proxy({}, {get(_,name){assert.equal(name,'reaction');return undefined}});
    const guarded={...s,fight:reactionOnly,get dice(){assert.fail('rng read')}};
    assert.deepEqual(present(guarded,raw),shown);
  }
});
test('real board choices and exact cancellation text, no target reads or changed grouping',()=>{
  const doc={...require('../campaign/square.json'),startLevel:1};
  doc.encounter={...doc.encounter,at:[2,4]};
  for(const [cls,expected] of [
    ['wizard',{'fire-bolt':'1–10 fire','magic-missile':'6–15 force'}],
    ['cleric',{'sacred-flame':'DEX save DC 13','guiding-bolt':'4–24 radiant'}],
    ['bard',{'faerie-fire':'DEX save DC 13','dissonant-whispers':'3–18 psychic base · WIS save DC 13 for half'}]
  ]){
    const m=require('./class-board54.cjs').actors(doc,1832,cls,party(cls)),map=S.map(doc),t=createTactics(map.adapter(m));
    const board=t.create(m,m.floor),fight={board,party:m.members};
    assert.equal(board.active,'hero');
    // An already spent reaction avoids the adjacent wolf's interrupted retreat.
    if(cls==='bard')board.units.guardian.reaction=false;
    const raw=collect(push=>project(fight,m.actors,map.get(m.floor),t,push));
    const guarded={actor:'hero',fight:{board:{units:new Proxy(board.units,{
      get(units,key){assert.equal(key,'hero');return units.hero}
    })}}};
    const before=structuredClone(board);
    const shown=check(guarded,raw);
    for(const [id,text] of Object.entries(expected)){
      const a=shown.find(o=>o.key.aim?.action===id);
      assert(a?.label.includes(text),id);
    }
    assert.deepEqual(board,before);
  }
});
test('slot scaling, cap on label bytes, unsupported funding stays unchanged',()=>{
  const s=scene('cleric');
  const ability=(id,amount)=>({op:'ability',key:{id,amount},label:'Ability'});
  const long={...ability('healing-word',1),label:'界'.repeat(61)};
  const stored=ability('cure-wounds',1);stored.key.payment={kitty:true};
  const [a,b,c,d,e,f]=check(s,[ability('goodberry',2),ability('false-life',0),
    ability('armor-of-agathys',2),ability('healing-word',2),long,stored]);
  assert.equal(a.label,'Ability · 5 HP each · 24 h · Action');
  assert.equal(b.label,'Ability · 5–8 temp HP · Action');
  assert.equal(c.label,'Ability · 10 temp HP · While active, melee attackers take 10 cold on hit (base) · Action');
  assert.equal(d.label,'Ability · Heal 9–15 HP (roll)');
  assert.equal(e,long);assert.equal(f,stored);
  const profile=C.profile(s.sheets.hero);
  s.fight={board:{units:{hero:{profile:{...profile,level:5}}}}};
  const act=(action,slot,element)=>({op:'board',key:{kind:'act',aim:{action,slot,element}},label:'Board'});
  const result=check(s,[act('fire-bolt',0),act('scorching-ray',3),act('chromatic-orb',2,'cold'),
    act('shatter',3),act('cure-wounds',2),act('magic-missile',2),act('fireball',3)]);
  ['2–20 fire','4 rays · 2–12 fire each','4–32 cold','4–32 thunder','Heal 9–23 HP (roll)',
    '8–20 force','8–48 fire'].forEach((text,i)=>assert(result[i].label.includes(text),result[i].label));
});
test('all 34 non-reaction damage-table rows show their method and no defense estimate',()=>{
  const profile=C.profile(K.actor(K.defaults('wizard'),'hero'));
  const s={actor:'hero',fight:{board:{units:{hero:{profile}}}}};
  const spells=SpellPractice.catalog(profile).filter(spell=>spell.action!=='Reaction'&&
    CreatorCasting43.damageRow(spell.id));
  assert.equal(spells.length,34);
  const raw=spells.map(({id:action,name:label,level:slot})=>({
    op:'board',key:{kind:'act',aim:{action,slot,element:'acid'}},label
  }));
  for(const a of check(s,raw)){
    const [,sides,,method]=CreatorCasting43.damageRow(a.key.aim.action);
    assert(a.label.includes(['ranged','melee'].includes(method)?'Hit chance unknown':
      a.key.aim.action==='mind-sliver'?'INT DC 13 negates':method.toUpperCase()+' save DC 13'));
    if(sides)assert.match(a.label,['infestation','mind-sliver'].includes(a.key.aim.action)?/1d6/:/\d+–\d+/);
    assert.doesNotMatch(a.label,/NaN|undefined|%/);
  }
});
