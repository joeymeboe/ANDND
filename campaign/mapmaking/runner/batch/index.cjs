'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {availableParallelism}=require('node:os');
const {finding}=require('../brief/index.cjs');
const canonical=(key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v;
const digest=data=>createHash('sha256').update(JSON.stringify(data,canonical)).digest('hex');
function disk(dir){
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const file=k=>path.join(dir,digest(k)+'.json');
 return {
  get(k){
    try{
      const {body,sum}=JSON.parse(fs.readFileSync(file(k),'utf8'));
      if(sum===digest([k,body]))return body;
    }catch(e){if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e}
  },
  set(k,body){
    const p=file(k),tmp=p+'.'+randomUUID();
    fs.writeFileSync(tmp,JSON.stringify({body,sum:digest([k,body])}),{mode:0o600,flag:'wx'});
    fs.renameSync(tmp,p);
  }
 };
}
function fingerprint(job){
 const {input,shape,families,style,state,renderer}=job.deps;
 if([input,shape,families,style,state,renderer].includes(undefined))throw Error('Missing build dependency');
 return digest([1,job.id,job.deps]);
}
function group(rows){
 const queue=new Map();
 for(const r of rows)for(const f of r.result.findings){
   const key=digest([f.owner,f.code,f.cause,f.revision??null,f.evidenceRef??null]);
   if(!queue.has(key))queue.set(key,{key,representative:f,rooms:[]});
   const ids=queue.get(key).rooms;
   if(!ids.includes(r.id))ids.push(r.id);
 }
 return [...queue.values()];
}
// Jobs contain trusted local data. Only the caller supplies the worker
// function. A cache belongs to one build workspace and has a single writer.
async function batch(jobs,worker,{cache=new Map(),concurrency=3}={}){
 if(new Set(jobs.map(j=>j.id)).size!==jobs.length||!Number.isSafeInteger(concurrency)||concurrency<1)
   throw Error('Invalid batch');
 let cursor=0;
 const rows=new Array(jobs.length);
 const keys=jobs.map(fingerprint);
 async function lane(){
   while(cursor<jobs.length){
     const n=cursor++,job=jobs[n],id=job.id,key=keys[n];
     const hit=cache.get(key),last='good/'+id;
     let result=hit&&structuredClone(hit);
     if(!result){
       try{
         result=await worker(job);
         if(result?.version!==1||!Array.isArray(result.findings)||result.value===undefined||
           (result.value===null&&!result.findings.length))throw Error('invalid-result');
       }catch{result={version:1,value:null,findings:[finding('worker-failed',id,'Inspect this room with the same inputs.')]}}
       cache.set(key,structuredClone(result));
     }
     const held=result.value===null||result.findings.some(f=>f.severity==='hold');
     if(!held)cache.set(last,key);
     rows[n]={id,key,held,cached:!!hit,result,previousGood:held?cache.get(last)??null:null};
   }
 }
 await Promise.all(Array.from({length:Math.min(jobs.length,concurrency,Math.max(1,availableParallelism()-1))},lane));
 const queue=group(rows);
 const reviews=queue.filter(g=>!cache.get('seen/'+g.key));
 for(const g of reviews)cache.set('seen/'+g.key,true);
 const rebuilt=rows.filter(r=>!r.cached).length;
 return {version:1,value:{rows,queue,reviews,rebuilt,reused:rows.length-rebuilt},findings:[]};
}
module.exports={batch,disk,digest,fingerprint,group};
