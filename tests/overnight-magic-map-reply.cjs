'use strict';
// Compare the actual exported serializer to its optional extension. No
// server, pairing, disk journal, real play or provider is started.
const assert=require('node:assert/strict');
const {playReply}=require('../campaign/session-zero44.cjs');
const bridge=require('../campaign/magic-map-reply.cjs');
const {read}=require('../campaign/magic-map.cjs');
const {zeroTier}=require('../campaign/reply-limits.cjs');
const {peer,personal}=require('./overnight-magic-map-fixtures.cjs');
const reply=bridge.wrap(playReply),id='c'.repeat(32);
const cmd={op:'resume',play:'b'.repeat(32),width:320};
const {magicMap,...v1}=peer;
const q={...cmd,...v1,stride:1};
const x=personal('hero','ally');
let calls=0;
const service={handle(command,magic,camera,limits,stride){
  assert.equal(this,service);
  assert.deepEqual(command,cmd);assert.equal(magic,true);assert.equal(camera,2);
  assert.equal(stride,true);assert.equal(limits,zeroTier);calls++;
  bridge.observe(x.v,x.state,x.before,x.dm);
  return {...x.v};
}};
const original=playReply(service,id,q);
assert.equal(original,reply(service,id,q));
assert.equal(original,reply(service,id,{...q,magicMap:{v:1,items:[{}]}}));
assert.equal(calls,3);
assert.deepEqual(bridge.negotiate(peer),{magicMap:1});
const decoded=JSON.parse(reply(service,id,{...q,magicMap}));
assert.equal(calls,4);
assert.deepEqual(read(decoded.view).items.map(x=>x.actor),[1]);
delete decoded.view.magicMap;
assert.equal(JSON.stringify(decoded),original);
assert.throws(()=>reply({handle(){
  bridge.observe(x.v,x.state,x.before,x.dm);
  throw Error('Refused');
}},id,{...q,magicMap}),/Refused/);
assert.equal(reply({handle:()=>x.v},id,{...q,magicMap}),original);
assert.equal(reply({handle:()=>({stepReceipt:{}})},id,{...q,magicMap}),
  playReply({handle:()=>({stepReceipt:{}})},id,q));
console.log('PASS unchanged command and legacy bytes, single dispatch, personal receipt, rejection isolation, stride fallback');
