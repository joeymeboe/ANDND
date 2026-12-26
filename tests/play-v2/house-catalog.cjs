'use strict';
// Reuse a recorded inventory only for the exact runtime and pack. Running
// the read-only comparator never starts gameplay or refreshes the catalog.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const work=path.resolve(__dirname,'../../private/house-parity-v2');
function matches(raw,a){
 const r=JSON.parse(raw.toString().trim().split('\n').at(-1));
 return r.runtime===a.runtime&&r.generation===a.generation&&r.schema===1;
}
function lookup(a,generate=false){
 for(const key of ['runtime','generation'])A(/^[0-9a-f]{64}$/.test(a[key]));
 const name='catalog-'+a.runtime+'-'+a.generation+'.log';
 for(const id of [name,'catalog.log']){
  const file=path.join(work,id);
  if(!fs.existsSync(file))continue;
  A.equal(fs.realpathSync(file),file);
  const raw=fs.readFileSync(file);
  if(matches(raw,a))return raw;
 }
 if(!generate)return null;
 const raw=execFileSync(process.execPath,['--no-warnings',path.join(__dirname,'../house42-catalog.cjs'),'--frame-index'],
   {cwd:path.resolve(__dirname,'../..'),maxBuffer:4<<20});
 A(matches(raw,a),'missing matching inventory for selected fixture');
 fs.writeFileSync(path.join(work,name),raw,{flag:'wx',mode:0o600});
 return raw;
}
module.exports={lookup};
