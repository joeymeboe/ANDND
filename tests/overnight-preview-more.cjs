'use strict';
// Public synthetic cases. Exercise the actual labels and keep checks off the live RNG.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {Characters:C,Square:S,createTactics,TarocchiDeck44:D,ExpandedClasses44:X}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs'),B=require('../campaign/dm-house-battle43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E);
const aid=require('../campaign/session-aid43.cjs');
const {project}=require('../campaign/dm-house-board43.cjs');
const {present}=require('../campaign/session-spell-preview.cjs');
const K=C.creator2,party=cls=>K.party(K.defaults(cls),{...K.defaults('fighter'),name:'Pip'});
function field(cls='cleric',level=1){
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:1493,partyBuild:party(cls)});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'torch',until:9999};
  for(let i=2;i<=level;i++){
    const a=s.sheets.hero,sub=i===3&&cls==='tarocchi'?{'growth-subclass':['blackjack']}:{};
    const {picks}=C.growth.options(a,i,sub);
    if(i===3&&cls==='cleric')picks['growth-spell-prepared'][5]='prayer-of-healing';
    s.sheets.hero=C.growth.apply(a,{level:i,picks});
  }
  return s;
}
function collect(fn){
  const out=[];fn((op,key,label,verb)=>out.push({op,key,label,verb}));return out;
}
function label(s,pending){
  assert(pending);
  const [offer]=present(s,[pending]),confirm={op:'confirm',label:'Confirm · '+pending.label};
  const [yes]=present({...s,pending},[confirm]);
  assert.equal(yes.label,'Confirm · '+offer.label);
  assert(Buffer.byteLength(yes.label)<=192);
  return offer.label;
}
const self=(s,id,target='hero')=>collect(push=>powers.options(s,push)).find(o=>o.key.id===id&&o.key.target===target);
test('Life healing counts only the caster’s public missing HP and supports drain, Aid and incomplete projections',()=>{
  const s=field();s.sheets.hero.hp=1;s.sheets.ally.hp--;
  const cure=self(s,'cure-wounds'),word=self(s,'healing-word'),other=self(s,'healing-word','ally');
  const before=structuredClone(s);
  assert.match(label(s,cure),/75% to fill your HP/);
  assert.match(label(s,word),/50% to fill your HP/);
  assert.doesNotMatch(label(s,other),/%/);
  assert.doesNotMatch(label({...s,members:undefined},word),/%/);
  assert.doesNotMatch(label(s,{...word,key:{...word.key,payment:{}}}),/%/);
  assert.deepEqual(s,before);
  s.members.hero.drain=1;
  assert.match(label(s,word),/75%/);
  s.aid={sources:[{caster:'hero',target:'hero',rank:2,until:s.clock+600}],extra:{}};
  assert.match(label(s,word),/ 0%/);
  aid.write(s,'hero',12);
  assert.equal(s.aid.extra.hero,2);
  assert.match(label(s,word),/100%/);
  s.aid.sources[0].until=s.clock+6;
  assert.doesNotMatch(label(s,word),/%/);
});
test('shared Prayer roll counts all 64 possibilities and suppresses odds at the Aid expiry boundary',()=>{
  const s=field('cleric',3);s.sheets.hero=C.longRest(s.sheets.hero);s.sheets.hero.hp-=12;s.sheets.ally.hp--;
  const prayer=self(s,'prayer-of-healing','both');
  let successes=0;
  for(let a=1;a<=8;a++)for(let b=1;b<=8;b++)if(a+b+7>=12)successes++;
  assert.equal(successes,58);
  assert.match(label(s,prayer),/Heal 9–23 HP \(roll\) · 90.63% to fill your HP/);
  assert.doesNotMatch(label(s,self(s,'prayer-of-healing','ally')),/%/);
  s.aid={sources:[{caster:'hero',target:'hero',rank:2,until:s.clock+600}],extra:{}};
  assert.doesNotMatch(label(s,prayer),/%/);
  s.aid.sources[0].until++;
  assert.match(label(s,prayer),/43.75%/);
});
function reward(a){
  K.seedPack(a,6);
  for(let turn=1;turn<=3;turn++)a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'hit',turn,source:'a'}).state;
  assert.equal(a.cards.blackjack,60);
}
test('room Blackjack consumes one guarantee against AC 99, without promising damage against immunity',()=>{
  const s=field('tarocchi',3),a=s.sheets.hero;reward(a);
  const foe={dex:-25,label:'Opponent',ac:99,attack:4,multi:1,damage:[1,4,1],type:'bludgeoning',immune:[],resist:[]};
  const f=s.fight={id:'test',slot:'test',lead:'hero',place:'road',party:['hero','ally'],hp:[200],origins:[]};
  B.create(s,f,foe);
  const option=id=>collect(push=>B.options(s,foe,push)).find(o=>o.key.action===id);
  const move=id=>B.advance(s,f,foe,option(id).key,[]);
  assert.match(label(s,option('ray-of-frost')),/Hit chance unknown/);
  move('card-blackjack');
  const ray=option('ray-of-frost'),copy=structuredClone(s);
  assert.match(label(s,ray),/100% to hit · 2–16 cold critical base/);
  assert.deepEqual(s,copy);
  move('ray-of-frost');
  assert(!a.cards.blackjack&&!f.effects.hero.twenty);
  assert(200-f.hp[0]>=2&&200-f.hp[0]<=16);
  B.advance(copy,copy.fight,{...foe,immune:['cold']},ray.key,[]);
  assert.equal(copy.fight.hp[0],200);
  for(const [slot,amount] of [[undefined,'6–15'],[1,'6–15'],[2,'8–20'],[3,'10–25']]){
    const key={action:'missile',...(slot?{slot}:{})};
    assert.equal(label(s,{op:'battle',key,label:'Cast'}),'Cast · '+amount+' force base · No attack roll');
  }
});
const doc={...require('../campaign/square.json'),startLevel:1};
doc.encounter={...doc.encounter,at:[2,4]};
function board(cls){
  const m=require('./class-board54.cjs').actors(doc,1832,cls,party(cls));
  if(cls==='tarocchi'){
    m.actors.hero={...field(cls,3).sheets.hero,dead:false,potions:0};reward(m.actors.hero);
  }else m.actors.hero.hp=1;
  const map=S.map(doc),t=createTactics(map.adapter(m)),fight={board:t.create(m,m.floor),party:m.members};
  const s={actor:'hero',fight};
  const choice=id=>collect(push=>project(fight,m.actors,map.get(m.floor),t,push)).find(o=>o.key.aim?.action===id);
  const cast=id=>fight.board=t.step(fight.board,t.owner(fight.board),choice(id).key);
  return {s,choice,cast};
}
test('board healing uses only the acting unit, recognizes Chill Touch, and applies the actual cast',()=>{
  const {s,choice,cast}=board('cleric'),offer=choice('cure-wounds'),hero=s.fight.board.units.hero;
  const guard={actor:'hero',fight:{board:{units:new Proxy({hero},{get(m,k){assert.equal(k,'hero');return m.hero}})}}};
  assert.match(label(guard,offer),/75%/);
  assert.match(label(guard,choice('bless')),/\+1d4 to attacks and saves/);
  assert.doesNotMatch(label({...guard,aid:{}},offer),/%/);
  hero.chilled={};assert.match(label(guard,offer),/blocks healing/);delete hero.chilled;
  cast('cure-wounds');
  assert(s.fight.board.units.hero.hp>=8);
});
test('board Blackjack consumes a reserved natural 20 on an actual Ray of Frost',()=>{
  const {s,choice,cast}=board('tarocchi');
  cast('card-blackjack');
  cast('card-ready-'+s.fight.board.units.hero.cards.hand[0]);
  const ray=choice('ray-of-frost');
  assert.match(label(s,ray),/100% to hit · 2–16 cold critical base/);
  cast('ray-of-frost');
  const {hero,guardian}=s.fight.board.units;
  assert(!hero.cards.blackjack&&!hero.blackjackReady);
  assert(guardian.slow&&guardian.maxHp-guardian.hp>=2);
});
test('board save ranges, secondary effects and reaction choices',()=>{
  const {s}=board('cleric');
  const act=(action,slot)=>label(s,{op:'board',label:'Cast',key:{kind:'act',aim:{action,slot}}});
  assert.match(act('fireball',3),/for half \(4–24\)/);
  assert.match(act('shatter',2),/for half \(1–12\)/);
  assert.match(act('ray-of-sickness',1),/CON save DC 13 vs poison/);
  assert.match(act('melfs-acid-arrow',2),/Half on miss .*2–8 acid/);
  assert.match(act('sustain-witch-bolt'),/1–12 lightning base · No attack roll/);
  for(const kind of ['shield','missile-shield']){
    s.fight.board.pending={kind,text:'Cast Shield?',get hit(){assert.fail('private roll')}};
    const [accept,decline]=collect(push=>project(s.fight,null,null,null,push));
    assert.match(label(s,accept),/\+5 AC/);
    assert.equal(label(s,decline),decline.label);
  }
  for(const [innate,slot,range] of [[true,2,'3–30 base · 1–15'],[false,1,'2–20 base · 1–10']]){
    s.fight.board.pending={kind:'hellish-rebuke',slot,innate};
    const [accept,decline]=collect(push=>project(s.fight,null,null,null,push));
    assert(label(s,accept).includes(range));
    assert.equal(label(s,decline),decline.label);
  }
});
