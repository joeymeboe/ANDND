'use strict';
// Two different overlap points in the private trigger and feature readers.
const assert=require('node:assert/strict'),{pilot,library:lib}=require('./spell-engine/pilot.cjs');
const {host,record,known}=require('./dm-spell-access.cjs');
const G=require('../campaign/dm-spell-eligibility.cjs'),T=require('../campaign/dm-spell-triggers.cjs');
const F=require('../campaign/dm-spell-funding.cjs'),Timing=require('../game/spell-timing.js');
const X=require('../campaign/dm-spell-access.cjs');
const cold=x=>JSON.parse(JSON.stringify(x));
const sun='subclass-xge-monk-sun-soul',deep='xml-grasping-tentacles';
const whispers='optionalfeature-phb-bewitching-whispers';
const monk=record('hero','monk',6),path='subclass-tce-warlock-fathomless';
monk.policy.books.push('xge');
monk.features={actor:'hero',active:true,verified:true,path:'sun-soul',ki:6,serial:0};
monk.trigger={actor:'hero',enabled:true,verified:true,earned:true,since:6,group:sun,path:sun};
const pact=known('ally','warlock',10,path);
pact.features={actor:'ally',active:true,verified:true,serial:1,used:[whispers],
  learned:[{group:whispers,since:7}],blocked:[]};
pact.trigger={actor:'ally',enabled:true,verified:true,earned:true,since:10,group:deep,path};
let {state:s}=pilot();
Object.assign(s,host({hero:monk,ally:pact}),{sceneStamp:'room',turnNo:1});
const event=(s,actor,kind)=>({actor,revision:s.revision,stamp:s.sceneStamp,kind,turn:s.turnNo,
  reviewed:true,group:s.records[actor].trigger.group,serial:s.triggerLedger?.[actor]?.serial??0});
for(const k of ['hero','ally']){
  s.casters[k]={...X.restore(lib,s,k),components:{canSpeak:true,armorProficient:true,freeHands:1,focusTypes:[],
    items:[{owner:k,id:'pouch',type:'components',quantity:1}]}};
  s=T.issue(lib,s,{...event(s,k,'acquire'),acquired:true});
}
s.turn.actions--;
s.lastAction={actor:'hero',kind:'attack',cost:'action',reviewed:true,completed:true,
  turn:s.turnNo,stamp:s.sceneStamp,revision:s.revision,serial:1};
const fire=t=>G.query(lib,t,'hero','burning-hands').external;
const blocked=cold(s);blocked.units.hero.mayCast=false;
assert.deepEqual(fire(blocked),[]);
const q=fire(s).find(x=>x.offer.rank===2);
assert.equal(q.offer.ki,3);
const spent=T.commit(lib,s,{...event(s,'hero','commit'),effectsReviewed:true,binding:'hand',replace:null},q.offer);
assert.throws(()=>F.recover(spent,{actor:'hero',kind:'short',outcome:'complete'}));
const clear=T.receipt(lib,cold(spent),{...event(spent,'hero','receipt'),outcome:'countered',
  instance:spent.triggerPending.instance,binding:'hand'});
assert.equal(clear.records.hero.features.ki,3);
const before=cold(clear.records.hero);
clear.turn=Timing.next(clear.turn,'ally');clear.turnNo++;
const route=G.query(lib,clear,'ally','evards-black-tentacles').external.find(t=>t.offer.pool==='pact');
const charge=T.commit(lib,clear,{...event(clear,'ally','commit'),effectsReviewed:true,binding:'sea',
  replace:null,takeTemp:true},route.offer);
const paid=T.receipt(lib,charge,{...event(charge,'ally','receipt'),outcome:'countered',
  instance:charge.triggerPending.instance,binding:'sea'});
const rest=(s,id,type,outcome)=>({...event(s,'ally','rest'),id,type,outcome,balance:s.balances.ally.serial,
  authorized:true,completedByHost:true,featureSerial:s.records.ally.features.serial});
const sleeping=T.rest(lib,paid,rest(paid,'quiet','short','begin'));
assert.throws(()=>G.query(lib,sleeping,'ally','compulsion'));
sleeping.clock+=3600;
const renewed=T.rest(lib,sleeping,rest(sleeping,'quiet','short','complete'));
const debt=t=>t.records.ally.features.used;
assert.deepEqual(debt(renewed),[whispers]);
assert.equal(renewed.casters.ally.pools.pact.remaining,2);
const night=T.rest(lib,renewed,rest(renewed,'camp','long','begin'));
night.clock+=28800;
const finish=rest(night,'camp','long','complete');
assert.throws(()=>T.rest(lib,night,{...finish,featureSerial:1}));
const out=T.rest(lib,cold(night),finish);
assert.deepEqual(debt(out),[]);
assert.equal(out.records.ally.features.serial,3);
assert.equal(G.query(lib,out,'ally','compulsion').routes.filter(t=>t.kind==='feature').length,1);
assert.throws(()=>T.rest(lib,out,rest(out,'camp','long','complete')));
assert.deepEqual(out.records.hero,before);
G.pair(lib,cold(out));
console.log(JSON.stringify({edition:lib.edition,ki:[monk.features.ki,out.records.hero.features.ki],
  pact:[paid.casters.ally.pools.pact.remaining,renewed.casters.ally.pools.pact.remaining],
  dailyOutstanding:[debt(renewed).length,debt(out).length],featureSerial:out.records.ally.features.serial,
  staleDenied:true,otherSeatPreserved:true},null,2));
