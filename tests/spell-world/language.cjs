'use strict';
const assert=require('node:assert/strict');
const {setup,cold,hash}=require('./knowledge.cjs');
const {receive,cloud}=require('../../campaign/spell-rulings/senses.cjs');
const {traits}=require('../../campaign/spell-engine/conditions.cjs');
const sending=require('../../campaign/spell-levels/3/sending.cjs');
const dead=require('../../campaign/spell-levels/3/speak-with-dead.cjs');
function test(actor){
  const {s,other}=setup(actor),u=s.units[actor],k='cast-one';
  u.reads=['common'];
  s.effects=[{caster:other,target:other,instance:k,spell:'skywrite',concentration:true,start:100,until:160,
    visibleSkyAtCast:true,stationary:true,message:'one'},
    {caster:actor,target:actor,instance:'words',spell:'tongues',start:100,until:160}];
  const e={actor,revision:s.revision,stamp:s.sceneStamp,option:'a',instance:k};
  const heard=st=>receive(st,actor,{...e,audience:actor,permitted:true,kind:'spoken',audible:true,silence:false,
    medium:'speech',speaker:other,language:'elvish',words:'Hello.'});
  const read=st=>cloud(st,other,k,{one:{language:'common',words:'Rain.'}},
    {...e,permitted:true,canSee:true,strongWind:false});
  s.conversations={[k]:{spell:sending.id,actor:other,target:actor,option:'a',started:100,until:106}};
  const reply=st=>sending.reply(st,e,{contacts:{[other]:{[actor]:{authorized:true,replies:{a:{a:'Yes.'}}}}}});
  const denied=cold(s);
  denied.units[actor].conditions=[{kind:'other-plane-insanity',id:'plane-2',instance:2,magical:true}];
  assert.equal(heard(denied),null);assert.equal(read(denied),null);assert.throws(()=>reply(denied));
  assert.equal(traits(denied,actor).canMove,true);
  assert.equal(heard(s),'Hello.');assert.equal(read(s),'Rain.');assert.deepEqual(reply(s).witnesses[other],['Yes.']);
  const blocked=cold(s);blocked.units[other].conditions=denied.units[actor].conditions;
  assert.equal(heard(blocked),null);
  function ask(st){
    const n=cold(st);
    Object.assign(n.units.guardian,{type:'humanoid',dead:true,hasMouth:true});
    Object.assign(n.conversations[k],{actor,target:'guardian',spell:dead.id,remaining:5});
    return dead.ask(n,e,{life:{guardian:{questions:{a:{language:'common'}},enemies:[]}}},
      {stamp:s.sceneStamp,actor,target:'guardian',canAsk:true});
  }
  assert.equal(ask(s).conversations[k].remaining,4);assert.throws(()=>ask(denied));
  return {actor,digest:hash(denied)};
}
console.log(JSON.stringify(['hero','ally'].map(test)));
