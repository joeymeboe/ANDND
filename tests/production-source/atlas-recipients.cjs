'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {witnesses}=require('../../campaign/production-source/atlas-recipients.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {fixture}=require('./regions-v2.cjs');
function run(){
 const {files,branches,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
 const view=witnesses(files,branches,raw),world=load(files);
 const tests=JSON.parse(files.regional).tests;
 const stats={decisions:0,direct:0,unobserved:0,report:0,refusals:0};
 function deny(f){assert.throws(f);stats.refusals++}
 deny(()=>witnesses(files,branches,raw+' '));
 for(const [cue,x] of Object.entries(JSON.parse(raw).recipients)){
   const q=tests.find(t=>t.id===x.decision);
   let failed;
   for(const pass of [false,true]){
     const {scope,v,faces}=fixture(q,{pass});
     assert.equal(q.reportable,false);
     const bad=structuredClone(scope);
     bad.visits[0].reports.push({source:v.id,from:'hero',to:'nearby'});
     deny(()=>world.tour(bad));
     const api=world.tour(scope);
     function advance(s,verb,more={}){
       return api.send(s,{request:verb,verb,visit:v.id,actor:'hero',revision:s.revision,...more},
         {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:v});
     }
     const waiting=advance(api.start(),'prepare');
     const s=advance(waiting,'confirm',{faces}),cp=api.checkpoint(s);
     const req={role:'editor',visit:v.id,cue,actor:'hero'};
     deny(()=>view(scope,api.checkpoint(waiting),cp,req));
     deny(()=>view(scope,cp,cp,{...req,role:'narrator'}));
     deny(()=>view(scope,cp,cp,{...req,cue:'unknown'}));
     deny(()=>view(scope,cp,cp,{...req,actor:'unknown'}));
     const before=api.checkpoint(advance(waiting,'cancel'));
     deny(()=>view(scope,cp,before,req));
     function check(current,actor,status){
       const actual=view(scope,cp,current,{...req,actor});
       assert.deepEqual(actual,{status,permissions:[]});
       stats[status]++;
     }
     for(const p of scope.party){
       const entitled=pass&&(p.id==='hero'||(p.id==='friend'&&q.passBranch.audience==='present'));
       check(cp,p.id,entitled?'direct':'unobserved');
     }
     const relay=()=>advance(s,'report',{source:v.id,to:'nearby'});
     if(!pass){failed=cp;deny(relay);continue;}
     stats.decisions++;
     deny(()=>view(scope,failed,cp,req));
     deny(relay);
     const later=api.checkpoint(api.restore(cp.text,cp.head));
     check(later,'nearby','unobserved');check(later,'absent','unobserved');check(later,'hero','direct');
     assert.deepEqual(witnesses(files,branches,raw)(scope,cp,later,{...req,actor:'nearby'}),{status:'unobserved',permissions:[]});
   }
 }
 console.log('PASS bounded reveal cues',JSON.stringify(stats));
}
try{run()}catch(e){console.error('STOP',e.name,(e.stack||'').split('\n').filter(l=>l.includes('atlas-recipients.cjs')).map(l=>l.match(/:(\d+):\d+/)?.[1]));process.exitCode=1;}
