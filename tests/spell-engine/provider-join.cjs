'use strict';
// Same spell and rank from different earned sources. Register the real
// providers together, with one temporary projection at each decision.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {library,scene}=require('./pilot.cjs');
const {start,cold}=require('../dm-spell-upper.cjs');
const {caster}=require('../dm-spell-mage.cjs');
const local=require('../dm-spell-local.cjs');
const Award=require('../../campaign/dm-spell-awards.cjs');
const Staff=require('../../campaign/dm-spell-staff.cjs');
const {digest}=require('../../campaign/dm-spell-lists.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const counter=require('../../campaign/spell-levels/3/counterspell.cjs');
const never=()=>assert.fail('unexpected draw');
const staff=(actor,group)=>({group,instance:'source',remaining:6,holder:actor,held:true,
  attunedTo:actor,attunementVerified:true,propertiesActive:true});
const handlers=[...local.handlers,counter];
function fixture(){
  const actor='hero',id='lesser-restoration';
  const {state:s,other,q}=start(actor,id,2,'board');
  s.units[other].conditions=[{id:'toxin',kind:'poisoned'}];
  q.condition='toxin';
  // Same instance text across independent item and award namespaces.
  const proof={actor,group:'dmg-reward-481',instance:'source',verified:true,revision:digest};
  const state=Award.issued(proof),award=Award.offers(proof,state,actor).find(x=>x.id===id);
  s.awardsActive=true;s.spellAwards=[{state,proof}];s.spellItems=[staff(actor,'dmg-item-236')];
  const base=s.casters[actor],engine=create(library,scene,handlers);
  function project(route){
    const snapshot=cold(s),choice=cold(q);
    if(route!=='class'){
      choice.mode='use';
      choice.provider=route==='award'?award.provider:'item-source';
      snapshot.casters[actor]=route==='award'?Award.project(base,proof,state,award):Staff.project(base,s.spellItems[0],id);
    }
    return {s:snapshot,q:choice};
  }
  return {actor,other,engine,base,project,award};
}
function refused(engine,s,q,approved){
  const before=cold(s);
  let draws=0;
  assert.throws(()=>engine.commit(s,q,approved,null,()=>{draws++;return 1}));
  assert.equal(draws,0);
  assert.deepEqual(s,before);
}
test('one condition, three legal grants, no price or payment crosses providers',()=>{
  const {actor,other,engine,base,project}=fixture();
  const options=['class','staff','award'].map(route=>{
    const {s,q}=project(route),plan=engine.plan(s,q);
    assert.deepEqual(plan.approval,engine.quote(s,q));
    return {route,s,q,...plan};
  });
  assert.equal(new Set(options.map(o=>o.approval.binding)).size,3);
  for(const {route,s,q,approval,debit} of options){
    const before=cold(s);
    for(const peer of options)if(peer.route!==route)refused(engine,s,q,peer.approval);
    const paid=engine.commit(s,q,approval,null,never);
    assert.deepEqual(paid.units[other].conditions,[]);
    assert.deepEqual(paid.casters[other],s.casters[other]);
    assert.equal(paid.turn.actions,0);
    assert.deepEqual(paid.spellItems,s.spellItems);
    assert.deepEqual(paid.spellAwards,s.spellAwards);
    const staged=cold(paid);
    if(route==='class'){
      assert.deepEqual([debit.pool,debit.units],['slot-2',1]);
      const expected=cold(base);expected.pools['slot-2'].remaining--;
      assert.deepEqual(paid.casters[actor],expected);
    }else if(route==='staff'){
      assert.deepEqual([debit.pool,debit.units,debit.before,debit.after],['item-source',2,6,4]);
      const result=Staff.settle(s.spellItems,s.casters[actor],paid.casters[actor],q,never);
      assert.deepEqual(result.caster,base);
      assert.deepEqual(result.items,[{...s.spellItems[0],remaining:4}]);
      assert.throws(()=>Award.settle(s,paid,q));
    }else{
      assert.deepEqual([debit.pool,debit.units],['award-source',1]);
      assert.deepEqual(debit.award,{instance:'source',units:2,before:6,after:4});
      const result=Award.settle(s,paid,q);
      assert.deepEqual(result.cost,debit.award);
      assert.deepEqual(result.state.casters[actor],base);
      assert.deepEqual(result.state.spellItems,s.spellItems);
      assert.deepEqual(result.state.spellAwards[0].state,{...s.spellAwards[0].state,remaining:4,serial:1});
      assert.throws(()=>Staff.settle(s.spellItems,s.casters[actor],paid.casters[actor],q,never));
      // The temporary one-use pool still reads one. The underlying award
      // price must invalidate a stale approval independently of that pool.
      const changed=cold(s);
      changed.spellAwards[0].state.remaining=4;
      const fresh=engine.plan(changed,q);
      assert.deepEqual(fresh.debit.award,{instance:'source',units:2,before:4,after:2});
      assert.notEqual(fresh.approval.binding,approval.binding);
      refused(engine,changed,q,approval);
    }
    assert.deepEqual(s,before);
    assert.deepEqual(paid,staged);
  }
});
test('malformed grant combinations fail in review even with normal class components available',()=>{
  const {actor,engine,project,award}=fixture();
  const cases=[
    ['staff','award on paid staff',g=>g.award=award],
    ['award','staff on award',g=>g.staffInstance='source'],
    ['award','orphan staff route',g=>g.staffRoute='dmg-item-236/2'],
    ['award','missing award authority',g=>delete g.award],
    ['award','physical source on award',g=>g.itemInstance='source'],
    ['staff','changed staff identity',g=>g.staffInstance='other'],
    ['class','orphan award stat',g=>g.stat='award'],
    ['class','staff name without proof',(g,p,q)=>g.provider=q.provider='staff-source'],
    ['class','award name without proof',(g,p,q)=>g.provider=q.provider='award-source'],
    ['class','same identity with conflicting charges',(g,p)=>p.grants.push({...g,charges:2})],
    ['award','duplicate exact projection',(g,p)=>p.grants.push(cold(g))]
  ];
  for(const [route,label,change] of cases){
    const {s,q}=project(route),p=s.casters[actor];
    const grant=p.grants.find(g=>g.id===q.id&&g.rank===q.rank&&g.mode===q.mode&&g.provider===q.provider);
    change(grant,p,q);
    const before=cold(s);
    assert.throws(()=>engine.quote(s,q),label);
    assert.deepEqual(s,before);
  }
});
test('a staff-funded local wall settles before the response and remains paid on a counter',()=>{
  const actor='ally',wall=local.handlers.find(h=>h.id==='wall-of-force');
  const {state:s,q,other}=local.fixture(wall,actor,5,'room','cast');
  const base=s.casters[actor];
  Object.assign(base.components,{canSpeak:false,items:[],freeHands:0});
  s.spellItems=[staff(actor,'dmg-item-237')];
  s.casters[actor]=Staff.project(base,s.spellItems[0],q.id);
  s.casters[other]=caster(other,'counterspell');
  // An explicit host opportunity in this fixture only.
  s.counterOffers={[other]:[actor]};
  Object.assign(q,{provider:'item-source',mode:'use'});
  const engine=create(library,local.scene,handlers),before=cold(s),plan=engine.plan(s,q);
  assert.deepEqual([plan.debit.pool,plan.debit.units],['item-source',5]);
  const changed=cold(s);changed.offer.authority.geometryVerified=false;
  refused(engine,changed,q,plan.approval);
  const pending=engine.commit(s,q,plan.approval,null,never);
  assert(pending.interrupt);
  assert.deepEqual(pending.walls,{});
  const result=Staff.settle(s.spellItems,s.casters[actor],pending.casters[actor],q,never);
  assert.deepEqual(result.caster,base);
  assert.deepEqual(result.items,[{...s.spellItems[0],remaining:1}]);
  const settled=cold(pending);
  settled.spellItems=result.items;settled.casters[actor]=result.caster;
  const offers=engine.offers(settled);
  const stopped=engine.respond(cold(settled),offers.find(e=>e.approval?.rank===5),never);
  const active=engine.respond(cold(settled),offers.find(e=>e.kind==='pass'),never);
  assert.equal(stopped.last.countered,true);
  assert.deepEqual(stopped.walls,{});
  assert.equal(active.walls[active.last.local.barrier].owner,actor);
  for(const out of [stopped,active]){
    assert.deepEqual(out.spellItems,result.items);
    assert.deepEqual(out.casters[actor],base);
  }
  assert.deepEqual(s,before);
});
test('reaction offers recheck provider origin before granting Counterspell',()=>{
  const actor='hero',wall=local.handlers.find(h=>h.id==='wall-of-force');
  const {state:s,q,other}=local.fixture(wall,actor,5,'room','cast');
  s.casters[other]=caster(other,'counterspell');
  s.counterOffers={[other]:[actor]};
  const engine=create(library,local.scene,handlers);
  const pending=engine.commit(s,q,engine.quote(s,q),null,never);
  const offered=(x,rank)=>engine.offers(x).find(c=>c.approval?.rank===rank);
  const original=offered(pending,5);
  assert(original);
  for(const patch of [{award:{instance:'not-real'}},{staffInstance:'source',staffRoute:'dmg-item-237/3'},
    {special:{provider:'optionalfeature-phb-eldritch-sight'}}]){
    const changed=cold(pending);
    const g=changed.casters[other].grants.find(g=>g.id===counter.id&&g.rank===5);
    Object.assign(g,patch);
    const before=cold(changed);
    assert.equal(offered(changed,5),undefined);
    assert(offered(changed,4),'independent grant stays available');
    assert.throws(()=>engine.respond(changed,original,never));
    assert.deepEqual(changed,before);
  }
});
