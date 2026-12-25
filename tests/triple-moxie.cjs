'use strict';
const assert=require('node:assert/strict'),{Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const H=require('../campaign/dm-house43.cjs'),sync=require('../campaign/offline/sync/engine.cjs');
const dm=H.open(),bind=()=>sync.bind(dm,'1'.repeat(64)),engine=bind();
const base={play:'a'.repeat(32),width:320,operation:'b'.repeat(32)},draft=K.party(K.defaults('pugilist'),K.defaults('mystic'));
const create={...base,op:'new',draft,seed:1};
const actor=cp=>engine.inspect(cp).state.play.sheets.hero;
const cp=engine.entry(null,create).next;
const values={tripleMoxie:true,triplePsi:true};
const on=engine.entry(cp,{...base,op:'rules',stamp:engine.inspect(cp).stamp,revision:0,values}).next;
assert.equal(engine.inspect(on).state.play.sheets.ally.resources.psi,12);
const v=engine.inspect(on),next=engine.entry(on,{...base,op:'choose',stamp:v.stamp,choice:v.view.actions[0].id,routine:0}).next;
assert(sync.bind(H.open(),'1'.repeat(64)).inspect(JSON.parse(JSON.stringify(next))).state.play.sheets.hero.tripleMoxie);
let a=structuredClone(actor(engine.entry(null,{...create,optionalRules:{v:1,values}}).next));
for(const [i,max] of [0,6,6,9,9].entries()){
 const level=i+1;
 if(i)a=C.growth.apply(a,{level,picks:C.house43.level(a,level).picks},{level:i,queue:[{level,cause:'fixture',actor:'hero'}]});
 assert.equal(C.profile(a).resourceLimits.moxie?.max??0,max);
 assert.equal(a.resources.moxie??0,max-Number(level>2));
 if(level===2)a.resources.moxie--;
}
assert.equal(C.shortRest(a).resources.moxie,9);
console.log('PASS Moxie');
