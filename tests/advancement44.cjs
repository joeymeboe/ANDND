// Disposable actors. No awards are issued and no campaign files are read.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Characters:C,Area,Square:S,createTactics,DMRules:R,Advancement44:A,TarocchiDeck44:Deck,
  ExpandedClasses44:Expanded}=require('../campaign/game-runtime.cjs');
const K=C.creator2,G=C.growth;
const eq=assert.deepStrictEqual,copy=structuredClone;
const next=(a,choices={})=>({level:a.level+1,picks:G.options(a,a.level+1,choices).picks});
const grow=(a,choices)=>G.apply(a,next(a,choices));
const asi=(first,second=first)=>({'growth-asi-one':[first],'growth-asi-two':[second]});
const subclass=id=>({'growth-subclass':[id]});
const fresh=(cls,id='hero')=>K.actor(K.defaults(cls),id);
const third=(a,path)=>grow(grow(a),path?subclass(path):{});
const manual=(draft,base)=>K.actor(K.adjust({...draft,
  ability:{method:'manual',base:{...draft.ability.base,...base},rolls:[]}}));
function stats(a){
  const p=C.profile(a),pb=a.level===5?3:2;
  eq(p.proficiency,pb);
  for(const [key,score] of Object.entries(a.scores)){
    eq(p.mods[key],Math.floor((score-10)/2));
    eq(p.saves[key],p.mods[key]+(p.saveProficiencies.includes(key)?pb:0));
  }
  eq([p.strSave,p.dexSave,p.conSave,p.initiative],[p.saves.str,p.saves.dex,p.saves.con,p.mods.dex]);
  for(const [key,ability] of Object.entries(C.skillAbilities))
    eq(p.skills[key],p.mods[ability]+(p.expertise.includes(key)?2*pb:p.trained.includes(key)?pb:0));
  for(const w of p.attacks)eq(w.bonus,p.mods[w.ability]+(w.proficient?pb:0));
  eq(p.attack,p.primary.bonus);eq(p.damage,p.primary.damage);
  eq(p.capacity,a.scores.str*15);
  if(p.casting){
    eq(p.spellAttack,p.mods[p.casting]+pb);eq(p.dc,8+p.spellAttack);
  }
  eq(R.fromCharacter(C,a).scores,a.scores);
  const restored=Area.parse(Area.canonical(a));
  eq(restored,a);eq(C.profile(restored),p);
  return p;
}
test('level 20 is representable while unimplemented grants stay closed',()=>{
  eq(A.ceiling,20);
  for(let level=1;level<=20;level++)eq(R.proficiency(level),[2,3,4,5,6][Math.floor((level-1)/4)]);
  eq(Expanded.row(20),{hand:7,cantrips:6,known:15,slot:9});
  assert.throws(()=>Expanded.row(21));
  for(const cls of ['tarocchi','pugilist','rogue']){
    const a=fresh(cls),before=copy(a);
    assert.throws(()=>G.options(a,3));assert.throws(()=>G.options(a,21));
    assert.throws(()=>G.apply(a,{level:3,picks:{}}));
    assert.throws(()=>G.apply({...a,hp:0},next(a)));
    eq(a,before);
  }
  for(const [cls,path] of [['rogue','assassin'],['fighter','champion']]){
    const a=third(fresh(cls),path),before=copy(a);
    assert.throws(()=>G.options(a,5));
    const b=grow(a,asi('con'));
    eq(b.level,4);eq(b.subclass,path);eq(a,before);
    assert.throws(()=>G.apply(a,{level:4,picks:{'growth-subclass':['unknown']}}));
  }
});
test('both seats can replay 1–5 without refilling expended resources or altering creation choices',()=>{
  for(const cls of ['tarocchi','pugilist','rogue'])for(const id of ['hero','ally']){
    const original=fresh(cls,id);
    let a=copy(original);
    for(let level=2;level<=5;level++){
      const prev=C.profile(a);
      a.hp=prev.maxHp-2;a.hitDice=0;
      for(const k of Object.keys(a.resources))a.resources[k]=0;
      const picks=level===3&&cls==='rogue'?subclass('mastermind'):level===4?asi('con'):{};
      const before=copy(a),step=next(a,picks),b=G.apply(a,step),p=stats(b);
      eq(a,before);eq(b.level,level);eq(b.id,id);
      eq(b.picks,original.picks);eq(b.ability,original.ability);eq(b.inventory,original.inventory);
      eq(b.hitDice,1);eq(b.hp,p.maxHp-2);
      eq(p.maxHp,prev.maxHp+5+prev.mods.con+(level===4?4:0));
      eq(b.scores.con,original.scores.con+(level>=4?2:0));
      for(const [k,n] of Object.entries(b.resources))
        eq(n,p.resourceLimits[k].max-(prev.resourceLimits[k]?.max??0));
      if(cls==='rogue'){
        eq(p.sneakDice,Math.ceil(level/2));
        eq(p.features.includes('uncanny-dodge'),level===5);
        if(level>=3)eq(p.subclass,'mastermind');
      }
      if(cls==='pugilist'){
        eq(p.features.includes('extra-attack'),level===5);
        eq(p.ac,12+p.mods.con);
        eq(p.attacks.find(w=>w.id==='unarmed').die,level===5?8:6);
        eq(p.resourceLimits.moxie.max,level>=4?3:2);
      }
      if(cls==='tarocchi'){
        eq(b.cantrips.length,level>=4?5:4);
        eq(b.learned.length,level+1);
        eq(b.cards,a.cards);
      }
      assert.throws(()=>G.apply(b,step));
      assert.throws(()=>G.apply(a,{...step,picks:{...step.picks,score:['20']}}));
      a=b;
    }
    assert.throws(()=>G.options(a,6));
    assert.throws(()=>G.apply(a,{level:6,picks:{}}));
    const restored=C.longRest(a);
    eq(restored.hp,C.profile(a).maxHp);eq(C.profile(restored).proficiency,3);
    for(const tamper of [
      b=>b.advances.reverse(),b=>b.advances.splice(1,1),
      b=>b.advances[2].picks['growth-asi-one']=['int'],
      b=>b.advances.push(...Array(16).fill(b.advances[3])),
      b=>b.scores.con++,b=>b.preparedAt=6,b=>b.level=20
    ]){
      const bad=copy(a);tamper(bad);assert.throws(()=>C.validate(bad));
    }
  }
});
test('level four offers two points, derives dependent menus and refuses scores above 20',()=>{
  const d=K.defaults('rogue');
  const a=third(manual(d,{dex:18,con:14}),'mastermind');
  eq([a.scores.dex,a.scores.con],[19,15]);
  const fields=G.options(a,4,asi('dex')).fields;
  assert(fields.find(f=>f.id==='growth-asi-one').options.dex);
  assert(!fields.find(f=>f.id==='growth-asi-two').options.dex);
  const b=grow(a,asi('dex','con')),p=stats(b),prev=C.profile(a);
  eq([b.scores.dex,b.scores.con],[20,16]);
  eq(p.maxHp,prev.maxHp+5+prev.mods.con+4);
  eq(p.ac,prev.ac+1);eq(p.attack,prev.attack+1);eq(p.damage,prev.damage+1);
  const good=next(a,asi('dex','con'));
  for(const bad of [asi('dex'),asi('bogus'),{'growth-asi-one':['str','con']},{}])
    assert.throws(()=>G.apply(a,{...good,picks:bad}));
  const capped=third(manual({...d,origin:'Elf'},{dex:18}),'mastermind');
  eq(capped.scores.dex,20);
  const menu=G.options(capped,4,asi('dex'));
  for(const f of menu.fields.filter(f=>f.id.startsWith('growth-asi-')))assert(!f.options.dex);
  const caster=third(fresh('tarocchi')),prior=C.profile(caster);
  const improved=grow(caster,asi(prior.casting)),q=stats(improved);
  eq(q.dc,prior.dc+1);eq(stats(grow(improved)).dc,q.dc+1);
});
test('class paths keep their earned identity, scores and equipment through both later levels',()=>{
  for(const [cls,n] of [['tarocchi',5],['pugilist',7]]){
    const a=grow(fresh(cls));
    const choices=G.options(a,3).fields.find(f=>f.id==='growth-subclass');
    eq(Object.keys(choices.options).length,n);
    for(const path of Object.keys(choices.options)){
      const three=grow(a,subclass(path)),four=grow(three,asi('str')),five=grow(four);
      const p=stats(five);
      eq(p.subclass,path);eq(five.scores.str,a.scores.str+2);
      eq(five.inventory,a.inventory);
      eq(p.capacity,C.profile(a).capacity+30);
    }
  }
});
test('a nonempty hand, spent force and the optional Intelligence path survive leveling',()=>{
  const d=K.defaults('tarocchi');
  d.picks['class-casting']=['int'];
  const a=K.actor(K.adjust(d),'ally'),p=Expanded.profile(C.profile(a));
  a.cards=Deck.step(a.cards,p,{kind:'force',card:32}).state;
  a.cards=Deck.step(a.cards,p,{kind:'draw'}).state;
  a.cards=Deck.step(a.cards,p,{kind:'discard',card:32}).state;
  eq([a.cards.forced,a.cards.hand.length,a.cards.discard],[1,4,[32]]);
  const b=grow(grow(third(a,'poker'),asi('int'))),q=stats(b);
  eq(q.casting,'int');eq(q.saveProficiencies,['wis','int']);
  eq(q.dc,C.profile(a).dc+2);
  eq(b.cards,a.cards);assert.notEqual(b.cards.hand,a.cards.hand);
  const bad=copy(b);
  bad.cards.deck.push(bad.cards.hand[0]);assert.throws(()=>C.validate(bad));
  const swapped=copy(b);swapped.cards.owner='hero';assert.throws(()=>C.validate(swapped));
});
test('Pugilist advancement carries hound injuries, spent moxie, timers and subclass limits',()=>{
  const a=third(fresh('pugilist','ally'),'dog-and-hound');
  const rebuilt=G.rebuild(K.review(K.defaults('pugilist'),'ally'),a.advances,a.preparedAt);
  eq(C.validate(rebuilt.actor),a);
  eq(a.pugilist.hound.hp,11);a.pugilist.hound.hp-=3;
  a.resources.moxie=0;
  const b=grow(a,asi('str'));
  eq([b.pugilist.hound.hp,b.resources.moxie],[13,1]);
  b.pugilist.deep=24;b.pugilist.exhaustion=1;
  const c=grow(b);
  eq([c.pugilist.hound.hp,c.resources.moxie,c.pugilist.deep,c.pugilist.exhaustion],[19,1,24,1]);
  eq(a.pugilist.hound.hp,8);eq(b.pugilist.hound.hp,13);
  const down=copy(b);down.pugilist.hound.hp=0;
  eq(grow(down).pugilist.hound.hp,0);
  const show=third(fresh('pugilist'),'arena-royale'),prior=show.resources.persona;
  show.resources.persona--;
  const stronger=grow(show,asi('cha'));
  eq([stronger.resources.persona,C.profile(stronger).resourceLimits.persona.max],[prior,prior+1]);
  const dread=third(fresh('pugilist'),'hand-of-dread'),caster=grow(grow(dread,asi('con')));
  eq(caster.cantrips,dread.cantrips);eq(stats(caster).dc,C.profile(dread).dc+2);
});
test('exhaustion caps a rebuilt sheet exactly once, preserves wounds on leveling and restores the odd HP on rest',()=>{
  for(const [cls,path] of [['pugilist','arena-royale'],['tarocchi','mau']]){
    const a=grow(third(fresh(cls),path),asi('str')),fatigue=u=>u.pugilist?.exhaustion??u.cardFatigue;
    eq(C.profile(a).maxHp,31);
    K.setFatigue(a,4);
    eq([a.hp,C.profile(a).maxHp,K.tacticalProfile(a).maxHp],[15,15,15]);
    assert.throws(()=>C.validate({...a,hp:16}));
    K.setFatigue(a,5);
    eq(a.hp,15);a.hp-=3;
    const b=grow(a);
    eq([fatigue(b),C.profile(b).maxHp,b.hp],[5,19,16]);
    const first=C.longRest(a);
    eq([fatigue(first),C.profile(first).maxHp,first.hp],[4,15,15]);
    const second=C.longRest(first);
    eq([fatigue(second),C.profile(second).maxHp,second.hp],[3,31,31]);
    K.setFatigue(a,0);
    eq([C.profile(a).maxHp,a.hp],[31,12]); // Clearing a penalty alone does not heal.
  }
  assert.throws(()=>K.setFatigue(fresh('fighter'),4));
  assert.throws(()=>K.setFatigue(third(fresh('tarocchi'),'poker'),4));
});
test('Dig Deep expires before spending short-rest dice, then a long rest recovers the original maximum',()=>{
  const a=grow(third(fresh('pugilist'),'dog-and-hound'),asi('str'));
  K.setFatigue(a,3);a.pugilist.deep=6;a.hp=20;
  const next=C.shortRest(a,{dice:1},()=>assert.fail('No missing HP under the new cap.'));
  eq([next.hp,next.hitDice,next.pugilist.deep,next.pugilist.exhaustion],[15,4,0,4]);
  eq(C.longRest(next).hp,31);
  eq(C.longRest(a).hp,31);
  const wounded=C.shortRest({...a,hp:10},{dice:2},()=>8);
  eq([wounded.hp,wounded.hitDice],[15,3]);
});
test('Dig Deep at round end and off-suit Mau actions and reactions immediately cap the board and synchronized sheet',()=>{
  const L=require('../campaign/dm-house-lifecycle43.cjs');
  const act=(action,extra)=>({kind:'act',aim:{action,...extra}});
  for(const mode of ['timer','cast','reaction']){
    const cls=mode==='timer'?'pugilist':'tarocchi',d=K.defaults(cls);
    if(mode==='reaction')d.picks['class-known'][1]='shield';
    const a=grow(third(K.actor(K.adjust(d)),mode==='timer'?'arena-royale':'mau'),asi('str'));
    K.setFatigue(a,3);
    if(mode==='timer')a.pugilist.deep=6;
    else{
      const p=Expanded.profile(C.profile(a));
      const use=cmd=>a.cards=Deck.step(a.cards,p,cmd).state;
      use({kind:'draw',count:1});
      use({kind:'force',card:32});
      use({kind:'cast',card:45,slot:0});
    }
    const doc=copy(require('../campaign/square.json'));doc.startLevel=1;
    if(mode==='reaction')doc.encounter.template='rune-armor';
    const s=require('./class-board54.cjs').actors(doc,1834,cls,K.party(K.defaults(cls),K.defaults('fighter')));
    s.actors.hero=a;
    const t=createTactics(S.map(doc).adapter(s));
    let b=t.create(s,s.floor);
    const moves=mode==='cast'?[act('card-ready-32'),act('ray-of-frost',{slot:0,target:'guardian'})]:
      [act('end'),act('end'),{kind:'auto'}];
    if(mode==='reaction')moves.push({kind:'react',accept:true});
    for(const intent of moves){
      if(intent.kind==='react')eq(b.pending.kind,'missile-shield');
      const prior=Area.parse(Area.canonical(b));
      b=t.step(b,t.owner(b),intent);
      eq(t.step(prior,t.owner(prior),intent,b.rolls.slice(prior.rolls.length)),b);
      for(const k of s.members)L.sync(s.actors[k],b.units[k]);
      t.validate(b,s);
    }
    const u=b.units.hero;
    eq([u.fatigue,u.hp,u.maxHp,u.profile.maxHp,a.hp,C.profile(a).maxHp],[4,15,15,15,15,15]);
    eq(C.longRest(a).hp,31);
    const fake=copy(b);fake.units.hero.fatigue=3;
    assert.throws(()=>t.validate(fake,s));
  }
});
