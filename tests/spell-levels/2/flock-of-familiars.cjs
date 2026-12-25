'use strict';
const h=require('../../../campaign/spell-levels/2/flock-of-familiars.cjs');
const {site,commit,assert,cold,sha,view,point}=require('../../dm-spell-ceremony.cjs');
const {admit,event}=require('../../dm-spell-called.cjs');
const f=site(h,'ally',3),{s,a,q,actor}=f;
s.summonSheets={};s.familiarOwners={[actor]:'original'};
Object.assign(a,{templatesApproved:true,clearance:true,touch:true,contactFree:true,familiarReview:true,
  existing:'original',roster:[],subjects:[],spirit:'fey'});
for(const [i,v] of ['owl','frog','bat'].entries()){
  const at=i===0?point(1):{q:i-1,r:1,z:0};
  if(i)s.places.room.cells.push(at);
  admit(f,v,{species:v,type:'beast'});Object.assign(a.roster[i],{at,clear:true});
}
const out=commit(f,n=>{assert.equal(n,20);return 11}),g=out.calls[0];
assert.deepEqual(g.members,['owl','frog','bat']);assert.equal(out.clock,60);
assert.equal(out.casters[actor].pools['slot-3'].remaining,s.casters[actor].pools['slot-3'].remaining-1);
assert(!out.units.owl.mayAttack);assert.equal(out.units.frog.initiative,12);
const e=event(out,g,{member:'owl',kind:'senses',channel:'hearing',witnessApproved:true,packet:'approved'});
assert.equal(h.contact(out,e).turn.actions,0);
out.touchDelivery={serial:1,verified:true,turn:out.turnSerial,caster:actor,member:'owl',reached:true,range:'touch',unresolved:true};
const first=h.deliver(out,{...e,serial:1});
assert(!first.units.owl.canDeliver);
Object.assign(first.touchDelivery,{serial:2,member:'bat',unresolved:true});
assert.throws(()=>h.deliver(first,{...e,member:'bat',serial:2,revision:first.revision}));
const lost=cold(out);lost.effects=[];
const end=h.finishGroup(lost,{...e,cause:'focus',breakVerified:true,detachApproved:true});
assert(!end.units.frog&&!end.units.bat&&!end.units.owl&&end.familiarOwners[actor]==='original');
s.familiarOwners[actor]=null;assert.throws(()=>f.engine.quote(s,q));
console.log(JSON.stringify({id:h.id,outputs:[{actor,rank:q.rank,context:s.context,digest:sha(out)}]}));
