'use strict';
const {assert,point}=require('../../dm-spell-ceremony.cjs');
const {fixture,paid}=require('./locate-object.cjs');
const h=require('../../../campaign/spell-levels/2/animal-messenger.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const f=fixture(h,'hero',3),{a,actor,other,s,q}=f;
q.targets=['guardian'];
Object.assign(s.units.guardian,{position:point(6),type:'beast',size:'tiny',flying:true});
Object.assign(a,{target:'guardian',destination:'bell-yard',visited:true,message:'The bell is mended.',
  description:'Caretaker in blue',routeReviewed:true,miles:50});
const out=paid(f,undefined,a.message);
assert.equal(out.effects.at(-1).until,out.clock+3*86400);
const n=advance(out,86400);
const e={actor,reviewed:true,stamp:s.sceneStamp,revision:n.revision,instance:out.revision,arrived:true,
  place:a.place,recipient:other,beast:a.target,destination:a.destination,description:a.description,
  matches:true,elapsedTravel:86400,voiceFree:true};
assert.throws(()=>h.deliver(n,{...e,elapsedTravel:86399}));
const {world,speech}=h.deliver(n,e);
assert.equal(speech.words,a.message);
assert.throws(()=>h.deliver(world,{...e,revision:world.revision}));
assert.equal(advance(world,172800).messengerReturns,undefined);
assert.equal(advance(n,172800).messengerReturns[0].target,a.target);
console.log('Animal Messenger · upcast courier, route time, one delivery or a return due.');
