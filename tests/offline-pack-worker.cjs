'use strict';
// Exercise the signed-script candidate's verifier. Do not export pack bytes,
// room names, credentials or a save. No listeners or Android dependencies.
const vm=require('node:vm'),fs=require('node:fs'),a=require('node:assert/strict');
const P=require('../campaign/offline/pack/index.cjs');
const {build}=require('../campaign/offline/runtime/bundle.cjs');
function test(){
 const {bytes,manifest}=P.compile();
 const source=build();
 // A foreign structuredClone injected into a vm context can manufacture
 // objects with another realm's prototypes. Keep all worker data in one realm.
 const shell={};
 vm.compileFunction(source,['globalThis'])(shell);
 const runtime=shell.HouseRuntime,payload=new Uint8Array(bytes);
 const app=runtime.install(payload,manifest);
 const result={edition:app.revision,rules:app.rules,generation:runtime.pack.generation};
 app.close();
 payload[0]^=1;
 a.throws(()=>runtime.install(payload,manifest));
 result.denied=true;
 a.deepEqual(result,{edition:manifest.revision,rules:manifest.rules,generation:manifest.generation,denied:true});
 if(process.argv.includes('--record'))fs.writeFileSync(__dirname+'/../evidence/production/death-house-offline/r2/chat3/worker.json',JSON.stringify(result,null,1)+'\n');
 console.log('PASS worker verified reader, rules and generation and refused corrupt bytes');
}
try{test()}catch(e){
 console.error('Pack worker refused',e.message.slice(0,85),e.stack.split('\n').filter(l=>/^ +at /.test(l)).slice(0,5).map(s=>s.split('/').at(-1).slice(0,90)));process.exitCode=1;
}
