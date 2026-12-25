'use strict';
// Cold restore, including the old pending choice at the relocated exit.
const assert=require('node:assert/strict');
const {reader,route,play}=require('./open-world-journey.cjs');
const {generation}=require('../campaign/offline/pack/read.cjs');
const {bind}=require('../campaign/offline/sync/engine.cjs');
const M=require('../campaign/offline/sync/phone.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const src=require('../campaign/shared-world/index.cjs').catalog(),node=src.nodes['village-1'],a=src.land.anchors;
const current=reader();
let raw=null,cp,n=0,phone,engine,dm;
const store={read:()=>raw,write:(id,old,next)=>{assert.equal(id,play);assert.equal(old,raw);raw=next}};
function install(reader){
 dm=reader;phone=M.open({dm,generation,store});engine=bind(dm,generation);
}
const commit=q=>cp=phone.commit({play,width:390,operation:(++n).toString(16).padStart(32,'0'),...q});
const s=()=>cp.snapshot.state.play,where=()=>s().members[s().actor].position;
function choose(op,predicate=()=>true,confirm=true){
 const {state,stamp}=engine.inspect(cp),action=dm.scene(state).actions.find(v=>v.op===op&&predicate(v));
 assert(action,'Not offered '+op);
 commit({op:'choose',stamp,choice:action.id,routine:0});
 if(confirm&&s().pending)choose('confirm');
}
function walk(xy){
 for(const q of route(node,where(),node.at(xy)))choose('step',v=>String(v.target)===String(node.at(q)));
}
function cold(){
 const before=raw;
 install(reader());const check=phone.checkpoint(play);
 assert.equal(check.digest,cp.digest);assert.deepEqual(check.snapshot.state,cp.snapshot.state);
 const {queue}=JSON.parse(raw).data;
 assert.equal(phone.status(play).pending,queue.length);
 assert.equal(phone.commit(queue.at(-1).q).digest,check.digest);
 assert.equal(raw,before);
}
const link=id=>v=>dm.linkAnchor(v.target)===id;
let saved,priorCP,queued;
current.withPreviousSurvey(old=>{
 install(old);
 assert.equal(old.surveyVersion,5);
 commit({op:'new',draft:K.party(K.defaults('fighter'),K.defaults('cleric')),seed:7});
 choose('follow');choose('go');choose('go',v=>v.destination==='street');
 walk(a.west);assert.deepEqual(where(),node.at(a.west));
 choose('go',link('leg-1'),false);
 saved=raw;priorCP=cp;
 choose('confirm');queued=JSON.parse(raw).data.queue.at(-1);
 assert.equal(s().members.hero.place,'road-1');
});
install(current);
assert.equal(engine.entry(priorCP,queued.q,queued.after).next.digest,queued.after);
raw=saved;cp=priorCP;cold();cold();
choose('confirm');
assert.equal(cp.digest,queued.after);
choose('go',link('back-leg-1'));
assert.deepEqual(where(),node.at(a.continuation));
assert.equal(s().journey.geography,src.land.revision);
assert(s().history.some(c=>c.survey===6));
cold();
console.log('Prior exit, queued confirmation, repeated cold resume and new landing pass');
walk(a.far);
choose('stay');
const partner=structuredClone(s().members.ally.position);
walk(a.deck);
assert.deepEqual(s().members.ally.position,partner);
const oldClock=s().clock;
choose('illuminate',v=>v.target==='torch',false);
assert(s().pending);cold();cold();
assert.equal(s().clock,oldClock);
choose('confirm');assert.equal(s().members.hero.equipment.torch,9);
assert.deepEqual(s().members.ally.position,partner);
cold();assert.equal(s().members.hero.equipment.torch,9);
console.log('Split party, light, pending choice, exact digest and offline retries pass');
