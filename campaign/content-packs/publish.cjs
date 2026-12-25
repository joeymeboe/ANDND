'use strict';
// Offline operator tool. No import path from the phone or the pack itself.
// Run in the project checkout, with a separately reviewed owner policy.
const fs=require('node:fs'),path=require('node:path');
const {Area:A}=require('../game-runtime.cjs');
const {ownerOnly}=require('../session-journal40.cjs');
const {open}=require('./transfer.cjs');
function take(name,limit){
 const file=path.resolve(name);
 if(ownerOnly(file).size>BigInt(limit))throw Error('Too large');
 return A.parse(fs.readFileSync(file,'utf8'),limit,24);
}
function run(dir,[task,first,second,...extra]){
 if(extra.length||!first)throw Error('Invalid arguments');
 const desk=open(dir);
 try{
   if(task==='publish'&&second){
     if(fs.realpathSync(first)===fs.realpathSync(second))throw Error('Independent approval required');
     const pack=desk.approve(take(first,8388608),take(second,524288));
     return pack.digest;
   }
   if(task==='rollback'&&second)return desk.rollback(first,second).digest;
   if(second)throw Error('Invalid arguments');
   if(task==='activate')return desk.activate(first).digest;
   if(task==='withdraw'){desk.withdraw(first);return first}
   throw Error('Unknown operation');
 }finally{desk.close()}
}
if(require.main===module){
 process.umask(0o077);
 try{console.log('Recorded',run(path.resolve(__dirname,'../../private/phone-content'),process.argv.slice(2)))}
 catch{console.error('No update. Use publish BUNDLE POLICY, activate SET, rollback ACTIVE PREVIOUS or withdraw SET with reviewed owner-only inputs.');process.exitCode=1}
}
module.exports={run};
