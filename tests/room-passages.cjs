'use strict';
// Exercise the installed reader and the worker's actual route executor.
// The only storage is a synthetic in-memory phone journal.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const campaign=name=>require('../campaign/'+name+'.cjs');
const travel=require('../game/room-travel.js');
const {digest}=campaign('offline/sync/common');
const play='c'.repeat(32),width=390;
const options={graphics:true,orbit:2,routine:true,rolls:true,magicMap:true,magicBattle:true,recover:null};
const clone=x=>JSON.parse(JSON.stringify(x));
async function checkWalk(app,generation){
 const dm=campaign('dm-house43').open(),engine=campaign('offline/sync/engine').bind(dm,generation);
 const K=campaign('game-runtime').Characters.house43.creator;
 const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
 let cp=engine.entry(null,{op:'new',play,width,seed:2,draft:K.party(elf('paladin'),elf('wizard')),
   operation:'0'.repeat(32)}).next;
 const rooms=campaign('dm-house-sources43').sources().rules.rooms;
 const idFor=name=>dm.scene(engine.inspect(cp).state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name===name).id;
 function seed(choice){
   const {stamp}=engine.inspect(cp);
   cp=engine.entry(cp,{op:'choose',play,width,operation:(cp.revision+1).toString(16).padStart(32,'0'),
     stamp,choice,routine:0}).next;
 }
 for(const name of ['Portico','Foyer','Main hall']){
   seed(idFor(name));
   seed(engine.inspect(cp).view.actions.find(a=>a.verb==='confirm').id);
 }
 const data={play,local:cp,base:null,queue:[],offset:0,part:null,seen:[],reports:[],backups:[],conflict:null};
 const before=JSON.stringify({data,seal:digest(data)});
 let raw=before,writes=0;
 const phone=app.sync({generation,store:{read(p){assert.equal(p,play);return raw},
   write(p,old,text){assert(p===play&&old===raw);raw=text;writes++}}});
 const view=phone.play({op:'resume',play,width},options);
 const choice=idFor('Dining room'),q={op:'choose',play,width,operation:'a'.repeat(32),stamp:view.stamp,choice};
 const route=view.frame.floor.passages.find(p=>p.id===choice);
 assert(route?.path.length,'Expected a legal door with measured landings');
 const src=fs.readFileSync(path.join(__dirname,'../campaign/offline/worker.js'),'utf8');
 const body=src.slice(src.indexOf(' let shown=null;'),src.indexOf(' async function session(m)'));
 const run=vm.compileFunction(body+`
   shown={play:view.play??request.play,width:request.width,view};
   return (change,target,count)=>{
     const clock=ticket();trips.set(1,clock);clock.advance(count,true);
     return walk(request.play,1,target,{q:{...request,...change},options},{});
   };`,['phone','RoomTravel','view','request','options','check'])(phone,travel,view,q,options,assert);
 const target={passage:true},count=route.path.length;
 for(const change of [{width:320},{choice:'absent'},{stamp:'0'.repeat(64)},{play:'f'.repeat(32)}])
   await assert.rejects(run(change,target,count));
 await assert.rejects(run({},{room:'absent',cell:[0,0]},count));
 for(const change of [{extra:1},{choice:'absent'},{width:0}])assert.throws(()=>phone.play({...q,...change},options));
 const stopped=await run({},target,0);
 assert(stopped.stopped&&stopped.stamp===view.stamp&&raw===before&&writes===0);
 const arrival=await run({},target,count);
 const {data:s,seal}=JSON.parse(raw);
 assert.equal(writes,1);
 assert.equal(seal,digest(s));
 assert(s.queue.length>=2&&s.queue.length<=count+1);
 assert.equal(s.queue[0].q.operation,q.operation);
 assert.equal(arrival.trail.length,s.queue.length-1);
 assert.equal(arrival.place,'Dining room');
 // Verify all decisions against the desktop reader, including the hidden
 // confirmation. Only the final authorized landing may have been saved.
 for(const [i,row] of s.queue.entries()){
   if(i===s.queue.length-2)assert.equal(row.q.choice,idFor('Dining room'));
   if(i===s.queue.length-1)assert.equal(row.q.choice,engine.inspect(cp).view.actions.find(a=>a.verb==='confirm').id);
   const result=engine.entry(cp,row.q);
   assert.deepEqual(row,clone(result.row));
   cp=result.next;
   if(i<arrival.trail.length)assert.equal(arrival.trail[i].stamp,engine.inspect(cp).stamp);
 }
 assert.equal(s.local.digest,cp.digest);
 assert.equal(arrival.stamp,engine.inspect(cp).stamp);
 const normal=structuredClone(app.resume(cp,width,options).frame);
 assert.equal(arrival.frame.vector,1);
 // Raster projections add a copy of a pin to displace overlapping
 // numeric badges. Resolve every such copy back to its exact world point.
 const countPoints=arrival.frame.orbit.points.length,matched=new Set();
 for(const [i,portal] of normal.portals.entries()){
   if(portal.point<countPoints)continue;
   const anchor=arrival.frame.portals[i].point;
   assert.deepEqual(normal.orbit.points[portal.point],arrival.frame.orbit.points[anchor]);
   matched.add(portal.point);
   portal.point=anchor;
 }
 assert.equal(normal.orbit.points.length,countPoints+matched.size);
 normal.orbit.points.length=countPoints;
 for(const field of ['floor','orbit','walk','portals','actors'])
   assert(digest(arrival.frame[field]??null)===digest(normal[field]??null),'Different '+field);
 const last=s.queue.at(-1).q;
 assert.equal(phone.play(last,options).stamp,arrival.stamp);
 assert.throws(()=>phone.play({...last,choice:'absent'},options));
 assert(writes===1&&phone.status(play).pending===s.queue.length);
 console.log('PASS one walk, refused requests, zero-prefix Stop, desktop replay, redelivery, projection');
}
async function main(){
 const pack=campaign('offline/pack/index').compile(),box={};
 vm.compileFunction(campaign('offline/runtime/bundle').build(),['globalThis'])(box);
 const app=box.HouseRuntime.install(pack.bytes,pack.manifest);
 try{await checkWalk(app,pack.manifest.generation)}finally{app.close()}
}
main().catch(e=>{console.error('HOLD',e.name,e.stack?.match(/room-passages\.cjs:\d+/g));process.exitCode=1});
