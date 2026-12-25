'use strict';
const assert=require('node:assert/strict');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const create=()=>require('../campaign/offline/sync/engine.cjs').bind(require('../campaign/dm-house43.cjs').open(),'1'.repeat(64));
const engine=create(),play='a'.repeat(32),width=390;
let i=0;
const run=(cp,input)=>engine.entry(cp,{play,width,operation:(++i).toString(16).padStart(32,'0'),...input}).next;
let cp=run(null,{op:'new',draft:K.party(K.defaults('mystic'),{...K.defaults('pugilist'),name:'Vale'}),seed:42});
function choose(prefix){
 const {view,stamp}=engine.inspect(cp);
 const c=view.actions.find(a=>a.label.startsWith(prefix));
 assert(c,prefix+' '+view.actions.map(a=>a.label.slice(0,18)).join(','));
 cp=run(cp,{op:'choose',choice:c.id,stamp,routine:1});
}
choose('Rest · Short');
choose('Rest recovery');
choose('Rest recovery');
choose('Rest · Long');
assert.equal(create().inspect(structuredClone(cp)).state.play.clock,32400);
console.log('PASS both rest durations and cold resume');
