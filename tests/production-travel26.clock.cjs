// Combat clock receipts, a synthetic regional fixture and an immutable older
// writer. No installed game, real save, provider or device is used.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {inflateRawSync}=require('node:zlib');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S}=require('../campaign/game-runtime.cjs');
const {memory,engage}=require('../campaign/autoplay-linked.cjs');
const copy=o=>JSON.parse(JSON.stringify(o)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const base=A.read(fs.readFileSync(require.resolve('../evidence/production/06/Post-Road.andnd'),'utf8'));
const linked=require('../campaign/lockhouse-map.json'),single=require('../campaign/square.json');
function fixture(map){
 const d=copy(base);delete d.digest;
 d.campaign='bridge-clock';d.encounter={map,at:d.entry,label:'Explore'};
 const event=(id,at,stop,shut=[])=>({id,at,stop,shut,text:'Notice '+id+'.'});
 d.journey.events=[event('prefix',1,true),event('second',3,true),event('z-last',6,true,['link.1']),
   event('a-first',6,false,['link.1']),event('again',7,true,['link.1']),event('later',12,false)];
 return A.read(A.pack(d));
}
function oldEngine(){
 // Read only the known HTML from the pinned, signed 0.25 ZIP in memory.
 const raw=fs.readFileSync(require.resolve('../ANDND-0.25.apk'));
 a.equal(hash(raw),'5fe683295335ae871f3626b342fce1bc79f307c9cb643deedf3625a7801df6c4');
 const name='assets/ANDND-Play.html',i=raw.indexOf(name)-30;
 a.equal(raw.readUInt32LE(i),0x04034b50);a.equal(raw.readUInt16LE(i+8),8);
 const pos=i+30+name.length+raw.readUInt16LE(i+28);
 const html=inflateRawSync(raw.subarray(pos,pos+raw.readUInt32LE(i+18)),{maxOutputLength:16*1024*1024});
 a.equal(hash(html),'521f0beb1d8daf0dda3f9dcd1dc6a4ab8014839c2519b6e92ad432c1e2d5582f');
 const modules=html.toString('utf8').split('\n;\n');
 const code=[1,2,5,10,11,12,17,18,20,21,33,34,35,36,37,39,40].map(j=>modules[j]).join('\n;\n');
 return vm.runInNewContext(code+'\n;({V:AreaStore,P:AreaPlay,S:Square,A:Area})',
   {TextEncoder},{timeout:3000,contextCodeGeneration:{strings:false,wasm:false}});
}
function start(area,seed=7){
 let play=P.create(area,{play:'a'.repeat(24),seed,rng:2});
 play=P.step(area,play,P.request(area,play,{verb:'inspect',id:'north.watch'}));
 return {play,area,board:S.create(area.encounter.map,seed,'wizard'),draft:''};
}
const commands=s=>s.play.history.filter(e=>e.action.verb==='battleTime');
const expected=b=>b.effects.reduce((n,e)=>n+6*e.round+e.hours*3600,b.battle?6*(b.battle.round-1):0);
function run(initial,oldSeconds=0){
 const disk=memory(),events=initial.area.journey.events;
 let v=V.open(disk);
 v.commit(V.add(v.data,initial,'board'));
 const steps=[];
 const r={disk,steps,get board(){return v.current.board},get slot(){return v.current},
   send(c){
     const prev=v.current;
     const b=S.step(prev.area.encounter.map,prev.board,{...c,revision:prev.board.revision});
     const elapsed=expected(b)-oldSeconds,next=V.advanceBoard(prev,b);
     const seconds=expected(b)-expected(prev.board);
     a.equal(next.play.elapsed,elapsed);
     const due=events.filter(x=>x.at<=elapsed).sort((x,y)=>x.at-y.at||x.id.localeCompare(y.id));
     eq(next.play.scheduled,due.map(({id,at,text})=>({id,at,text})));
     eq(next.play.closures,[...new Set(due.flatMap(x=>x.shut))]);
     a.equal(next.play.trip,null);
     a.equal(commands(next).length,commands(prev).length+Number(seconds>0));
     if(seconds){
       const h=commands(next).at(-1);
       eq(h.action,{verb:'battleTime',clock:1,revision:b.revision});
       a.equal(h.id,'board-time-'+b.revision);
       const repeated=P.request(prev.area,prev.play,h.action,h.id);
       a.equal(P.step(prev.area,next.play,repeated,b),next.play);
       a.throws(()=>v.send(repeated));
     }
     v.commit(V.update(v.data,next,'board'));steps.push(v.current);
   },
   cold(){
     const before=v.current;v=V.open(disk);
     a(!v.recovered);eq(v.current,before);V.inspect(v.current,true);
     const data=[0,1].map(i=>JSON.parse(disk.read(i))).sort((a,b)=>a.generation-b.generation).at(-1);
     a.equal(data.payload.version,4);
   }};
 return r;
}
async function portable(slot){
 const file=await V.backup(slot),again=await V.restore(file,undefined,[slot.area]);
 eq(again,slot);
 const branch=V.fork(again);
 eq(branch.play.scheduled,slot.play.scheduled);eq(branch.play.closures,slot.play.closures);
 a.equal(branch.play.elapsed,slot.play.elapsed);eq(branch.board,slot.board);
}
async function main(){
 const area=fixture(linked),initial=start(area),r=run(initial);
 a(P.options(area,initial.play).some(o=>o.id==='link.1'));
 a.equal(engage(r,{retreat:true}),'withdrawal');r.cold();
 const left=r.slot,withdraw=left.play.elapsed;
 a(withdraw>=6);
 a(!P.options(area,left.play).some(o=>o.id==='link.1'));
 a.throws(()=>P.step(area,left.play,P.request(area,left.play,{verb:'go',id:'link.1'})));
 await portable(left);
 a.equal(engage(r),'victory');r.cold();
 a(r.slot.play.elapsed>withdraw);
 await portable(r.slot);
 const seen=r.slot.play.scheduled.map(e=>e.id);
 eq(seen,['prefix','second','a-first','z-last','again','later']);
 eq(r.slot.play.closures,['link.1']);
 const first=commands(r.slot)[0];
 a.equal(first.line,'Notice prefix. Notice second. Notice a-first. Notice z-last.');
 for(const change of [
   b=>b.play.elapsed++,b=>b.play.battleSeconds++,b=>b.play.scheduled.shift(),
   b=>b.play.closures.splice(0),b=>commands(b)[0].action.clock=2,
   b=>commands(b)[0].action.revision++,b=>b.board.effects[0].round++
 ]){
   const malformed=copy(r.slot);change(malformed);a.throws(()=>V.inspect(malformed,true));
 }
 console.log('PASS linked map withdrawal',withdraw,'s, re-entry and victory',r.slot.play.elapsed,
   's. Multiple stops, tied events, one closure, 7 altered states refused, cold backup and branch.');
 const loss=run(start(fixture(single)));
 a.equal(engage(loss,{wait:true}),'defeat');
 a(loss.slot.play.elapsed>6);loss.cold();await portable(loss.slot);
 const progress=loss.steps.find(x=>x.board.battle&&x.play.elapsed===6);
 a(progress);await portable(progress);
 console.log('PASS single map at 6 s during initiative and',loss.slot.play.elapsed,'s after defeat, with each round charged once.');
 const old=oldEngine();
 a.throws(()=>old.V.open(r.disk),e=>e.newer===true);
 let past=copy(initial);
 for(const command of left.board.history){
   const board=old.S.replayStep(past.area.encounter.map,past.board,copy(command));
   past=copy(old.V.advanceBoard(past,board));
 }
 old.V.inspect(past,true);V.inspect(past,true);
 const disk=memory(),oldDisk=old.V.open(disk);
 oldDisk.commit(old.V.add(oldDisk.data,past,'read'));
 const before=[disk.read(0),disk.read(1)];
 const oldSlot=V.open(disk).current;
 eq(oldSlot,past);eq([disk.read(0),disk.read(1)],before);
 a.equal(oldSlot.play.elapsed,0);a.equal(commands(oldSlot).length,0);
 await portable(oldSlot);
 const continued=run(oldSlot,withdraw);
 a.equal(engage(continued),'victory');continued.cold();await portable(continued.slot);
 a.equal(continued.slot.play.elapsed,r.slot.play.elapsed-withdraw);
 console.log('PASS pinned 0.25 withdrawal restores at 0 s, new fight adds',continued.slot.play.elapsed,
   's only. Vault v4 rejected by older reader, original disk unchanged.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
