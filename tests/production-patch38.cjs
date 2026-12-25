// Pin both documents. Recovery, player options and story evidence can carry
// forward only when the game changed in the two reviewed modules and labels.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const html=require('./pinned-android-html.cjs');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const old=html('0.37'),current=process.argv.includes('--candidate')?fs.readFileSync('ANDND-Play.html','utf8'):html('0.38');
const parts=old.split('\n;\n');
for(const [prefix,file,hash] of [
  ['// Read-only orthographic model','minimap','8c41d04f2b68ed7ba40e9597b63abec43f854d3f31537f8768aaab85f684bbc3'],
  ['// Procedural cutaway for a loaded floor','square-ui','f4590effcc15a5c64c9f5606bd6273478ade109e4d3d2bf8f81d4e8b08512ef6']
]){
  const match=part=>part.startsWith(prefix);
  a.equal(parts.filter(match).length,1);
  const data=current.split('\n;\n').find(match);
  a(data&&digest(data)===hash);
  parts[parts.findIndex(match)]=data;
  console.log('PASS',file,hash);
}
const updated=parts.join('\n;\n');
a.equal(updated.split('ANDND · 0.37').length-1,2);
a(updated.replaceAll('ANDND · 0.37','ANDND · 0.38')===current);
console.log('PASS all other game bytes match 0.37 except two visible version labels. HTML SHA-256',digest(current));
