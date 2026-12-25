'use strict';
const assert=require('node:assert/strict'),{Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const H=require('../campaign/dm-house43.cjs'),sync=require('../campaign/offline/sync/engine.cjs'),pool=require('../campaign/mystic10/n109-pools.cjs');
const dm=H.open(),bind=()=>sync.bind(dm,'1'.repeat(64)),engine=bind();
const base={play:'a'.repeat(32),width:320,operation:'b'.repeat(32)},draft=K.party(K.defaults('mystic'),K.defaults('fighter'));
const create={...base,op:'new',draft,seed:1};
const actor=cp=>engine.inspect(cp).state.play.sheets.hero;
const cp=engine.entry(null,create).next;
assert.equal(actor(cp).resources.psi,4);
const on=engine.entry(cp,{...base,op:'rules',stamp:engine.inspect(cp).stamp,revision:0,values:{triplePsi:true}}).next;
assert.equal(actor(on).resources.psi,12);
const fresh=engine.entry(null,{...create,optionalRules:{v:1,values:{triplePsi:true}}}).next;
assert.equal(actor(fresh).resources.psi,12);
const v=engine.inspect(on),choice=v.view.actions[0].id;
const next=engine.entry(on,{...base,op:'choose',stamp:v.stamp,choice,routine:0}).next;
const copy=JSON.parse(JSON.stringify(next));
assert.equal(sync.bind(H.open(),'1'.repeat(64)).inspect(copy).state.play.sheets.hero.resources.psi,12);
let a=structuredClone(actor(on));a.resources.psi=2;
for(const [i,max] of [12,18,42,51,81].entries()){
 const level=i+1;
 if(i)a=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks},{level:i,queue:[{level,cause:'fixture',actor:'hero'}]});
 const limit=[2,2,3,3,5][i];
 assert.equal(C.profile(a).mystic.maxPsi,max);assert.equal(a.resources.psi,max-10);
 assert.equal(C.profile(a).mystic.limit,limit);
 assert.throws(()=>pool.price(level,max,limit+1,a));assert.equal(pool.price(level,max,limit,a).after,max-limit);
}
console.log('PASS triple psi');
let run=on;
function act(match){
 const v=engine.inspect(run),c=v.view.actions.find(x=>match.test(x.label));
 run=engine.entry(run,{...base,op:'choose',stamp:v.stamp,choice:c.id,routine:0}).next;
}
function toggle(values){
 run=engine.entry(run,{...base,op:'rules',values,revision:run.prefs.revision,stamp:engine.inspect(run).stamp}).next;
}
act(/Exaltation.*Sage.*2 psi/);
if(engine.inspect(run).state.play.pending)act(/confirm/i);
assert.equal(actor(run).resources.psi,10);
toggle({});assert.equal(actor(run).resources.psi,2);
toggle({triplePsi:true});assert.equal(actor(run).resources.psi,10);
