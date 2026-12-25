'use strict';
// Compare archived public measurements without publishing internal poses,
// checkpoint contents, bookmark identifiers or player data.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function read(tag){
 assert(/^A-(android|browser)-[a-z0-9]+$/.test(tag));
 const dir=path.join(__dirname,'../private/death-house-offline/r2/worker/runs',tag);
 const get=k=>JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
 const run=get('run'),summary=get('journey-summary'),stop=get('stop').trace[0];
 const journey=get('journey').trace;
 assert.equal(run.errors.length,0);
 const proofs=[stop.proof,...journey.map(x=>x.proof)];
 assert.equal(proofs.length,8);
 assert.equal(new Set(proofs).size,8);
 assert(proofs.every(s=>/^[a-f0-9]{64}$/.test(s)));
 const [walk,...doors]=summary.legs;
 assert.equal(doors.length,6);
 const sample={android:run.android,width:run.width,client:run.build,fixtureWorker:run.bundle,
   squares:walk.squares,walkReplies:walk.replies,movingSamples:walk.samples,
   firstMotionMs:walk.firstMoveMs,maxMotionGapMs:walk.maxMotionGapMs,idleInside:walk.idleBetween,
   blankFrames:summary.legs.reduce((n,r)=>n+r.blankFrames,0),stopToControlsMs:summary.stop.stopToControlsMs,
   stopToWorkerMs:Math.round((stop.end-stop.cancelled)*10)/10,
   passageReplies:doors.map(r=>r.replies),approachMs:doors[0].toSendMs,
   doorToControlsMs:doors.map(r=>r.sendToUsableMs),
   maxPassageFrameGapMs:Math.max(...doors.map(r=>r.frameGapMs)),
   crossingPoses:summary.approachSamples,pendingWhileHeld:run.stats.pendingWhileHeld,acks:run.stats.acks};
 let partial;
 if(summary.partial){
   partial=get('partial').trace[0];
   assert.equal(run.resumes,1);
   assert.equal(partial.proof,run.proof);
   assert.equal(partial.target,journey.at(-1).target+1);
   assert.equal(summary.partial.stoppedAfter,1);
   sample.recovered=summary.partial;
 }
 return {run,sample,proofs,partial};
}
const [a,b,old]=process.argv.slice(2).map(read);
assert(a.run.android&&!b.run.android);
assert.equal(a.run.build,b.run.build);
for(const row of [a,b]){
 assert.deepEqual(row.proofs,old.proofs);
 assert.equal(row.run.generation,old.run.generation);
 const s=row.sample;
 assert(row.partial&&s.walkReplies===1&&s.idleInside===0&&s.blankFrames===0&&s.passageReplies.every(n=>n===1));
 assert(s.doorToControlsMs.every(n=>n<=100)&&s.maxMotionGapMs<=1000/30);
}
assert.equal(b.sample.pendingWhileHeld,b.run.revision+1);
assert(b.sample.acks>=b.sample.pendingWhileHeld);
assert(a.sample.crossingPoses>1);
const samePrefix=JSON.stringify(a.partial.points[1])===JSON.stringify(b.partial.points[1]);
if(samePrefix)assert.equal(a.run.proof,b.run.proof);
console.log(JSON.stringify({matchedCheckpoints:a.proofs.length,partialTappedSameFirstSquare:samePrefix,
 sameFixtureWorker:a.run.bundle===b.run.bundle,offline:a.sample,connected:b.sample,reference:old.sample},null,2));
