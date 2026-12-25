// The staging repair changes Android code only. Compare every HTML byte,
// retaining the existing signed release as the historical reference.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),pin=require('./pinned-android-html.cjs');
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
const old=pin('0.31'),doc=process.argv.includes('--signed')?pin('0.32'):fs.readFileSync('ANDND-Play.html','utf8');
assert.equal(old.length,doc.length);
let count=0;
for(let i=0;i<old.length;i++){
 if(old[i]===doc[i])continue;
 assert.equal(old.slice(i-3,i+1),'0.31');
 assert.equal(doc.slice(i-3,i+1),'0.32');
 count++;
}
assert.equal(count,2);
console.log('PASS 0.31 to 0.32 only two version labels changed in the full offline document.',hash(doc));
const checked=fs.readFileSync('evidence/production/29/stage31.log','utf8').split('\n')[0];
for(const module of ['UpdateStore','InstallerPolicy','UpdateFile']){
 const d=hash(fs.readFileSync('android/src/io/joey/briarwick/'+module+'.java'));
 assert(checked.includes(d));console.log('PASS Android staging test input',module,d);
}
