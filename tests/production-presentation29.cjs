// The feedback patch must leave the previously signed play, DM and save
// handlers byte-for-byte intact. Confirm the UI files are the ones exercised.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const pinned=require('./pinned-android-html.cjs');
const before=pinned('0.28'),file=process.argv.includes('--signed')?pinned('0.29'):fs.readFileSync('ANDND-Play.html','utf8');
const old=before.split('\n;\n'),next=file.split('\n;\n');
a.equal(old.length,46);a.equal(next.length,old.length);
a.deepEqual(old.flatMap((s,i)=>s===next[i]?[]:[i]),[19,27,32,44,45]);
for(const [index,key] of [[19,'board3d'],[27,'tactics-ui'],[32,'square-ui']]){
 if(!process.argv.includes('--signed'))a(next[index]===fs.readFileSync('game/'+key+'.js','utf8'));
 console.log(key,sha(next[index]));
}
for(const i of [44,45]){
 a.equal((next[i].match(/0\.29/g)||[]).length,1);
 a(old[i]===next[i].replace('0.29','0.28'));
}
const hash=sha(file);
for(const log of ['26/board29','26/focus29','26/touch29','27/light29-release','27/feedback29']){
 const trace=fs.readFileSync('evidence/production/'+log+'.log','utf8');
 a(trace.includes(hash),log+' is for another build');
}
console.log('PASS only three board scripts and two release labels changed. Game, DM and persistence modules match 0.28.');
console.log(process.argv.includes('--signed')?'Signed HTML':'Candidate HTML',hash,'matches all five browser records.');
