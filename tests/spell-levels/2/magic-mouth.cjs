'use strict';
const {fixture,none}=require('./arcane-lock.cjs');
const {assert,add,point,cold}=require('../../dm-spell-ceremony.cjs');
const h=require('../../../campaign/spell-levels/2/magic-mouth.cjs');
const f=fixture(h,'ally'),{s,q,a,engine}=f;
s.context='field';add(f,'honeycomb-jade-dust',1000);
Object.assign(a,{message:'The bell rings twice.',trigger:'bell',sense:'audible',voice:'recorded',
  voiceReviewed:true,seconds:5,face:'hinge',repeat:true});
const quote=engine.quote(s,q);
assert(!JSON.stringify(quote).includes(a.message));
const reader=f.journal();
const pending=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
assert.deepEqual(pending.state.casters,s.casters);
const log=reader.append(pending,{kind:'elapsed',revision:pending.state.revision,seconds:60,interrupt:false},none);
const out=reader.restore(cold(log));
assert(!out.casters.ally.components.items.some(i=>i.type==='honeycomb-jade-dust'&&i.quantity));
assert.equal(out.casters.ally.pools[quote.pool].remaining,s.casters.ally.pools[quote.pool].remaining-1);
const event={actor:q.actor,instance:out.revision,revision:out.revision,stamp:s.sceneStamp,place:'room',
  target:'door',trigger:'bell',sense:'audible',serial:1,origin:point(7),reviewed:true,matched:true,voiceFree:true};
assert.throws(()=>h.trigger(out,{...event,origin:point(8)}));
const {world,speech}=h.trigger(out,event);
assert.equal(speech.message,a.message);
assert.throws(()=>h.trigger(world,{...event,revision:world.revision}));
assert.equal(h.trigger(world,{...event,revision:world.revision,serial:2}).speech.message,a.message);
console.log('Magic Mouth · delayed price, recovered private message, 30-foot trigger, duplicate refused.');
