// Two independent processes exchange canonical snapshots and command IDs only.
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs');
const f=fixture(),{dm}=f;
if(process.argv[2]==='--write'){
 const snapshots=[],commands=[];
 function add(a){
   const state=snapshots.at(-1)?.state??f.state;
   const head=dm.head(state),id=a(dm.scene(state).actions).id;
   const next=dm.choose(state,{head,id});
   commands.push(id);snapshots.push({state:next,head:dm.head(next)});
 }
 add(rows=>rows.find(a=>a.op==='step'));
 add(rows=>rows.find(a=>a.target?.id==='exp-exaltation'));
 assert(snapshots.at(-1).state.play.pending);
 add(rows=>rows.find(a=>a.op==='confirm'));
 add(rows=>rows.find(a=>a.op==='switch'));
 process.stdout.write(JSON.stringify({snapshots,commands,initial:dm.head(f.state)}));
}else if(process.argv[2]==='--resume'){
 const {snapshots,commands,initial}=JSON.parse(fs.readFileSync(0,'utf8'));
 assert.equal(initial,dm.head(f.state));assert.equal(snapshots.length,4);assert.equal(commands.length,4);
 let current=f.state;
 for(const [i,{state,head}] of snapshots.entries()){
   const previous=dm.head(current);
   assert.throws(()=>dm.restore(structuredClone(state),previous));
   const restored=dm.restore(state,head);
   const next=dm.choose(current,{id:commands[i],head:previous});
   assert.deepEqual(restored,next);assert.equal(dm.head(next),head);
   assert.throws(()=>dm.choose(restored,{id:commands[i],head:previous}));
   const damaged=structuredClone(state);damaged.play.history[i].id='other';
   assert.throws(()=>dm.restore(damaged,head));
   current=restored;
 }
 assert(snapshots[1].state.play.pending);assert.equal(current.play.actor,'ally');
 assert.equal(current.play.sheets.hero.resources.psi,f.state.play.sheets.hero.resources.psi-1);
 console.log('Independent cold reader matched movement, pending decision, paid confirmation and handoff. Stale retries refused.');
}else throw Error('Pipe node tests/expedition-handoff.cjs --write into node tests/expedition-handoff.cjs --resume');
