'use strict';
// Exercise the new joins, reusing the r24 single-class comparisons.
const assert=require('node:assert/strict');
const G=require('../campaign/dm-spell-eligibility.cjs'),X=require('../campaign/dm-spell-access.cjs');
const T=require('../campaign/dm-spell-triggers.cjs'),S=require('../campaign/dm-spell-storing.cjs');
const O=require('../campaign/dm-spell-objects.cjs'),R=require('../campaign/dm-spell-rights.cjs');
const {record,host,cleric}=require('./dm-spell-access.cjs');
const {draw}=require('./dm-spell-eligibility.cjs'),{pick}=require('./dm-spell-learning.cjs');
const K=require('../campaign/dm-spell-learning.cjs');
const {library:lib,pilot}=require('./spell-engine/pilot.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const path='subclass-tce-warlock-fathomless',group='xml-grasping-tentacles',spell='evards-black-tentacles';
const r=record('hero','warlock',10,path);
r.steps=[];
while(r.steps.length<r.policy.level)r.steps.push(pick(K.options(lib,r.policy,r.steps)));
r.trigger={actor:'hero',group,path,since:10,enabled:true,verified:true,earned:true};
const {state:s}=pilot();
Object.assign(s,host({hero:r,ally:cleric('ally')}),{sceneStamp:'joined',turnNo:1,areas:{},walls:{}});
for(const k of ['hero','ally']){
  const components={armorProficient:true,canSpeak:true,freeHands:1,focusTypes:[],items:[
    {id:'pouch',owner:k,type:'components',quantity:1}]};
  s.casters[k]={...X.restore(lib,s,k),components};
}
assert.equal(G.query(lib,s,'hero',spell).routes.length,0);
const ready=T.issue(lib,s,{actor:'hero',group,revision:s.revision,stamp:s.sceneStamp,reviewed:true,
  turn:s.turnNo,serial:0,kind:'acquire',acquired:true});
const before=cold(ready),pair=G.pair(lib,ready),q=G.query(lib,ready,'hero',spell);
assert.equal(q.routes.length,0);
assert.deepEqual(q.external.map(t=>[t.kind,t.offer.rank,t.offer.pool]),[['trigger',4,null],['trigger',5,'pact']]);
assert(q.external.every(t=>t.offer.protectDamage&&t.offer.temp===10));
assert.equal(G.resolve(lib,cold(ready),'hero',spell,cold(q.external[1])).channel,'trigger');
assert.throws(()=>G.resolve(lib,{...ready,revision:ready.revision+1},'hero',spell,q.external[1]));
assert.throws(()=>G.resolve(lib,ready,'ally',spell,q.external[1]));
assert.deepEqual(pair.hero,X.restore(lib,ready,'hero'));assert.deepEqual(ready,before);
const cards=draw('hero',3,2);
const split={revision:1,records:{ally:s.records.ally},balances:{ally:s.balances.ally},cardSheets:{hero:cards.sheet}};
assert.equal(G.pair(lib,split).hero.channel,'card');
const opts=G.query(lib,split,'hero','misty-step');
const card=opts.external.find(t=>t.offer.card===cards.card);
const {offer}=G.resolve(lib,split,'hero','misty-step',card);
split.cardSheets.hero=O.playCard(lib,require('../campaign/game-runtime.cjs'),cards.sheet,1,offer);
assert.throws(()=>G.resolve(lib,split,'hero','misty-step',card));
assert.equal(G.query(lib,split,'hero','fireball').external.length,0);
assert.throws(()=>G.pair(lib,{...split,records:s.records}));
const store=cold(ready);
store.turn=require('../game/spell-timing.js').next(store.turn,'ally');
store.spellItems=[{instance:'test',group:S.ring,holder:'ally',verified:true,sourceAllowed:true,
  propertiesActive:true,serial:0,quantity:1,stored:[],worn:true,attunedTo:'ally',attunementVerified:true}];
const slot=G.query(lib,store,'ally','cure-wounds').routes[0];
assert.equal(G.resolve(lib,store,'ally','cure-wounds',slot).channel,'reader');
const charged=S.deposit(lib,store,{kind:'deposit',reviewed:true,revision:store.revision,stamp:store.sceneStamp,
  actor:'ally',id:'cure-wounds',provider:'class',mode:'slot',rank:1,touch:true,uninterrupted:true,instance:'test'});
charged.balances.ally=R.record(charged.balances.ally,charged.casters.ally,charged.balances.ally.serial);
const joined=G.query(lib,charged,'ally','cure-wounds');
assert.equal(joined.routes.length,1);assert.equal(joined.routes[0].count,slot.count-1);
assert.equal(G.resolve(lib,charged,'ally','cure-wounds',joined.external[0]).channel,'ring');
charged.spellItems[0].worn=false;
assert.throws(()=>G.resolve(lib,charged,'ally','cure-wounds',joined.external[0]));
assert.equal(G.query(lib,charged,'ally','cure-wounds').routes.length,1);
console.log(JSON.stringify({edition:lib.edition,revision:57,trigger:q.external.map(t=>[t.offer.rank,t.offer.pool]),
  card:{id:offer.id,rank:offer.rank},ring:{instance:joined.external[0].offer.instance,
  before:slot.count,after:joined.routes[0].count,stored:joined.external[0].offer.uses}},null,2));
