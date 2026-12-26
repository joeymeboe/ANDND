'use strict';
const {check,token,sha,keys,digest,hash,packet,slice,encode,decode,requestSize,integer,batchLimit}=require('./common.cjs');
const journal=require('../../session-journal40.cjs'),preferences=require('../../session-rule-preferences.cjs');
const Rules=require('../../../game/optional-rules.js');
const {DatabaseSync}=require('node:sqlite'),path=require('node:path');
const {bind}=require('./engine.cjs');
function open({directory,dm,generation}){
 // Reuse only reader-verified states. A new phone revision normally extends
 // the last receipt by a short suffix. Fall back to cold reader validation
 // at a schema/survey boundary or whenever any reconstructed field differs.
 const hot=new Map();
 const engine=bind({...dm,restore(saved,head){
   const p=saved.play,base=hot.get(p.play);
   if(base&&base.play.revision<=p.revision&&
      digest(base.play.history)===digest(p.history.slice(0,base.play.revision))){
     try{
       let next=base;
       for(const {survey,spatial,worldRevision,stance,rosterCon,rosterTargets,economy58,returnTogether,...cmd} of p.history.slice(base.play.revision)){
         if(survey!==undefined||Object.hasOwn(cmd,'head'))throw Error();
         next=dm.choose(next,{...cmd,head:dm.head(next)},spatial??false);
       }
       if(dm.head(next)===head&&digest(next)===digest(saved)){
         hot.set(p.play,next);return next;
       }
     }catch{/* Cold restore decides compatibility. */}
   }
   const result=dm.restore(saved,head);
   hot.set(p.play,result);
   if(hot.size>4)hot.delete(hot.keys().next().value);
   return result;
 }},generation),store=journal.open(directory);
 let prefs,side,readPrefs,readPlays,snapshots;
 try{
   prefs=preferences.open(directory);side=require('./sqlite.cjs').open(directory);
   readPlays=new DatabaseSync(path.join(directory,'sessions.sqlite3'),{readOnly:true});
   readPrefs=new DatabaseSync(path.join(directory,'rule-preferences.sqlite3'),{readOnly:true});
 }catch(e){close();throw e}
 function close(){snapshots?.close();readPlays?.close();readPrefs?.close();side?.close();prefs?.close();store.close()}
 const baseline=r=>r.snapshot.initialRules??Rules.defaults();
 function current(play){
   if(!store.bookmarks().some(x=>x.id===play))return null;
   return store.withCurrent(play,r=>{
     if(r.snapshot.adapter!==dm.revision)return {legacy:true};
     return engine.wrap(play,r,prefs.ensure(play,baseline(r)));
   });
 }
 function download(q,cp){
   if(!cp)return {state:'missing'};
   if(cp.legacy)return {state:'incompatible'};
   engine.inspect(cp);
   if(q.kind==='get'&&cp.digest===q.have)return {state:'current',digest:cp.digest};
   const text=encode(cp);
   const offset=q.kind==='get'&&q.transfer===hash(text)?q.offset:0;
   check(offset<text.length);
   return {state:'checkpoint',...slice(text,offset,q.page)};
 }
 function recorded(play,intent,cp){
   const {op,operation,revision,ruleRevision}=intent;
   if(!cp||cp.legacy)return false;
   // The immutable intent binds both the request and what the original
   // reader wrote. Later revisions do not invalidate a matching receipt.
   const db=op==='rules'?readPrefs:readPlays;
   const row=db.prepare('SELECT operation,digest FROM receipts WHERE id=? AND revision=?')
     .get(play,op==='rules'?ruleRevision:revision);
   return row?.operation===(op==='new'?'':operation)&&row.digest===intent.published;
 }
 function publish(q,row){
   const {play}=q;
   keys(row,['q','base','actor','revision','ruleRevision','after']);
   const {op,operation}=row.q;
   check(row.q.play===play&&token(operation)&&operation===q.operation);
   const key='receipt/'+play+'/'+operation,prior=side.read(key),cp=current(play);
   const receipt={state:'ack',play,operation,transfer:q.transfer,after:row.after,revision:row.revision,ruleRevision:row.ruleRevision};
   if(prior){
     const intent=JSON.parse(prior);
     check(intent.transfer===q.transfer);
     if(recorded(play,intent,cp))return receipt;
   }
   if(cp?.legacy)return {state:'incompatible'};
   if((cp?.digest??null)!==row.base)return download(q,cp);
   const {row:expected,next}=engine.entry(cp,row.q,row.after);
   check(digest(row)===digest(expected));
   engine.inspect(next);
   // Prepare an immutable payload binding first. After a crash only actual
   // journal evidence can acknowledge it, never the intent alone.
   if(!prior)side.write(key,null,JSON.stringify({...receipt,op,
     published:digest(op==='rules'?{v:1,values:next.prefs.values}:next.snapshot)}));
   if(op==='new')store.create(play,next.snapshot,()=>prefs.prepare(play,baseline(next)));
   else if(op==='choose')store.commit(play,cp.revision,operation,next.snapshot,()=>{
     check(digest(prefs.ensure(play,baseline(cp)))===digest(cp.prefs));
   });
   else store.withCurrent(play,r=>{
     check(engine.wrap(play,r,prefs.ensure(play,baseline(r))).digest===cp.digest);
     prefs.change(play,cp.prefs.revision,operation,{v:1,values:next.prefs.values});
   });
   return receipt;
 }
 function upload(q){
   packet(q,q.page);check(token(q.operation));
   const key='upload/'+q.play,old=side.read(key),part=old?JSON.parse(old):null;
   const text=part?.page===q.page&&part.transfer===q.transfer?part.text:'';
   if(q.offset>text.length)return {state:'more',transfer:q.transfer,offset:text.length};
   const next=text.slice(0,q.offset)+q.data;
   if(next.length<q.total){
     if(next.length>text.length)side.write(key,old,JSON.stringify({page:q.page,transfer:q.transfer,text:next}));
     return {state:'more',transfer:q.transfer,offset:next.length};
   }
   if(hash(next)!==q.transfer){if(old)side.write(key,old,'null');check(false)}
   const result=publish(q,decode(next));
   if(old)side.write(key,old,'null');
   return result;
 }
 function batch(q){
   packet(q,q.page);
   check(!q.offset&&q.total===q.data.length&&q.partHash===q.transfer&&
     integer(q.count)&&q.count>=2&&q.count<=batchLimit);
   const rows=decode(q.data),operations=new Set();
   check(Array.isArray(rows)&&rows.length===q.count);
   // Reject broken framing or a crossed campaign before the first write.
   for(const [i,row] of rows.entries()){
     keys(row,['q','base','actor','revision','ruleRevision','after']);
     const {operation,op,play}=row.q;
     check(play===q.play&&token(operation)&&!operations.has(operation)&&
       ['new','choose','rules'].includes(op)&&sha(row.after)&&integer(row.revision)&&integer(row.ruleRevision)&&
       (op==='new'?i===0&&row.base===null:sha(row.base))&&(!i||rows[i-1].after===row.base));
     operations.add(operation);
   }
   // Each operation keeps the same immutable transfer ID as a single put.
   // A restart after any commit can replay a differently sized batch. Stop
   // at a conflict or a slow replay and acknowledge only the durable prefix.
   const receipts=[],start=Date.now();
   for(const row of rows){
     let answer;
     try{
       answer=publish({play:q.play,page:q.page,kind:'put',operation:row.q.operation,
         transfer:hash(encode(row))},row);
     }catch(error){
       // Never bury earlier durable receipts behind one rejected decision.
       // The failed row stays at the head of the next request.
       if(!receipts.length)throw error;
       break;
     }
     if(answer.state!=='ack'){
       if(!receipts.length)return answer;
       break;
     }
     receipts.push(answer);
     if(Date.now()-start>=5000)break;
   }
   return {state:'batch',play:q.play,transfer:q.transfer,receipts};
 }
 function handle(q){
   requestSize(q);
   const base=['op','v','play','kind','page','reader','rules','generation','offset','transfer'];
   check(q.op==='sync'&&token(q.play)&&integer(q.offset)&&integer(q.page)&&q.page>=1024&&q.page<=40960&&q.page%4===0&&q.offset%q.page===0);
   if(!engine.matches(q))return {state:'incompatible'};
   if(q.kind==='snapshot'||q.kind==='rescue'){
     keys(q,[...base,'codec','total','data','partHash']);
     try{snapshots??=require('./snapshots.cjs').open({directory,dm,engine,current})}
     catch{return {state:'held',play:q.play,transfer:q.transfer,reason:'storage'}}
     return snapshots.handle(q);
   }
   if(q.kind==='get'){
     keys(q,[...base,'have']);check((q.have===null||sha(q.have))&&(q.transfer===null||sha(q.transfer)));
     return download(q,current(q.play));
   }
   if(q.kind==='batch'){
     keys(q,[...base,'count','total','data','partHash']);return batch(q);
   }
   check(q.kind==='put');keys(q,[...base,'operation','total','data','partHash']);
   return upload(q);
 }
 return {handle,close};
}
module.exports={open};
