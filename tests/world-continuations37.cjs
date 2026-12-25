// Desktop only. Reconcile the introduction's four writer continuations with
// the separately reviewed discovery indices. No campaign output or live slot.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixture,branch}=require('./intro-loop36.cjs');
const {AreaStore:V,Square:S}=require('../campaign/game-runtime.cjs');
const {tag}=require('./production-source/route-matrix.cjs');
const {bind}=require('../campaign/room-discovery35.cjs');

function main(){
 const read=name=>{
   const file=path.resolve(__dirname,'../private/campaigns',name),s=fs.lstatSync(file);
   a(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&!(s.mode&0o077)&&s.nlink===1&&fs.realpathSync(file)===file);
   return fs.readFileSync(file,'utf8');
 };
 const files=['production-maps/intro.andnd','production-source/optical-v1/connection-join35.json',
              'production-source/optical-v1/intro-reference34.json','production-maps/31/intro-geometry35.json'].map(read);
 const prior=fs.readFileSync(path.join(__dirname,'../evidence/production/16/intro36.log'),'utf8');
 const f=fixture();a(prior.includes(f.basis));let head;
 const reviewer=bind('editor',...files,()=>head);
 let observed=0,paused=0,returns=0,stopped=0,denied=0,stale=0;
 function refuse(fn){a.throws(fn);denied++}
 function select(slot,mode){
   head={slot,mode,actor:slot.play.actor,head:tag(slot)};
   const view=reviewer.capture();
   a.equal(view.chart,null);a.deepEqual(view.permissions,[]);
   a.equal(view.paused,mode==='board'||!!(slot.play.pending||slot.play.ending||V.readerLocked(slot)));
   if(view.paused)a.deepEqual(view.movements,[]);
   a.equal(tag(slot),head.head);
   return view;
 }
 for(const [i,start] of f.starts.entries()){
   a(prior.includes('opening '+(i+1)+' entry '+tag(start)));
   for(const fight of [true,false]){
     const snapshots=[];
     const result=branch(f,start,fight,slot=>snapshots.push(slot));
     a.equal(snapshots.length,fight?8:4);
     a(prior.split('\n')[1+i].includes((fight?'combat ':'alternate ')+result.result));
     const initial=select(snapshots[0],'read');
     a(initial.movements.length);
     for(const [j,slot] of snapshots.entries()){
       const mode=fight&&j>0&&j<4?'board':'read';
       const view=select(slot,mode);
       observed++;paused+=Number(view.paused);
       if(j){
         refuse(()=>reviewer.recheck(initial,initial.movements[0]));stale++;
       }
       if(fight&&j===1){
         a(slot.board.walk);
         const halted=S.step(slot.area.encounter.map,slot.board,{...f.moves[1],revision:slot.board.revision});
         a(!halted.walk&&!halted.arrivals);
         const stoppedSlot=V.advanceBoard(slot,halted);
         a(!V.readerLocked(stoppedSlot));a(select(stoppedSlot,'board').paused);
         stopped++;
         refuse(()=>select(stoppedSlot,undefined));refuse(()=>select(stoppedSlot,'other'));
       }
       if(fight&&j===4){
         a(slot.board&&!view.paused&&view.movements.length);
         const quiet=select(slot,'board');
         a.notEqual(quiet.scope,view.scope);
         refuse(()=>reviewer.recheck(view,view.movements[0]));
         const restored=select(structuredClone(slot),'read');
         a.deepEqual(restored,view);
         const decision=reviewer.recheck(view,view.movements[0]);
         a.equal(decision.chart,null);a.deepEqual(decision.permissions,[]);returns++;
       }
     }
   }
 }
 a.deepEqual([observed,paused,stopped,returns,stale],[24,18,2,2,20]);
 console.log('PASS two openings and four recorded endings •',observed,'cold checkpoints •',paused,'paused •',stopped,'extra stopped boards');
 console.log('PASS',returns,'same-slot panel returns •',denied,'refusals including',stale,'stale selections');
 console.log('HOLD chart null throughout. No visibility, placement, travel, cost or production writer grant.');
}
try{main()}catch(e){
 const refs=String(e.stack).split('\n').flatMap(s=>s.match(/(?:room-discovery35|world-continuations37|dm-discovery|intro-loop36)\.cjs:\d+/g)||[]);
 console.error('HALT private continuation comparison',e.name,refs.slice(0,6).join(' '));process.exitCode=1;
}
