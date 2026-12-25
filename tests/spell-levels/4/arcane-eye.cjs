'use strict';
const {assert,setup,cold,view,point,paid}=require('../../dm-spell-instant.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {advance}=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/4/arcane-eye.cjs'),Timing=require('../../../game/spell-timing.js');
const f=setup(h,'hero',4,'room'),{s,q,actor}=f,stamp=s.sceneStamp,place='room',plane='local',region='east';
f.engine=create(library,state=>({...view(state),id:place}),[h]);
Object.assign(q,{targets:[],point:point(6),decision:'opaque'});
s.places.room.plane=plane;
Object.assign(s.localChoice,{place,plane,region,at:q.point,placementApproved:true});
const quote=f.engine.quote(s,q);
const far=cold(s);far.localChoice.at=point(7);
assert.throws(()=>f.engine.quote(far,{...q,point:point(7)}));
const out=cold(paid(f)),r=out.effects.at(-1);
assert.equal(r.spell,h.id);
assert.equal(out.turn.actions,0);assert.deepEqual(out.units,s.units);
const warded=cold(s);
warded.effects.push({spell:'mordenkainens-private-sanctum',instance:0,caster:'ally',rank:4,place,
  concentration:false,target:'ally',seals:['sensors'],origin:point(6),feet:10,start:0,until:86400});
assert.deepEqual(f.engine.quote(warded,q),quote);
const denied=f.engine.commit(warded,q,quote,null,()=>assert.fail());
assert(!denied.effects.some(v=>v.spell===h.id));
assert.deepEqual(denied.casters.hero,out.casters.hero);
const step=cold(out);
step.turn=Timing.next(step.turn,actor);step.revision++;step.turnSerial++;
const ev={actor,revision:step.revision,stamp,place,plane,region,reviewed:true,kind:'move',turn:step.turnSerial,
  instance:r.instance,edges:[{from:point(6),to:point(7),solid:true,gapInches:1,feet:5,place,region,plane,approved:true}]};
assert.throws(()=>h.move(step,{...ev,edges:[{...ev.edges[0],plane:'elsewhere'}]}));
const moved=cold(h.move(step,ev));
assert.deepEqual(moved.effects.at(-1).position,point(7));assert.equal(moved.turn.actions,0);
assert.deepEqual(moved.casters,out.casters);assert.deepEqual(moved.units,s.units);
assert.throws(()=>h.move(moved,ev));
const fact={origin:r.instance,actor,revision:moved.revision,stamp,region,at:point(13),feet:30,permitted:true,
  kind:'sight',pathReviewed:true,clear:true,darkvision:true,live:true,words:'A window.'};
const see={...ev,revision:moved.revision,kind:'observe',position:point(7),facts:[fact,
  {...fact,kind:'sound'}, {...fact,at:point(14),feet:35},{...fact,permitted:false}]};
assert.deepEqual(h.observe(moved,see),{personal:true,additional:[fact.words]});
const hidden=cold(moved);
hidden.effects.push({spell:'nondetection',instance:1,caster:'ally',rank:3,wardKind:'place',
  target:'@room/east',concentration:false,start:0,until:7200});
assert.deepEqual(h.observe(hidden,see).additional,[]);
const past=advance(moved,3600);
assert.throws(()=>h.observe(past,{...see,revision:past.revision}));
const digest=require('node:crypto').createHash('sha256').update(JSON.stringify(out)).digest('hex');
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,draws:0,digest}],
  placement:30,sameQuote:true,wardPaid:true,spentMovementActions:1,visible:1,warded:0,expiry:3600}));
