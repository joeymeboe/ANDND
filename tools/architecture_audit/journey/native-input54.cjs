'use strict';
const fs=require('node:fs'),path=require('node:path');
const {html,worker,desktop,receipt}=require('../../../campaign/offline/release/candidate.cjs').assemble();
const dir=fs.mkdtempSync('/tmp/andnd-native54-');
try{
 const write=(id,b)=>{const p=path.join(dir,id);fs.mkdirSync(path.dirname(p),{mode:0o700,recursive:true});fs.writeFileSync(p,b,{flag:'wx',mode:0o600})};
 write('assets/ANDND-Play.html',html);write('assets/house-worker.js',worker);
 write('assets/ANDND-DIAGNOSTIC','Isolated emulator fixture only');
 for(const [id,b] of desktop)write('isolated/desktop/'+id,b);
 write('inputs.json',JSON.stringify(receipt));
 console.log(dir);
}catch(e){fs.rmSync(dir,{force:true,recursive:true});throw e}
