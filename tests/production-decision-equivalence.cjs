'use strict';
// Compare actual local game consequences. Keep the different input wording,
// history and revision counts available in the underlying saves.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {area:road}=require('./room-layout.cjs');
const ferry=A.read(fs.readFileSync(path.resolve(__dirname,'../game/ferry.json'),'utf8'));
const hash=x=>A.hash(A.canonical(x));
const make=a=>P.create(a,{play:'c'.repeat(24),seed:78,rng:2});
const execute=(a,s,x)=>P.step(a,s,P.request(a,s,x));
function state(a,s){
 const {history,revision,...body}=s;
 return {body,options:P.options(a,s),exits:a.rooms?P.scene(a,s).links:null};
}
function compare(a,s,id){
 const index=P.options(a,s).findIndex(o=>o.id===id);
 assert(index>=0);
 const {label,verb}=P.options(a,s)[index];
 if(verb==='go'&&a.rooms){
   const hits=P.scene(a,s).links.filter(l=>l.label===label);
   assert.equal(hits.length,1);assert.equal(hits[0].id,index);
 }
 const prior=hash(s),begin=state(a,s);
 const question=execute(a,s,{verb:'consult',text:'What can I see?'});
 assert.deepEqual(state(a,question),begin);
 const x={verb,id},reference=execute(a,s,x);
 const committed=reference.pending?execute(a,reference,{verb:'confirm'}):reference;
 const receipt=b=>({state:hash(state(a,b)),audience:b.history.at(-1).audience,
   line:b.history.at(-1).line,actor:b.actor,elapsed:(b.elapsed??b.tick)-(s.elapsed??s.tick)});
 const direct=receipt(committed);
 const routes=[{verb:'consult',text:label},{verb:'consider',text:label,label,n:index}];
 for(const req of routes){
   const cmd=P.request(a,s,req),opened=P.step(a,s,cmd);
   assert.deepEqual(opened.pending?.action,x);
   if(reference.pending)assert.deepEqual(reference.pending,opened.pending);
   assert.deepEqual(state(a,execute(a,opened,{verb:'cancel'})),begin);
   assert.throws(()=>P.step(a,opened,{...cmd,id:'stale'}));
   assert.equal(P.step(a,opened,cmd),opened);
   const restored=V.inspect(structuredClone({area:a,play:opened,board:null,draft:''}),true);
   const confirm=P.request(a,restored.play,{verb:'confirm'}),done=P.step(a,restored.play,confirm);
   assert.deepEqual(receipt(done),direct);
   assert.equal(P.step(a,done,confirm),done);
   assert.equal(hash(s),prior);
 }
 assert.throws(()=>execute(a,s,{...routes[1],label:'Obsolete'}));
 console.log('MATCH',s.actor,verb,'direct, visible suggestion, reviewed option. Consequence SHA-256',hash(direct));
 return committed;
}
for(const alternate of [false,true]){
 const open=a=>alternate?execute(a,make(a),{verb:'switch'}):make(a);
 const traveler=open(road),listener=open(ferry);
 assert(!P.scene(road,traveler).links.some(l=>l.label.includes('bridge')));
 assert.throws(()=>execute(road,traveler,{verb:'go',id:'link.1'}));
 const toLoft=compare(road,traveler,'north.climb');
 compare(road,toLoft,'north.climb');
 const read=execute(road,traveler,{verb:'inspect',id:'north.watch'});
 const crossing=compare(road,read,'link.1');
 assert.equal(crossing.elapsed,60);assert.equal(crossing.trip.left,60);
 const paid=compare(road,traveler,'north.ticket');
 const loft=execute(road,paid,{verb:'go',id:'north.climb'});
 const arrived=compare(road,loft,'link.2');
 assert.equal(arrived.elapsed,45);assert.equal(arrived.owners['north.ticket'],null);
 const told=compare(ferry,listener,'npc.tess');
 const other=alternate?'hero':'ally';
 assert.deepEqual(told.known[other],listener.known[other]);
 compare(ferry,listener,'route.ladder');
}
console.log('PASS both actors, seven comparisons each. Hidden exit refused. Cancellation and questions preserve play state. Replayed confirmation costs nothing.');
