'use strict';
const {isDeepStrictEqual}=require('node:util');

async function run({dir,controls=false}={}){
 const cases=[];
 function check(id,layer,steps,expected,exercise){
   function done(result){
     const status=isDeepStrictEqual(result.observed,expected)?'passed':'failed';
     cases.push({id,layer,steps,status,expected,...result,
       ...(status==='failed'?{cause:result.cause||id+' outcome mismatch'}:{})});
   }
   function failed(error){
     cases.push({id,layer,steps,status:'failed',expected,observed:null,cause:error.message.split('\n')[0].slice(0,160)});
   }
   try{
     const result=exercise();
     return result?.then?result.then(done,failed):done(result);
   }catch(error){failed(error)}
 }
 let fixtures;
 try{fixtures=require('./door-session.cjs').build(check)}
 catch(error){
   cases.push({id:'door-setup',layer:'session',steps:['Generate the initial House session and enumerate the survey'],
     status:'failed',expected:{ready:true},observed:{ready:false},cause:error.message.split('\n')[0].slice(0,160)});
 }
 if(controls===true&&fixtures){
   try{await require('./door-controls.cjs').exercise(dir,fixtures,check)}
   catch(error){
     cases.push({id:'door-browser',layer:'controls',steps:['Assemble the diagnostic client and open Chromium'],
       status:'failed',expected:{ready:true},observed:{ready:false},cause:error.message.split('\n')[0].slice(0,160)});
   }
 }
 return {id:'door',cases};
}
module.exports={run};
