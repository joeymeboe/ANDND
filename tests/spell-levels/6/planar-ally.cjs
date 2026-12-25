'use strict';
const {fixture,pay,report,assert,eq,cold,hash,p,reject,event,replay,advance}=require('./tashas-otherworldly-guise.cjs');
const h=require('../../../campaign/spell-levels/6/planar-ally.cjs');
function test(actor,rank){
  const f=fixture(actor,h,rank),{s,a,other}=f;
  const visitor='guest',patron='patron',u=s.units[actor];
  Object.assign(a,{visitor,patron,request:'named',position:p(12,0)});
  s.planarVisitors={guest:{available:true,approved:true,patron,unit:{...cold(s.units[other]),type:'celestial'}}};
  reject(f);u.knownPowers=[patron];reject(f);u.knownServants=['named'];
  a.position=p(13,0);reject(f);a.position=p(1,0);reject(f);a.position=p(12,0);
  const r=pay(f),n=r.next,instance=n.last.local.instance;
  eq(n.clock-s.clock,600);eq(n.units.guest.position.q,12);assert(!n.units.named);
  const refuse=event(n,actor,'refuse',actor,{visitor,returnApproved:true});
  const tied=cold(n);tied.effects.push({target:visitor,spell:'bless',until:n.clock+1});
  assert.throws(()=>h.bargain(tied,refuse));
  const left=h.bargain(n,refuse);assert(!left.units.guest&&!left.planarServices.guest);
  eq(h.terms('minute',2).suggestedCp,20000);eq(h.terms('hour',1).suggestedCp,100000);
  eq(h.terms('day',10).suggestedCp,10000000);
  assert.throws(()=>h.terms('day',11));
  const ready=cold(n),agreement=event(ready,actor,'agree',actor,{visitor,task:'guard',unit:'hour',
    count:2,join:true,communication:true,accepted:true,receipt:'settled'});
  assert.throws(()=>h.bargain(ready,agreement));
  ready.servicePayments={settled:{instance,task:'guard',visitor,caster:actor,kind:'coin',copper:100000,
    settled:true,seconds:7200}};
  for(const bad of [{accepted:false},{count:3},{communication:false}])
    assert.throws(()=>h.bargain(ready,{...agreement,...bad}));
  const hired=replay(ready,t=>h.bargain(t,agreement));
  assert(hired.planarServices.guest.share&&hired.servicePayments.settled.used);
  assert.throws(()=>h.bargain(hired,{...agreement,revision:hired.revision}));
  const expire=t=>event(t,actor,'expire',actor,{visitor,returnApproved:true});
  assert.throws(()=>h.finish(hired,expire(hired)));
  const complete=event(hired,actor,'complete',actor,{visitor,returnApproved:true,fulfilled:true,report:'Clear.'});
  assert.throws(()=>h.finish(hired,complete));
  const done=h.finish(hired,{...complete,communication:true,permitted:true});
  eq(done.witnesses[actor],['Clear.']);
  const due=advance(hired,7200);
  assert(!h.finish(due,expire(due)).units.guest);
  return report(f,r,{service:hash(hired.planarServices),departure:hash(done.lastService)});
}
module.exports={test};
if(require.main===module)console.log(JSON.stringify(test('hero',6)));
