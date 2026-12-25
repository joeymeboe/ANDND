'use strict';
// Independent measured-adapter comparison. The test controller dispatches
// an approved follow-up, never player text or a client-selected witness.
const assert=require('node:assert/strict');
const {load}=require('./pilot.cjs');
const {cold,view,hash}=require('./knowledge.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {segment}=require('../../campaign/spell-replay.cjs');
const {dialogue}=require('../../campaign/spell-engine/dialogue.cjs');
const sending=require('../../campaign/spell-levels/3/sending.cjs');
const dead=require('../../campaign/spell-levels/3/speak-with-dead.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const never=()=>assert.fail('unexpected roll');
const results=[];
for(const rule of [sending,dead])for(const actor of ['hero','ally'])for(const mode of ['room','board','field']){
  const {state:s,scene,other,choice}=load(actor,mode,false);
  s.sceneStamp='public';s.clock=100;
  const spell=rule.id,send=rule===sending,target=send?other:'guardian';
  const publicWords='The lamp is lit.',answer='At noon.';
  for(const k of Object.keys(s.units))Object.assign(s.units[k],{languages:['common'],intelligence:10,familiar:[]});
  s.units[actor].familiar=[other];
  Object.assign(s.units.guardian,{position:{q:4,r:5,z:0},dead:true,hp:0,diedAt:90,hasMouth:true});
  const components=s.casters[actor].components;
  s.casters[actor]={...derive(library,{actor,cls:'cleric',level:13,mods:{wis:4},learned:[spell],prepared:[spell]}),components};
  const room={target,actor,stamp:'public',clear:true,feet:actor==='hero'?10:5,canAsk:true,hearers:[actor]};
  const book={life:{guardian:{enemies:[],hostile:false,questions:{when:{language:'common',answer:'once'}},
    memories:{once:{inLife:true,observedAt:80,words:answer,language:'common'}}}}};
  const contacts={[actor]:{[target]:{authorized:true,crossPlane:false,messages:{first:publicWords},replies:{first:{when:answer}}}}};
  const lookup=state=>({ask:{subjects:[target],spell,actor,rank:3,stamp:'public',revision:state.revision,
    option:'first',authority:send?{contacts}:room}});
  const handlers=[dialogue(rule,lookup),counter],engine=create(library,scene,handlers);
  const q={...choice,id:spell,targets:[target],decision:'ask',rank:3};
  const quote=engine.quote(s,q),cmd={kind:'confirm',choice:q,quote};
  const session={execute(state,input,draw){
    if(input.kind==='confirm')return engine.commit(state,input.choice,input.quote,null,draw);
    const c=state.last.continuation;
    assert.equal(input.key,'a');assert.equal(input.kind,c.kind);
    const e={actor:c.actor,instance:c.instance,stamp:state.sceneStamp,revision:input.revision,option:'when'};
    return send?sending.reply(state,e,{contacts}):dead.ask(state,e,book,room);
  }};
  const journal=segment(library,scene,s,handlers,session);
  const cast=journal.append(journal.begin(),cmd,never);
  const restored=journal.restore(cold(cast));
  const follow={kind:send?'reply':'question',revision:restored.revision,key:'a'};
  const done=journal.append(cold(cast),follow,never);
  assert.throws(()=>journal.append(done,follow,never));
  assert.deepEqual(journal.restore(cold(done)),done.state);
  assert.deepEqual(done.state.casters,restored.casters);
  assert.equal(done.state.casters[actor].pools['slot-3'].remaining,2);
  assert.deepEqual(view(done.state,actor).memories,send?[publicWords,answer]:[answer]);
  assert.deepEqual(view(done.state,other).memories,send?[publicWords,answer]:[]);
  for(const words of [publicWords,answer])assert(!JSON.stringify([done.events,cmd,done.state.last]).includes(words));
  const bad=cold(s);
  if(send)bad.units[actor].familiar=[];
  else bad.units.guardian.position={q:3,r:1,z:0};
  assert.throws(()=>engine.commit(bad,q,quote,null,never));
  results.push({actor,mode,spell,debited:1,restored:true,other:hash(view(done.state,other)),caster:hash(view(done.state,actor))});
}
console.log(JSON.stringify(results));
