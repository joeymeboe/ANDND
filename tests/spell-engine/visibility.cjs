'use strict';
// Private synthetic observations only. The target list cannot grant sight or
// supply a denial of the Invisible condition's benefits.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {library,pilot,scene}=require('./pilot.cjs');
const {earned}=require('../dm-spell-earned.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const C=require('../../campaign/spell-engine/conditions.cjs');
const {apply}=require('../../campaign/spell-engine/saves.cjs');
const {next}=require('../../game/spell-timing.js');
const {advance}=require('../../campaign/spell-support.cjs');
const Links=require('../../campaign/spell-engine/links.cjs');
const Invisible=require('../../campaign/spell-levels/4/greater-invisibility.cjs');
const Free=require('../../campaign/spell-levels/4/freedom-of-movement.cjs');
const bolt=require('../../campaign/spell-levels/0/fire-bolt.cjs');
const ray=require('../../campaign/spell-levels/2/scorching-ray.cjs');
const W=require('../../campaign/spell-world/targets.cjs');
const handlers=[Invisible,Free,bolt,ray];
const watched=(s,actor)=>Invisible.view(s,scene(s),actor,()=>false);
const engine=create(library,watched,handlers);
const never=()=>assert.fail('unexpected die');
const copy=structuredClone;
function protect(rule,actor,onGuest){
  const {state,other,choice}=pilot(actor),target=onGuest?other:'guardian';
  state.units[target].position.q=1;
  state.casters[actor]={...earned(actor,rule.id).caster,components:{freeHands:1,armorProficient:true,
    canSpeak:true,focusTypes:[],items:[{id:'kit',owner:actor,type:'components',quantity:1}]}};
  const q={...choice,id:rule.id,targets:[target],rank:4};
  const s=engine.commit(state,q,engine.quote(state,q),null,never);
  assert.equal(s.casters[actor].pools['slot-4'].remaining,state.casters[actor].pools['slot-4'].remaining-1);
  s.turn=next(s.turn,other);
  return {s,other,target,attack:{...choice,actor:other,id:bolt.id,mode:'cantrip',rank:0,revision:s.revision,
    targets:['guardian']}};
}
for(const actor of ['hero','ally'])test(actor+' · both directions of invisibility need host evidence and retain a private approval',()=>{
  for(const attacking of [false,true]){
    const {s,other,target,attack:q}=protect(Invisible,actor,attacking);
    const against='guardian';
    assert(Invisible.invisible(s,target));
    assert.throws(()=>engine.quote(s,q),/Invalid spell attack/);
    const wrong=copy(s);wrong.attackModifiers={[against]:{[other]:{advantage:0,disadvantage:0}}};
    assert.throws(()=>engine.quote(wrong,q),/Invalid spell attack/);
    for(const part of [{advantage:1},{disadvantage:1},{advantage:-1,disadvantage:0}]){
      const missing={...s,attackModifiers:{[other]:{[against]:part}}};
      assert.throws(()=>engine.quote(missing,q),/Invalid spell attack/);
    }
    const pair=(a,b)=>Invisible.modifiers(s,other,against,(observer,subject)=>observer===a&&subject===b);
    const base=pair(null,null);
    assert.deepEqual(base,{advantage:Number(attacking),disadvantage:Number(!attacking)});
    s.attackModifiers={[other]:{[against]:base}};
    const quote=engine.quote(s,q);
    const changed=copy(s);
    changed.attackModifiers[other][against]=pair(attacking?against:other,target);
    const fresh=engine.quote(changed,q);
    const {binding,...fields}=quote,{binding:newBinding,...newFields}=fresh;
    assert.notEqual(binding,newBinding);
    assert.deepEqual(fields,newFields);
    assert.doesNotMatch(JSON.stringify(fields),/invisible|visibility|advantage|observer/i);
    const before=copy(changed);
    assert.throws(()=>engine.commit(changed,q,quote,null,never),/confirmation changed/);
    assert.deepEqual(changed,before);
    const ordinary=engine.commit(changed,q,fresh,null,d=>{assert.equal(d,20);return 3});
    assert.deepEqual(ordinary.last.rolls,[{sides:20,value:3}]);
    const journal=segment(library,watched,s,handlers);
    const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},(d,i)=>{
      assert.equal(d,i<2?20:10);return [3,17,5][i];
    });
    assert.deepEqual(journal.restore(JSON.parse(JSON.stringify(saved))),saved.state);
    const roll=saved.state.last.events[0].attack;
    assert.deepEqual(roll.die,[3,17]);
    assert.equal(roll.kept,attacking?17:3);
    assert.equal(saved.state.units.guardian.hp,attacking?10:15);
    assert(Invisible.invisible(saved.state,target));
    const ended=copy(s);advance(ended,60);delete ended.attackModifiers;
    assert.doesNotThrow(()=>engine.quote(ended,q));
    if(!attacking){
      const seen=watched(s,other);
      assert.throws(()=>W.bind(seen,other,{kind:'creature',range:30,sight:true},[against]));
      const hidden=copy(s);hidden.units[against].hidden=true;
      assert.throws(()=>engine.quote(hidden,q),/spell target/);
    }
  }
});
for(const actor of ['hero','ally'])test(actor+' · each ray uses the remaining visibility and independent modifiers',()=>{
  const {state,other,choice}=pilot(actor);
  state.units[other].position.q=1;
  for(const [id,rule] of [[actor,Invisible],[other,ray]]){
    state.casters[id]={...earned(id,rule.id).caster,components:state.casters[id].components};
    state.casters[id].components.items=[{id:'kit',type:'components',owner:id,quantity:1}];
  }
  for(const mode of ['target','attacker','baseline','maintained']){
    const attacking=mode==='attacker',maintained=mode==='maintained',independent=mode==='baseline';
    const hidden=attacking?other:actor,second=attacking?'guardian':actor;
    const cast={...choice,id:Invisible.id,rank:4,targets:[hidden]};
    const s=engine.commit(state,cast,engine.quote(state,cast),null,never);
    s.turn=next(s.turn,other);
    const q={...choice,id:ray.id,actor:other,revision:s.revision,rank:2,targets:[actor,second,second]};
    const pairs={};
    for(const target of new Set(q.targets))pairs[target]=Invisible.modifiers(s,other,target);
    s.attackModifiers={[other]:pairs};
    if(independent){
      const stale=engine.quote(s,q);
      // Same effective penalty, but the visibility benefit is negated and
      // another source still imposes disadvantage when concentration ends.
      pairs[actor].baseline={advantage:0,disadvantage:1};
      assert.throws(()=>engine.commit(s,q,stale,null,never),/confirmation changed/);
    }
    const original=copy(s),journal=segment(library,watched,s,handlers);
    const command={kind:'confirm',choice:q,quote:engine.quote(s,q),replace:null};
    const later=independent||maintained?[2,3]:[2];
    const tape=[15,16,1,1,maintained?19:1,...later,...later];
    const saved=journal.append(journal.begin(),command,(d,i)=>tape[i]);
    const out=journal.restore(JSON.parse(JSON.stringify(saved)));
    assert.deepEqual(s,original);
    assert.equal(out.casters[other].pools['slot-2'].remaining,s.casters[other].pools['slot-2'].remaining-1);
    assert.equal(out.last.events[0].focus.ended,!maintained);
    assert.equal(Invisible.invisible(out,hidden),maintained);
    assert.deepEqual(out.last.events.map(e=>e.attack.die),[[15,16],later,later]);
    assert.equal(out.last.events[0].attack.kept,attacking?16:15);
    assert.equal(out.last.rolls.length,tape.length);
    assert.equal(out.attackModifiers[other][second].disadvantage,Number(independent||maintained));
    assert.equal(out.attackModifiers[other][second].advantage,0);
  }
});
test('duration and suppression drop the hidden penalty and require a new observation on return',()=>{
  const {s,other,attack}=protect(Invisible,'hero',false);
  s.attackModifiers={[other]:{guardian:{advantage:0,disadvantage:2,baseline:{advantage:0,disadvantage:1}}}};
  const old=copy(s);
  const expired=Links.advance(s,60);
  const off=Links.event(s,{revision:s.revision,reviewed:true,kind:'suppress',
    source:s.effects[0],by:'zone',until:6},never);
  for(const out of [off,expired])assert.equal(out.attackModifiers[other].guardian.disadvantage,1);
  const back=Links.advance(off,6);
  assert(Invisible.invisible(back,'guardian'));
  assert.throws(()=>engine.quote(back,{...attack,revision:back.revision}),/Invalid spell attack/);
  assert.deepEqual(s,old);
});
test('Freedom distinguishes magical conditions and preserves concentration after a failed Hold save',()=>{
  const {s,other}=protect(Free,'hero',true);
  const u=s.units[other];
  u.conditions=[{id:'hex',kind:'paralyzed',magical:true},{id:'rope',kind:'restrained',magical:false},
    {id:'unknown',kind:'restrained'}];
  s.effects.push({spell:'web',condition:'restrained',conditionId:'net',caster:'hero',target:other,start:0,until:60});
  assert.deepEqual(C.list(s,other).map(c=>c.id),['rope','unknown']);
  assert(!C.traits(s,other).canMove);
  u.conditions=u.conditions.slice(0,1);
  assert(C.traits(s,other).canMove);
  s.effects.push({spell:'guidance',caster:other,target:other,instance:3,concentration:true,start:0,until:60});
  u.saves={wis:0};
  const before=copy(s);
  const [event]=apply(s,{actor:'hero',id:'hold-person',rank:2},{save:{ability:'wis'},dc:15,
    hold:{condition:'paralyzed',seconds:60}},{ids:[other]},d=>{assert.equal(d,20);return 1});
  assert.equal(event.save.passes,false);
  assert.equal(event.immune,true);
  assert.deepEqual(s,before);
  s.effects[0].suppressed=true;
  assert(C.traits(s,other).paralyzed);
  assert.deepEqual(C.list(s,other).map(c=>c.id),['hex','net']);
  s.effects[0].suppressed=false;
  advance(s,3600);
  assert(C.traits(s,other).paralyzed);
});
test('removing Phantasmal Killer fear retires only the condition identity',()=>{
  const {state:s}=pilot();
  const source={spell:'phantasmal-killer',caster:'hero',target:'guardian',instance:2,rank:4,start:0,until:60,
    concentration:true,ability:'wis',dc:15};
  s.effects.push({...source,condition:'frightened',conditionId:'fear'});
  assert(C.traits(s,'guardian').frightened);
  C.remove(s,'guardian','fear');
  assert.deepEqual(s.effects,[source]);
  assert(!C.traits(s,'guardian').frightened);
  assert(!C.unique(s,'guardian','fear'));
  assert.throws(()=>C.remove(s,'guardian','fear'),/condition identity/);
});
