'use strict';
// Desktop comparison only. The trusted caller supplies the snapshot and
// pre-award context. No function here authorizes play or spends an award.
const {isDeepStrictEqual:equal}=require('node:util');
const {keyOf,plain,fields,unique,strings,check}=require('../validate.cjs');
const N=require('./nieb-next.cjs'),{hash}=require('./nieb-sources.cjs');
const denied=()=>({selectable:false,options:[],grants:[]});
// N59 comparison.json. New rule shapes require review before canonicalization.
const reviewed='56add1adfe570823f773a64d489396946e0a0d7dfa56b9470b26acb8cb45b556';
function compile(snapshot){
 plain(snapshot);
 check(equal(snapshot,N.snapshot('nieb'))&&snapshot.digest===reviewed,'Expected reviewed Nieb comparison');
 const reader=N.open(snapshot),digest=snapshot.digest;
 const index=new Map(reader.rows.filter(r=>r.route!=='held').map(r=>[r.id,r]));
 function options(id,c){
   try{
     const row=index.get(id);
     if(!row)return denied();
     const result=reader.evaluate(keyOf(row),c,{});
     if(!result.eligible&&!result.options.length)return denied();
     // Some custom handlers also return option metadata on a denied award.
     // Require a real legal completion before exposing any such menu.
     const first=Object.fromEntries(result.options.map(f=>[f.id,f.options.slice(0,f.count)]));
     if(!result.eligible&&!reader.evaluate(keyOf(row),c,first).eligible)return denied();
     return {selectable:true,options:result.options,grants:[],
       actor:c.actor,acquisition:c.acquisition,id,revision:digest,source:row.source.digest};
   }catch{return denied()}
 }
 function choose(id,c,input){
   try{
     plain(input);
     const menu=options(id,c);
     if(!menu.selectable)return denied();
     fields(input,menu.options.map(f=>f.id));
     const picks={};
     for(const f of menu.options){
       const values=input[f.id];
       if(!strings(values)||!unique(values)||values.length!==f.count)return denied();
       // All N59 multi-picks are sets. Keep the source order for reconnects.
       picks[f.id]=f.options.filter(k=>values.includes(k));
       if(picks[f.id].length!==f.count)return denied();
     }
     const result=reader.quote(keyOf(index.get(id)),c,picks);
     if(!result.eligible)return denied();
     const proof=hash(['nieb-picks-v1',result.receipt]);
     return {...menu,picks,proof};
   }catch{return denied()}
 }
 function verify(record,c){
   try{
     plain(record);
     const fresh=choose(record.id,c,record.picks);
     return fresh.selectable&&equal(record,fresh);
   }catch{return false}
 }
 return Object.freeze({options,choose,verify});
}
module.exports=Object.freeze({compile});
