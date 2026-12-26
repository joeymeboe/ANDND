'use strict';
// Read only the slot created by this fixture, after the game reports durability.
// Never open an existing browser profile or take a caller-specified DB/path.
const A=require('node:assert/strict');
async function read(c,play=c.plan.play,priorAtQuota=false){
 A(play===c.plan.play||play===c.second);
 if(priorAtQuota)A(c.mode==='flight'&&await c.page.evaluate(id=>DMConnect.local.failed(id)==='LOCAL_QUOTA',play));
 else await c.page.waitForFunction(id=>!DMConnect.local.writing(id),play,{timeout:30000});
 const row=await c.page.evaluate(play=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('andnd.house.saves.2',1);
  req.onerror=()=>reject(Error('database'));
  req.onupgradeneeded=()=>req.transaction.abort();
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('plays','readonly'),s=tx.objectStore('plays');
   const a=s.get(play),b=s.get([play,1]);
   tx.onabort=()=>{db.close();reject(Error('journal'))};
   tx.oncomplete=()=>{
     db.close();
     if(!a.result||a.result!==b.result)return reject(Error('incomplete heads'));
     resolve(JSON.parse(a.result).data.local);
   };
  };
 }),play);
 A.equal(row.play,play);
 return row;
}
async function proof(c,v,key='earned'){
 const cp=await read(c);
 c.save(c.file(key+'.json'),cp);
 const result=c.engine.inspect(cp);
 A.equal(result.stamp,v.stamp);A.equal(cp.revision,v.revision);
 A.equal(cp.snapshot.state.play.seed,c.plan.seed);A.deepEqual(cp.snapshot.draft,c.plan.draft);
 return cp;
}
async function link(c,active){
 await c.page.evaluate(t=>{fixture.online=t;window.dispatchEvent(new Event(t?'online':'offline'))},active);
}
async function synced(c,ids){
 await c.page.waitForFunction(ids=>ids.every(id=>DMConnect.local.label(id).includes('synced')&&DMConnect.canAsk(id)),ids,{timeout:90000});
}
// Independent cold replay of every earned journal entry. A walked route can
// contain several legal steps, none of which count as separate player taps.
function history(c,cp){
 const {dm,runtime,report}=c,decision=c.get('decision-stamp');
 const {state}=c.engine.inspect(cp),steps=dm.steps(state);
 A.equal(steps.length,cp.revision);A.equal(cp.prefs.revision,0);
 const stamps=steps.map(({revision,head},i)=>{
  A.equal(revision,i+1);
  return decision(runtime.DMLink.digest([cp.play,revision,head]),cp.prefs.revision);
 });
 let last=0;
 for(const row of report.events){
   A.equal(row.prior,last);A(row.revision>last);A.equal(row.stamp,stamps[row.revision-1]);
   last=row.revision;
 }
 A.equal(last,cp.revision);
 return {head:cp.snapshot.head,steps:steps.length,stamps:c.digest(stamps),
    terminal:require('../house41-compare.cjs').digest({snapshot:cp.snapshot,revision:cp.revision})};
}
async function finish(c,v){
 const {report,plan}=c,cp=await proof(c,v);
 const state=cp.snapshot.state.play;
 A.equal(state.journey?.outcome||state.ending,'Escaped');
 A(state.resolution&&['hero','ally'].every(k=>state.sheets[k].level===3));
 report.checked={...history(c,cp),resolution:c.digest(state.resolution),completed:true};
 c.saveRun();
 if(!c.online){
   A.equal(report.stats.requests,0);
   A(!await c.page.evaluate(id=>DMConnect.canAsk(id),plan.play));
   report.disconnectedThrough=cp.revision;
   await link(c,true);
 }
 const now=performance.now();
 await synced(c,[plan.play]);
 report.receiptMs=Math.round(performance.now()-now);
 A(report.stats.acks>0);
 const remote=c.host.handle({op:'resume',play:plan.play,width:c.width},true,2);
 A.equal(remote.stamp,v.stamp);A.equal(remote.revision,cp.revision);
 const after=await read(c);
 A.deepEqual(after,cp);report.desktop=remote.stamp;
 await c.measure('synced');
}
module.exports={read,proof,history,synced,link,finish};
