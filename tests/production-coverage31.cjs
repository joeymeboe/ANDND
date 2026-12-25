// Reassemble just #27 over the signed 0.30 document. Other teams may
// independently change unrelated modules. This is a staged scope audit.
'use strict';
const fs=require('node:fs'),a=require('node:assert/strict'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const evidence=name=>read('evidence/production/27/'+name);
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const old=require('./pinned-android-html.cjs')('0.30').split('\n;\n');
const seal=evidence('sources31.log'),stage=old.slice();
const modules=['renderer','board3d','square-ui','area-ui','area-art'],indices=[6,19,32,44,42];
// Isolate the focus handlers from concurrent save changes. Remove only
// the later path and renderer adjustments to replay earlier stages in memory.
function replay(input,patch,reverse=false){
 const changes=patch.split(/^@@ .+ @@.*\n/m).slice(1);
 a(changes.length);
 for(const part of changes){
   const lines=part.split('\n');
   const side=sign=>lines.filter(line=>line[0]===sign||line[0]===' ').map(line=>line.slice(1)+'\n').join('');
   const from=side(reverse?'+':'-'),to=side(reverse?'-':'+');
   a(from&&to&&input.split(from).length===2);
   input=input.replace(from,()=>to);
 }
 return input;
}
for(const [i,name] of modules.entries()){
 const file='game/'+name+'.js',index=indices[i],now=read(file);
 const source=name==='board3d'?replay(now,read('evidence/production/26/markers31.patch'),true):
   name==='renderer'?replay(replay(now,read('evidence/production/29/getter31.patch'),true),
     read('evidence/production/29/compact31.patch'),true):
   name==='area-ui'?replay(old[index].replace('0.30','__AREA_VERSION__'),evidence('focus31.patch')):now;
 a(seal.includes(hash(source)+'  '+file));
 stage[index]=source.replace('__AREA_VERSION__','0.30');
 a(stage[index]!==old[index]);
 console.log(file,Buffer.byteLength(stage[index]),'bytes · change',Buffer.byteLength(stage[index])-Buffer.byteLength(old[index]));
 if(name==='area-ui'){
    const previous=hash(stage.join('\n;\n'));
    for(const proof of ['flight31.log','light31.log'])a(evidence(proof).includes(previous));
    console.log('PASS staged visual tests',previous);
 }
}
const current=hash(stage.join('\n;\n'));
for(const proof of ['focus31.log','mix31.log'])a(evidence(proof).includes(current));
a(evidence('mix31.log').includes(hash(fs.readFileSync(path.resolve(__dirname,'../evidence/production/27/mix31.wav')))));
console.log('PASS staged final audio and focus tests',current,'· five view modules, same visual sources and unchanged rules');
stage[indices[1]]=read('game/board3d.js');
const final=hash(stage.join('\n;\n'));
for(const proof of ['markers31.log','silent31.log','inputs31.log'])a(read('evidence/production/26/'+proof).includes(final));
console.log('PASS #26 overlay, grayscale and input checks',final);
const values=JSON.parse(evidence('light31.json')).frames;
const upper=Math.max(...values.map(x=>x.triangles));
console.log('Largest sampled shell',upper,'triangles,',upper*3*7*4,'bytes. Two 16-second loops and seven cues, 16 kHz mono float,',(32*16000+7*10240)*4,'bytes before graph overhead.');
if(process.argv[2]){
 const input=fs.readFileSync(process.argv[2],'utf8');
 const version=read('android/AndroidManifest.xml').match(/android:versionName="([0-9.]+)"/)[1];
 for(const name of modules)a(input.includes(read('game/'+name+'.js').replace('__AREA_VERSION__',version)),name+' drift');
 console.log('PASS all five presentation modules included in document',hash(input));
}
