'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {scene,p}=require('../spell-levels/4/aura-of-life.cjs');
const {load}=require('../spell-world/pilot.cjs');
const {library}=require('./pilot.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {damage}=require('../../campaign/spell-engine/attacks.cjs');
const Saves=require('../../campaign/spell-engine/saves.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const no=()=>assert.fail('unexpected draw');
function paid(rule){
  const {state,choice,scene:forActor}=load('hero','field',false);
  state.casters.hero=earned('hero',rule.id).caster;
  state.casters.hero.components={canSpeak:true,armorProficient:true,freeHands:1,items:[],focusTypes:[]};
  const engine=create(library,forActor,[rule]),q={...choice,id:rule.id,rank:rule.level,targets:[]};
  const s=engine.commit(state,q,engine.quote(state,q),null,no);
  for(const [k,u] of Object.entries(s.units))Object.assign(u,{
    hp:50,maxHp:50,conSave:0,saves:{con:0,wis:0},position:p({hero:0,ally:6,guardian:7}[k])});
  return s;
}
const effect=type=>({damage:{count:2,sides:6,type},save:{ability:'con',half:true},dc:12});
function group(s,type,ids,tape){
  const events=Saves.apply(s,{id:'fixture'},effect(type),{ids,cover:ids.map(()=>0)},sides=>{
    const v=tape.shift();assert(v>=1&&v<=sides);return v;
  },scene(s));
  assert.deepEqual(tape,[]);return events;
}
for(const [rule,type] of [[require('../../campaign/spell-levels/4/aura-of-life.cjs'),'necrotic'],
  [require('../../campaign/spell-levels/4/aura-of-purity.cjs'),'poison'],
  [require('../../campaign/spell-levels/5/circle-of-power.cjs')],
  [require('../../campaign/spell-levels/5/antilife-shell.cjs')]]){
  test(rule.id+' paid link, suppression, timed restoration and removal',()=>{
    const s=paid(rule),source=s.effects[0];
    const off=Links.event(s,{reviewed:true,revision:s.revision,kind:'suppress',source,by:'zone',until:6},no);
    assert.deepEqual(rule.sources(off),[]);
    const on=Links.advance(off,6);assert.deepEqual(rule.sources(on),[source]);
    const done=Links.event(on,{reviewed:true,revision:on.revision,kind:'dispel',actor:'ally',
      target:'hero',rank:rule.level,mod:0},no);
    assert.deepEqual(done.effects,[]);
    if(!type)return;
    function hit(s,frame,t=type){
      const next=structuredClone(s),event={id:'ally'};
      damage(next,event,{type:t,sum:11},{auraScene:frame},no);
      assert.deepEqual(next.units.ally.resist,s.units.ally.resist);
      return event.delta.damage;
    }
    assert.throws(()=>hit(s));assert.throws(()=>hit(on,scene(s)));
    assert.equal(hit(s,undefined,'force'),11);assert.equal(hit(s,scene(s)),5);
    assert.equal(hit(off),11);assert.equal(hit(on,scene(on)),5);assert.equal(hit(done),11);
    const blocked={...s,block:6};
    assert.equal(hit(blocked,scene(blocked)),11);
    assert.notDeepEqual(Saves.measure(s,effect(type),{ids:['ally']},scene(s)),
      Saves.measure(blocked,effect(type),{ids:['ally']},scene(blocked)));
    // Both fail. The caster also loses concentration on this same damage.
    for(const ids of [['hero','ally'],['ally','hero']]){
      const n=structuredClone(s);
      const events=group(n,type,ids,[5,6,1,2,3]);
      assert.deepEqual(events.map(e=>e.delta.damage),[5,5]);
      assert.equal(n.effects.length,0);assert.equal(hit(n),11);
    }
  });
}
test('Circle negates a successful half save and never prompts focus for zero damage',()=>{
  const s=paid(require('../../campaign/spell-levels/5/circle-of-power.cjs'));
  const [a,b,c]=group(s,'fire',['hero','ally','guardian'],[5,6,2,18,1,2,15]);
  assert(a.negated);assert(!a.delta);assert.deepEqual(a.save.die,[2,18]);
  assert.equal(b.delta.damage,11);assert.deepEqual(b.save.die,[1,2]);
  assert.equal(c.delta.damage,5);assert.deepEqual(c.save.die,[15]);assert.equal(s.effects.length,1);
});
test('A verified turn start ends the caster’s lance and restores one living ally under Life once',()=>{
  const before=paid(require('../../campaign/spell-levels/4/aura-of-life.cjs'));
  before.turnNo=before.turnSerial=10;
  Object.assign(before.units.ally,{living:true,hp:0,type:'humanoid'});
  before.effects.push({spell:'raulothims-psychic-lance',rank:4,caster:'ally',target:'hero',castTurn:9,
    instance:19,start:0,until:null,condition:'incapacitated',conditionId:'lance'});
  const after=structuredClone(before);
  after.turn.active='ally';after.turnSerial++;after.turnNo++;after.revision++;
  const ready=Links.turnStart(before,after,scene(after));
  assert.deepEqual(ready.effects,[before.effects[0]]);assert.equal(ready.units.ally.hp,1);
  assert.equal(after.units.ally.hp,0);assert.equal(ready.lifeTurn,11);
  assert.throws(()=>Links.turnStart(before,ready,scene(ready)));
  assert.throws(()=>Links.turnStart(ready,ready,scene(ready)));
});
test('Purity applies only to a covered condition save including an authorized repeat',()=>{
  const s=paid(require('../../campaign/spell-levels/4/aura-of-purity.cjs'));
  s.turn.active='ally';
  const target={ids:['ally'],cover:[0]};
  const hold={hold:{condition:'paralyzed'},save:{ability:'wis'},seconds:60,dc:12};
  const choice={actor:'guardian',id:'hold-person',rank:2};
  const [event]=Saves.apply(s,choice,hold,target,()=>1,scene(s));
  assert.deepEqual(event.save.die,[1,1]);
  const next=Saves.repeat(s,{actor:'ally',kind:'repeat-save',turn:1,revision:s.revision},()=>19,scene(s));
  assert.deepEqual(next.lastRepeat.results[0].save.die,[19,19]);assert.equal(next.effects.length,1);
  assert.deepEqual(group(next,'fire',['ally'],[5,6,1])[0].save.die,[1]);
});
