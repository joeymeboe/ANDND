'use strict';
const fs=require('node:fs'),path=require('node:path');
// Data validation stays on the canonical compiler. There is no test gameplay VM.
const {Area,Square}=require('../campaign/game-runtime.cjs');
const modules={Area,Square};
const area=modules.Area.read(fs.readFileSync(path.resolve(__dirname,'../game/ferry.json'),'utf8'));
function disk(){
 const rows=['',''];
 return {rows,read:i=>rows[i],write(i,before,text){
   if(rows.some((t,n)=>t!==before[n]))return false;
   rows[i]=text;return true;
 }};
}
module.exports={...modules,area,disk};

// Missing historical adapters must fail at import, including inside tests
// whose first expected outcome is an exception from a malformed save.
for(const name of ['AreaPlay','AreaStore','AreaDM','DMTactics']){
 Object.defineProperty(module.exports,name,{get(){throw Error('Retired fixture dependency: '+name)}});
}
