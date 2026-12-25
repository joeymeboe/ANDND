// Compare the delivered movement code against the tested staging build,
// without keeping a second copy or executing any packaged code.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict');
const pinned=require('./pinned-android-html.cjs');
const hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const old=pinned('0.29').split('\n;\n');
const signed=process.argv.includes('--signed');
const html=signed?pinned('0.30'):fs.readFileSync('ANDND-Play.html','utf8');
const updated=html.split('\n;\n');
a.equal(updated.length,old.length);
a.deepEqual(old.flatMap((v,i)=>v===updated[i]?[]:[i]),[6,19,44,45]);
for(const [i,key] of [[6,'renderer'],[19,'board3d']]){
 if(!signed)a(updated[i]===fs.readFileSync('game/'+key+'.js','utf8'));
 console.log(key,hash(updated[i]));
}
const candidate=fs.readFileSync('evidence/production/31/candidate30.log','utf8');
a(candidate.includes('Game SHA-256 '+hash(html)));
for(const i of [44,45]){
 a.equal((updated[i].match(/0\.30/g)||[]).length,1);
 a(old[i]===updated[i].replace('0.30','0.29'));
 updated[i]=old[i];
}
const tested=hash(updated.join('\n;\n'));
const stride=fs.readFileSync('evidence/production/27/stride30.log','utf8');
a(stride.includes('candidate HTML SHA-256 '+tested));
a(stride.includes('PASS identical paths, poses at shared timestamps and final square pairs.'));
console.log('PASS stage',tested,'identical apart from two version labels.');
console.log('PASS',signed?'signed':'candidate',hash(html),'retains the 0.29 rules, campaign, DM, storage and input handlers.');
