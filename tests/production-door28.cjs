// Prove the final build contains only the two reviewed DM changes and the two
// local version labels. Any drift from the tested 0.27 engine is a failure.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const pinned=require('./pinned-android-html.cjs');
const before=pinned('0.27'),file=process.argv.includes('--candidate')?fs.readFileSync('ANDND-Play.html','utf8'):pinned('0.28');
const old=before.split('\n;\n'),next=file.split('\n;\n');
const evidence=fs.readFileSync('evidence/production/10/furnished-ui.log','utf8');
a.equal(old.length,46);a.equal(next.length,old.length);
const changed=old.flatMap((s,i)=>s===next[i]?[]:[i]);
a.deepEqual(changed,[37,38,44,45]);
for(const [index,key] of [[37,'dm-tactics'],[38,'dm-tactics-ui']]){
 a(evidence.includes(key+' '+sha(next[index])));
 old[index]=next[index];
}
a(evidence.includes('Isolated HTML '+sha(old.join('\n;\n')))||evidence.includes('isolated HTML '+sha(old.join('\n;\n'))));
for(const i of [44,45]){
 a.equal((next[i].match(/0\.28/g)||[]).length,1);
 a(old[i]===next[i].replace('0.28','0.27'));
}
console.log('Candidate HTML SHA-256',sha(file));
console.log('PASS 0.27 → 0.28 only two blocked-passage scripts and two version labels changed. The tested portrait/landscape patch matches byte for byte.');
if(process.argv.includes('--signed')){
 a(pinned('0.28')===file&&fs.readFileSync('evidence/production/31/candidate28.log','utf8').includes('Game SHA-256 '+sha(file)));
 console.log('PASS signed 0.28 embedded game equals the verified candidate.');
}
