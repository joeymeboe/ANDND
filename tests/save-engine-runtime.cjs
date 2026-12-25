'use strict';
// Disposable three-cell campaign. Compare the actual worker factories with
// the independent desktop reader, including a confirmed random spell.
const assert=require('node:assert/strict'),vm=require('node:vm');
const {fixture,table,reference,generation,play}=require('./offline-runtime.cjs');
const {commands,heads,views}=reference(true),files=table();
const limit=require('../campaign/game-runtime.cjs').Area.maxHistory;
assert.equal(require('../game/area.js').maxHistory,6000);
assert(limit>6001&&1+limit*(JSON.stringify({id:'0'.repeat(64)}).length+1)<=64*1024*1024);
const script=fixture(sources=>{
 // Exercise real log side tables on synthetic switches: one event-only
 // turn, one suppressed row without a replacement, then blank turns.
 const rules='campaign/game-runtime.cjs';
 sources.set(rules,sources.get(rules)+'\n;globalThis.fixtureLimit=module.exports.Area.maxHistory;');
 const reader='campaign/dm-house43.cjs';
 sources.set(reader,sources.get(reader).replace("else if(c.op==='switch'){",`
 else if(c.op==='switch'){
   const feedback=require('./combat-feedback.cjs');
   if(s.revision===1)feedback.turn(rows,['hero'],1,'Test');
   if(s.revision===2){
     rows.push({kind:'repeat',cause:'test',target:'hero',line:'Suppressed',audience:['hero']});
     feedback.skip(rows.at(-1));
   }`));
 for(const [id,match,count] of [
  ['dm-house43','const state=psiState(restore(saved,input.head)','choices'],
  ['session-effects43','const work=empty();','rebuilds'],
  ['offline/sync/phone','const {data,seal}=JSON.parse(raw);','seals']
 ]){
   const key='campaign/'+id+'.cjs',source=sources.get(key);
   assert(source.includes(match));
   sources.set(key,source.replace(match,'counts.'+count+'++;'+match));
 }
});
const copy=value=>JSON.parse(JSON.stringify(value));
const flags={rolls:true,graphics:true,orbit:2};
function open(raw=null,point,recover){
 const counts={choices:0,rebuilds:0,seals:0};
 const ctx=vm.createContext({counts,TextEncoder,TextDecoder,atob,btoa,crypto:globalThis.crypto,generation,files:JSON.stringify(files)});
 vm.runInContext('globalThis.structuredClone=x=>x===undefined?x:JSON.parse(JSON.stringify(x));'+script,ctx);
 const local=x=>vm.runInContext('JSON.parse('+JSON.stringify(JSON.stringify(x))+')',ctx);
 const app=vm.runInContext('HouseRuntime.open({read:k=>JSON.parse(files)[k],generation})',ctx);
 assert.equal(ctx.fixtureLimit,limit);
 const phone=app.sync({generation,store:{read:()=>raw,write(k,prior,next){assert.equal(prior,raw);raw=next}}});
 const prime=value=>app.prime(play,local(value),{recover});
 if(point)assert.equal(prime(point),point.links.at(-1)[0]);
 function send(i,receipt){
   const q=local(typeof i==='object'?i:commands[i]);
   if(i===0)return copy(app.resume(phone.commit({...q,seed:11,operation:'a'.repeat(32)}),q.width,flags));
   return copy(phone.play(q,{...flags,recover:receipt}));
 }
 return {app,phone,counts,send,prime,get raw(){return raw},set raw(v){raw=v},
   capture:()=>copy(app.capture(play,raw))};
}
const start=open(),saves=[],points=[];
for(let i=0;i<=3;i++){
 assert.deepEqual(start.send(i),views[i]);
 saves.push(start.raw);
 points.push(start.capture());
 assert.equal(start.app.captureHead(play,start.raw),heads[i]);
 assert(start.app.hasHead(play,heads[i]));
}
const op=commands[3].operation;
const current=open(saves[3],points[3],op);
assert.deepEqual(current.send(4,op),views[4]);
assert(current.phone.status(play).ready);
assert.deepEqual(current.counts,{choices:0,rebuilds:0,seals:1});
assert(!current.send(4,'e'.repeat(32)).rollResult);
assert(!current.send(4).rollResult);
assert.equal(current.raw,saves[3]);
assert.deepEqual(current.capture(),points[3]);
current.raw=current.raw.replace('"seal":"','"seal":"a');
assert.throws(()=>current.send(4));
// Even a valid outer digest cannot replace the trusted ledger and chain.
const altered=JSON.parse(saves[3]),{digest}=require('../campaign/offline/sync/common.cjs');
const {digest:previous,...core}=altered.data.local;
core.snapshot.effects.chain='0'.repeat(64);
altered.data.local.digest=digest(core);
assert.notEqual(altered.data.local.digest,previous);
altered.seal=digest(altered.data);
current.raw=JSON.stringify(altered);
assert.throws(()=>current.send(4));
const pending=open(saves[2],points[2]);
assert(views[2].rollPrompt);
assert.deepEqual(pending.send(4),open(saves[2]).send(4));
assert.deepEqual(pending.send(3),views[3]);
assert.equal(pending.raw,saves[3]);
assert.deepEqual(pending.counts,{choices:1,rebuilds:0,seals:2});
const tail=open(saves[3],points[2],op);
assert.deepEqual(tail.send(4,op),views[4]);
assert.deepEqual(tail.counts,{choices:1,rebuilds:0,seals:1});
const legacy=({state,links})=>({state,links});
const prior=open(saves[1],legacy(points[1]));
assert.deepEqual(prior.send(4),views[1]);
assert.equal(prior.counts.choices,0);
assert(prior.capture().ledger);
const replay=open(saves[3],null,op);
assert.throws(()=>replay.prime(legacy(points[3])));
assert.throws(()=>replay.prime({...points[3],links:[]}));
assert.deepEqual(replay.send(4,op),views[4]);
assert.deepEqual(replay.counts,{choices:3,rebuilds:1,seals:1});
assert.throws(()=>open(saves[2],legacy(points[2])));
const switches=open(saves[1],points[1]);
let v=switches.send(4);
function swap(index,view){
 return {play,width:390,stamp:view.stamp,choice:view.actions.find(a=>a.verb==='switch').id,
   operation:index.toString(16).padStart(32,'0'),op:'choose'};
}
for(let i=20;i<32;i++)v=switches.send(swap(i,v));
const cold=open(switches.raw),full=cold.send(4);
assert(full.gameLog.some(group=>group.rows.some(row=>row.line?.includes('Test to act'))));
assert(!JSON.stringify(full.gameLog).includes('Suppressed'));
const exact=open(switches.raw,switches.capture());
assert.deepEqual(exact.send(4),full);
assert.deepEqual(exact.counts,{choices:0,rebuilds:0,seals:1});
const upgraded=open(switches.raw,prior.capture());
assert.deepEqual(upgraded.send(4),full);
assert.deepEqual(upgraded.counts,{choices:12,rebuilds:0,seals:1});
const long=open(switches.raw,points[1]);
assert.deepEqual(long.send(4),full);
assert.deepEqual(long.counts,{choices:12,rebuilds:0,seals:1});
const next=swap(32,full);
assert.deepEqual(long.send(next),exact.send(next));
assert.equal(long.raw,exact.raw);
cold.send(next);
assert.equal(long.raw,cold.raw);
console.log(JSON.stringify({parity:true,longSuffix:12,combatLog:true,exact:'0 choices, 0 rebuilds, 1 seal',suffix:tail.counts,recovery:replay.counts}));
