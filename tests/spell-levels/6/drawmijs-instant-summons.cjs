'use strict';
const A=require('../../spell-world/authority.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {assert,eq,none,cold,hash,p,reject,event,change,replay}=require('./programmed-illusion.cjs');
const h=require('../../../campaign/spell-levels/6/drawmijs-instant-summons.cjs');
function scene(s,k){
  const room=A.scene(s,k);
  for(const entry of room.entities)if(s.units[entry.id].kind==='object')entry.kind='object';
  return room;
}
function room(actor,rank,mode){
  const f=A.fixture(actor,h.id,rank,{build:h.handler}),{s,q,a}=f;
  s.context='field';s.places.hall.plane='remote';
  s.units.relic={kind:'object',heldBy:null,wornBy:null,carriedBy:null,place:'room',position:p(1,0),
    occupies:false,destroyed:false,weightLb:10,longestIn:72,spokenName:'Bell'};
  q.targets=['relic'];q.mode=mode;delete a.subject;
  a.bookAvailable=true;a.gem='stone';
  s.casters[actor].components.items=[{id:a.gem,type:'sapphire',quantity:1,owner:actor,copper:100000,held:true}];
  if(mode==='ritual')s.casters[actor].components.items.push({id:'spellbook',owner:actor,type:'book',quantity:1});
  f.engine=create(library,scene,f.handlers);
  return f;
}
function test(actor,rank,mode){
  const f=room(actor,rank,mode),{s,q,a,engine,other}=f,t=s.units.relic;
  const [gem]=s.casters[actor].components.items,pool='slot-'+rank,ritual=mode==='ritual';
  gem.copper--;reject(f);gem.copper++;
  gem.quantity=2;reject(f);gem.quantity=1;
  t.weightLb=10.1;reject(f);t.weightLb=10;
  t.longestIn=73;reject(f);t.longestIn=72;
  a.touch=false;reject(f);a.touch=true;
  if(ritual){
    a.bookAvailable=false;reject(f);a.bookAvailable=true;
    const book=s.casters[actor].components.items[1];book.quantity=0;reject(f);book.quantity=1;
  }
  t.position=p(2,0);reject(f);t.position=p(1,0);
  s.inscribedGems={stone:{instance:88,caster:other}};reject(f);
  a.gem=gem.id='different';engine.quote(s,q);
  a.gem=gem.id='stone';delete s.inscribedGems;
  const reader=segment(library,scene,s,f.handlers),quote=engine.quote(s,q);
  eq(quote.seconds,ritual?660:60);assert(!JSON.stringify(quote).includes('Bell'));
  const confirm={kind:'confirm',choice:q,quote,replace:null};
  const pending=reader.append(reader.begin(),confirm,none);eq(pending.state.casters,s.casters);
  assert.throws(()=>reader.append(pending,confirm,none));
  const elapsed={kind:'elapsed',revision:pending.state.revision,seconds:quote.seconds,interrupt:false};
  const stop=reader.restore(cold(reader.append(pending,{...elapsed,seconds:6,interrupt:true},none)));
  eq(stop.casters,s.casters);assert(!stop.effects.length&&!stop.inscribedGems);
  const stale=cold(pending.state);stale.units.relic.position=p(3,0);
  assert.throws(()=>engine.progress(stale,stale.revision,quote.seconds,false,none));
  const rec=reader.append(pending,elapsed,none),n=reader.restore(cold(rec));
  eq(n,rec.state);eq(n.clock,s.clock+quote.seconds);
  const debit=s.casters[actor].pools[pool].remaining-n.casters[actor].pools[pool].remaining;
  eq(debit,ritual?0:1);eq(n.casters[actor].components.items[0],gem);
  const dispel=event(n,other,'dispel',actor,{targetApproved:true,effect:a.gem,succeeded:true});
  assert.throws(()=>h.dispel(n,{...dispel,effect:'relic'}));
  const off=h.dispel(n,dispel);
  eq(off.effects,[]);eq(off.casters[actor].components.items[0],gem);
  const again=change(off,actor);
  assert.throws(()=>engine.quote(again,{...q,revision:again.revision}));
  const waiting=change(n,actor);
  Object.assign(waiting.units.relic,{place:'hall',position:p(26,0)});
  const crush=v=>event(v,actor,'crush',actor,{spoken:'Bell',audible:true,accessible:true,gem:a.gem,
    custodyApproved:true,transferApproved:true});
  for(const bad of [{gem:'wrong'},{spoken:'Unknown'},{audible:false},{transferApproved:false}])
    assert.throws(()=>h.crush(waiting,{...crush(waiting),...bad}));
  const delivered=replay(waiting,x=>h.crush(x,crush(x)));
  eq(delivered.units.relic.place,'room');eq(delivered.units.relic.heldBy,actor);
  eq(delivered.units[actor].items.filter(k=>k==='relic').length,1);
  eq(delivered.casters[actor].components.items[0].quantity,0);eq(delivered.turn.actions,0);
  assert.throws(()=>h.crush(delivered,crush(delivered)));
  const held=cold(waiting);Object.assign(held.units[other],{place:'hall',position:p(26,0)});
  held.units[other].items.push('relic');held.units.relic.carriedBy=other;
  assert.throws(()=>h.crush(held,crush(held)));
  const disclosure={actor,holder:other,object:'relic',revision:held.revision,at:held.clock,
    permitted:true,rough:true,who:'The courier.',where:'Beyond the ridge.'};
  const learn=(v,d)=>h.crush(v,{...crush(v),disclosure:d});
  assert.throws(()=>learn(held,{...disclosure,rough:false}));
  const located=replay(held,v=>learn(v,disclosure));
  eq(located.units,held.units);eq(located.witnesses[actor],[disclosure.who,disclosure.where]);
  assert(!located.witnesses[other]&&!located.effects.length&&!located.lastSummons.transported);
  eq(located.casters[actor].components.items[0].quantity,0);eq(located.turn.actions,0);
  return {id:h.id,actor,rank,mode,debit,seconds:quote.seconds,restored:hash(rec),arrival:hash(delivered),
    carrier:hash(located),dispel:hash(off)};
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6,'slot')));
