'use strict';
const assert=require('node:assert/strict'),Q=require('../campaign/quick-attune.cjs');
const W=require('../campaign/dm-spell-wands.cjs'),E=require('../campaign/dm-house-events43.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const partyBuild=K.party(K.defaults('cleric'),{...K.defaults('wizard'),name:'Tess'});
const s=E.start({inventory:{entry:'road'}},{seed:23,play:'b'.repeat(32),partyBuild});
const item=(instance,k)=>({instance,owner:k,holder:k,held:true,identified:true,quantity:1,remaining:4,
  group:'dmg-item-285',attunedTo:null,attunementVerified:false,spellcasterVerified:true,
  propertiesActive:true,bondAllowed:true,voluntaryRelease:true});
const h={complete:true,revision:0,ruleEffects:1,rulePreferences:{v:1,revision:2,values:{quickAttune:true}},
  limits:{hero:3,ally:3},spellItems:[item('alpha','hero'),item('beta','ally')]};
const before=structuredClone(h),q=Q.offer(s,h,'alpha');
assert.equal(q.slots,3);assert.deepEqual(before,h);
assert.equal(Q.offer(s,h,'beta'),null);
for(const patch of [{ruleEffects:0},{complete:false},{limits:{hero:0}},{rulePreferences:{v:1,revision:3,values:{}}}])
 assert.equal(Q.offer(s,{...h,...patch},'alpha'),null);
for(const patch of [{spellcasterVerified:false},{group:'dmg-item-281'},{owner:'ally'},{held:false},{destroyed:true}]){
 const x=structuredClone(h);Object.assign(x.spellItems[0],patch);
 assert.throws(()=>Q.commit(s,x,q));
}
const fight=structuredClone(s),room=fight.fight={party:['hero','ally'],slot:'test',place:'road',hp:[50]};
require('../campaign/dm-house-battle43.cjs').create(fight,room,{dex:0});
room.index=room.order.indexOf('ally');assert(!Q.offer(fight,h,'alpha'));
room.index=room.order.indexOf('hero');const act=Q.offer(fight,h,'alpha');
const spent=Q.commit(fight,h,act);
assert(spent.state.fight.used&&!room.used);assert.equal(spent.state.clock,0);
assert.throws(()=>Q.commit(spent.state,spent.next,act));
const a=Q.commit(s,h,q);
assert.equal(a.state.clock,6);
const benefit=x=>W.offers(x.spellItems[0],'hero').map(g=>g.id);
assert.deepEqual(benefit(a.next),['web']);
assert.throws(()=>W.offers(a.next.spellItems[1],'ally'));
const duplicate=structuredClone(a.next);duplicate.spellItems.push(item('gamma','hero'));
assert(!Q.offer(a.state,duplicate,'gamma'));
const restricted=structuredClone(a.next);restricted.spellItems[0].voluntaryRelease=false;
assert(!Q.offer(a.state,restricted,'alpha'));
const second={...a.state,actor:'ally'};
const pair=Q.commit(second,a.next,Q.offer(second,a.next,'beta'));
assert.deepEqual(W.offers(pair.next.spellItems[1],'ally').map(g=>g.id),['web']);
const current={...pair.state,actor:'hero'};
const release=Q.offer(current,pair.next,'alpha');assert.equal(release.slots,2);
const {state,next}=Q.commit(current,pair.next,release);
assert(!Q.offer(state,next,'alpha'));
state.members.hero.light={kind:'test',until:state.clock+100};
const rows=[];E.tick(state,599,rows);
assert.equal(state.members.hero.light,null);
const cold=JSON.parse(JSON.stringify(next)),id=cold.work.revision;
assert.equal(Q.observe(state,cold,id),cold);assert.deepEqual(benefit(cold),['web']);
for(const kind of ['cancel','fight','loss','policy']){
 const x=structuredClone(cold),scene=structuredClone(state);
 if(kind==='fight')scene.fight={party:['hero']};
 if(kind==='loss')x.spellItems[0].held=false;
 if(kind==='policy')x.rulePreferences.revision++;
 const halted=Q.observe(scene,x,id,kind==='cancel');
 assert(!halted.work);assert.equal(halted.spellItems[0].attunedTo,'hero');
 assert.equal(scene.clock,current.clock+599);
 assert.equal(Q.observe({...scene,clock:scene.clock+1},halted,id),halted);
}
E.tick(state,1,rows);
const done=Q.observe(state,cold,id);
assert.throws(()=>benefit(done));assert.equal(Q.offer(state,done,'alpha').slots,3);
assert.equal(done.spellItems[1].attunedTo,'ally');
assert.equal(Q.observe(state,done,id),done);
console.log('PASS isolated bond adapter, two copies, budget, real wand grants, 599/600 s, four interruptions');
