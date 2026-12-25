'use strict';
const h=require('../../../campaign/spell-levels/0/encode-thoughts.cjs');
const {site,commit,assert,cold,sha,view,point}=require('../../dm-spell-ceremony.cjs');
const f=site(h,'hero',0,'room'),{s,q,a,actor,other}=f;
q.mode='cantrip';
s.thoughtAccess={[actor]:{actor,from:actor,verified:true,token:q.decision,stamp:s.sceneStamp,revision:q.revision,
  packet:'sealed-note',kind:'idea'}};
Object.assign(a,{kind:'write',point:point(1),vacant:true,approved:true});
assert(!JSON.stringify(f.engine.quote(s,q)).includes('sealed-note'));
const out=commit(f);
assert.deepEqual(out.casters,s.casters);
const e={actor,stamp:s.sceneStamp,revision:out.revision,caster:actor,instance:out.revision,reviewed:true,
  freeHand:true,touch:true,kind:'hold'};
assert.throws(()=>h.transfer({...out,clock:out.clock+28800},e));
const next=h.transfer(cold(out),e);
next.turn=require('../../../game/spell-timing.js').next(next.turn,actor);
next.localChoice={...a,kind:'read',instance:e.instance,revision:next.revision};
const read=commit({...f,s:next,q:{...q,revision:next.revision}});
assert.equal(read.thoughtReceipts[actor].packet,'sealed-note');assert(!read.strands[actor]);
s.thoughtAccess[actor].from=other;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,digest:sha(out)}]}));
