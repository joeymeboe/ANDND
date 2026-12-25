'use strict';
// Only synthetic characters, an empty room and an in-memory spell journal.
const assert=require('node:assert/strict');
const {example}=require('../../dm-spell-pilot.cjs');
const {library,scene,pilot}=require('../../spell-engine/pilot.cjs');
const {derive}=require('../../../campaign/spell-access.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const handler=require('../../../campaign/spell-levels/1/goodberry.cjs');
const timing=require('../../../game/spell-timing.js');
const engine=create(library,scene,[handler]);
const noRoll=()=>assert.fail('Goodberry must not draw dice');
function fixture(actor,allowed=true){
  const {state,other}=pilot(actor);
  const {profile,requests:[guidance,,choice]}=example(actor,allowed);
  profile.components={canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{id:'sprig',type:'mistletoe',quantity:1,owner:actor}]};
  state.casters[actor]=profile;
  state.context='field';
  return {state,other,guidance,choice};
}
function checkSeat(actor){
  const {state,choice,other,guidance}=fixture(actor);
  const before=structuredClone(state);
  const quote=engine.quote(state,choice);
  assert.equal(quote.kind,'action');
  assert.equal(quote.material,null);
  assert.equal(quote.replace,null);
  assert.equal(quote.healing,null);
  assert.equal(quote.pool,'slot-1');
  assert.deepEqual(state,before);
  assert.throws(()=>engine.quote(fixture(actor,false).state,choice),/grant/);
  for(const targets of [[],[other],[actor,actor]])
    assert.throws(()=>engine.quote(state,{...choice,targets}));
  assert.throws(()=>engine.quote(state,{...choice,condition:'ill'}));
  for(const delta of [{canSpeak:false},{items:[]},{freeHands:0}]){
    const bad=structuredClone(state);
    Object.assign(bad.casters[actor].components,delta);
    const copy=structuredClone(bad);
    assert.throws(()=>engine.commit(bad,choice,quote,null,noRoll));
    assert.deepEqual(bad,copy);
  }
  const after=engine.commit(state,choice,quote,null,noRoll);
  assert.deepEqual(after.berries,[{owner:actor,count:10,heal:1,until:86400}]);
  assert.equal(after.turn.actions,0);
  assert.equal(after.casters[actor].pools['slot-1'].remaining,1);
  assert.deepEqual(after.casters[actor].components,state.casters[actor].components);
  assert.deepEqual(after.casters[other],state.casters[other]);
  assert.deepEqual(after.units,state.units);
  assert.deepEqual(after.last.rolls,[]);
  assert.throws(()=>engine.commit(after,choice,quote,null,noRoll),/stale/);
  assert.throws(()=>engine.quote(after,{...choice,revision:after.revision}),/timing/);
  const journal=segment(library,scene,state,[handler]);
  const saved=journal.append(journal.begin(),{kind:'confirm',choice,quote,replace:null},noRoll);
  const restored=JSON.parse(JSON.stringify(saved));
  assert.deepEqual(journal.restore(restored),after);
  restored.state.berries[0].count++;
  assert.throws(()=>journal.restore(restored));
  // A fresh batch must neither refresh old stock nor end active concentration.
  const next=engine.commit(state,guidance,engine.quote(state,guidance),null,noRoll);
  assert(next.effects.length);
  next.turn=timing.next(next.turn,actor);
  next.clock=12;
  const retained={owner:other,count:2,heal:1,until:13};
  next.berries=[{...retained,until:12},{...retained,count:0},retained];
  const q={...choice,revision:next.revision}, preview=engine.quote(next,q);
  assert.equal(preview.replace,null);
  const cast=engine.commit(next,q,preview,null,noRoll);
  assert.deepEqual(cast.effects,next.effects);
  assert.deepEqual(cast.berries,[retained,{owner:actor,count:10,heal:1,until:86412}]);
  assert.deepEqual(state,before);
  return after.berries;
}
function checkGrants(){
  const {state,choice}=fixture('hero');
  state.context='board';
  const components=state.casters.hero.components;
  function cast(input,rank,mode='slot',provider='class'){
    const p=derive(library,{actor:'hero',mods:{wis:3},...input});
    state.casters.hero={...p,components};
    const q={...choice,rank,mode,provider}, quote=engine.quote(state,q);
    const after=engine.commit(state,q,quote,null,noRoll);
    assert.equal(after.casters.hero.pools[quote.pool].remaining,p.pools[quote.pool].remaining-1);
    return after.berries[0];
  }
  const learned=['goodberry'];
  for(let rank=1;rank<=7;rank++)
    assert.deepEqual(cast({cls:'druid',level:13,learned,prepared:learned},rank),
      {owner:'hero',count:10,heal:1,until:86400});
  assert.equal(cast({cls:'ranger',level:2,learned},1).heal,1);
  const features=[{id:'initiate',spell:'goodberry',ability:'wis',rank:1,max:1,reset:'long'}];
  assert.equal(cast({cls:'cleric',subclass:'life',level:1,features},1,'use','feature-initiate').heal,4);
}
function checkFieldReader(batches){
  const E=require('../../../campaign/dm-house-events43.cjs');
  const {Characters:C}=require('../../../campaign/game-runtime.cjs');
  const powers=require('../../../campaign/session-powers43.cjs').create(E);
  const K=C.creator2,d=K.defaults('druid');
  d.picks['class-prepared'][0]='goodberry';
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:248,
    partyBuild:K.party(K.adjust(d),{...K.defaults('fighter'),name:'Pip'})});
  s.members.hero.position=[1,0,0];s.members.ally.position=[1,1,0];
  s.members.hero.light={kind:'test',until:99999};
  function find(id,target=s.actor){
    const commands=[];
    powers.options(s,(op,key,label,verb)=>commands.push({op,key,label,verb}));
    return commands.find(c=>c.key.id===id&&c.key.target===target);
  }
  powers.perform(s,find('goodberry'),[]);
  assert.deepEqual(s.berries,batches);
  s.berries=structuredClone(batches);
  powers.perform(s,find('send-berry','ally'),[]);
  assert.equal(s.berries[0].count,9);
  s.actor='ally';s.sheets.ally.hp=2;
  const eat=find('eat-berry');
  powers.perform(s,eat,[]);
  assert.equal(s.sheets.ally.hp,3);
  assert.throws(()=>powers.perform(s,eat,[]));
  s.actor='hero';s.sheets.hero.hp=2;
  E.tick(s,batches[0].until-s.clock-1,[]);
  assert(find('eat-berry'));
  E.tick(s,1,[]);
  assert(!find('eat-berry'));
}
checkFieldReader(checkSeat('hero'));
checkSeat('ally');
checkGrants();
console.log('PASS Goodberry · two seats, slots 1–7, ranger, Life grant, replay, transfer, eating and expiry');
