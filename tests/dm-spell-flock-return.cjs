'use strict';
// One synthetic appointment, then private host actions on detached copies.
const h=require('../campaign/spell-levels/2/flock-of-familiars.cjs');
const focus=require('../campaign/spell-focus.cjs');
const {site,commit,assert,cold,sha,view,point}=require('./dm-spell-ceremony.cjs');
const {admit,event}=require('./dm-spell-called.cjs');
const f=site(h,'hero',2),{s,a,actor}=f;
s.summonSheets={};s.familiarOwners={[actor]:'original'};
Object.assign(a,{templatesApproved:true,clearance:true,touch:true,contactFree:true,familiarReview:true,
  existing:'original',roster:[],subjects:[],spirit:'celestial'});
for(const [i,id] of ['owl','frog'].entries()){
  const at=i?{q:0,r:1,z:0}:point(1);
  if(i)s.places.room.cells.push(at);
  admit(f,id,{species:id,type:'beast'});
  Object.assign(a.roster[i],{at,clear:true});
}
const start=commit(f),g=start.calls[0],member='owl';
assert.equal(start.casters[actor].pools['slot-2'].remaining,s.casters[actor].pools['slot-2'].remaining-1);
start.units.owl.hp--;start.units.owl.canDeliver=false;
const proof={member,place:'room',pocketApproved:true,contactFree:true,gearClear:true};
const dismiss=event(start,g,{...proof,cause:'dismiss',permanent:false,detachApproved:true});
const laden=cold(start);laden.units.cargo={heldBy:member};
assert.throws(()=>h.finishGroup(laden,dismiss));
const stored=cold(h.finishGroup(start,dismiss));
assert(h.storage(stored,stored.calls[0])&&h.reserved(stored,member));
assert(!stored.units.owl&&stored.turn.actions===0);
assert.deepEqual(stored.units.frog,start.units.frog);
assert.throws(()=>h.contact(stored,event(stored,g,{member,kind:'order',nonAttack:true,orderApproved:true,order:'stand'})));
const scene=t=>({id:'room',...view(t)});
const order=t=>event(t,g,{...proof,kind:'recall',point:point(6),clearance:true});
assert.throws(()=>h.recall(stored,order(stored),scene(stored)));
stored.turn.actions=1;stored.turnSerial++;stored.clock+=6;stored.revision++;
const e=order(stored);
const before=cold(stored);
assert.throws(()=>h.recall(stored,{...e,point:point(8)},scene(stored)));
assert.throws(()=>h.recall(stored,{...e,point:stored.units.frog.position},scene(stored)));
assert.throws(()=>h.recall(stored,e,scene({...stored,blocked:true})));
assert.throws(()=>h.recall(stored,{...e,contactFree:false},scene(stored)));
const changed=cold(stored);changed.calls[0].stored[0].unit.hp++;
assert.throws(()=>h.recall(changed,e,scene(changed)));
const until=cold(stored);until.clock=g.until;
assert.throws(()=>h.recall(until,e,scene(until)));
const expired=h.finishGroup(until,event(until,g,{cause:'expiry',detachApproved:true}));
assert.deepEqual(expired.units,s.units);assert.deepEqual(expired.calls,[]);
const lost=cold(stored);focus.release(lost,actor);
assert.throws(()=>h.recall(lost,e,scene(lost)));
const end=h.finishGroup(lost,event(lost,g,{cause:'focus',detachApproved:true,breakVerified:true}));
assert.deepEqual(end.units,s.units);assert.deepEqual(end.calls,[]);
const returned=h.recall(stored,e,scene(stored));
assert.deepEqual(stored,before);
assert.deepEqual(returned.units.owl,{...start.units.owl,position:point(6)});
assert.deepEqual(returned.calls,start.calls);
assert.deepEqual(returned.effects,start.effects);
assert.deepEqual(returned.casters,start.casters);
assert.equal(returned.turn.actions,0);
assert(!h.reserved(returned,member));
assert.throws(()=>h.recall(returned,e,scene(returned)));
console.log(JSON.stringify({id:h.id,revision:62,actor,rank:2,context:s.context,
  privateActions:['dismiss','recall'],distance:30,unchanged:['initiative','hp','reaction','anchor','expiry','other-member'],
  refused:['cargo','stored-order','spent-action','distance','occupied','blocked','contact','changed-unit','expired','lost-focus','stale'],
  cleanup:['expiry','focus'],digest:sha(returned)}));
