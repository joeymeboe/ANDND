// Check the public model catalog and input geometry without a GPU or source books.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=read('game/scene.bin'),scene=JSON.parse(read('game/scene.json'));
const expected=['ground','ground-south','props','house-bakery','gate-north','gate-south','hero','baker','wolf'];
for(let i=1;i<=7;i++)expected.push('house-'+i);
for(const dir of ['east','west'])for(const y of ['north','center','south'])expected.push('trees-'+dir+'-'+y);
assert.deepEqual(scene.meshes.map(m=>m.name).sort(),expected.sort());
let start=0;
for(const m of scene.meshes){
 assert.equal(m.first,start);
 assert(Number.isInteger(m.count)&&m.count>0&&m.count%3===0);
 const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(let i=start;i<start+m.count;i++){
   for(let k=0;k<3;k++){
     const n=bytes.readFloatLE(16*i+4*k);
     assert(Number.isFinite(n));bounds[k]=Math.min(bounds[k],n);bounds[k+3]=Math.max(bounds[k+3],n);
   }
 }
 assert(bounds.every((x,i)=>Math.abs(x-m.bounds[i])<0.0001));
 if(['hero','wolf','baker'].includes(m.name)){
   assert(Math.abs(bounds[2])<0.0001);
   assert(bounds[0]<0&&bounds[3]>0&&bounds[1]<0&&bounds[4]>0);
 }
 console.log(m.name,m.count/3,'triangles, bounds in metres',bounds.map(x=>x.toFixed(4)).join(' '));
 start+=m.count;
}
assert.equal(start*16,bytes.length);
assert.match(read('game/Cinzel-OFL.txt').toString(),/SIL Open Font License, Version 1.1/);
for(const file of ['art/actors.py','art/street.py','game/export.py','game/scene.bin','game/scene.json','game/renderer.js',
 'game/board3d.js','game/square-ui.js','game/area-art.js','game/Cinzel.ttf','game/Cinzel-OFL.txt',
 ...['talk-p','talk-l','walk-p','hero','wolf'].map(n=>'views/'+n+'.png')])console.log(sha(read(file)),file);
console.log('PASS',expected.length,'meshes,',start/3,'triangles, all offsets and bounds, grounded origins and required source inputs.');
