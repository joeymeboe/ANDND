'use strict';
// Only the two expressly approved, disposable QA histories, via the same
// read-only importer as prior53. No data, names or identifiers in reports.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {seed}=require('../../../tests/world75-house-fixture.cjs');
const {generation}=require('../../../campaign/offline/pack/read.cjs');
const {digest}=require('../../../campaign/offline/sync/common.cjs');
const {bind}=require('../../../campaign/offline/sync/engine.cjs');
let stage='assemble';
async function run(){
 const kit=await require('./fixture53.cjs').prepare();
 const dm=require('../../../campaign/dm-house43.cjs').open();
 const engine=bind(dm,generation);
 stage='isolated-origin';
 let fixture;
 dm.withPriorContent(old=>{
  const legacy=bind(old,generation);
  const {cp}=seed(old,legacy,null,'A'),{state,stamp}=engine.inspect(cp),p=state.play;
  const link={version:1,play:cp.play,revision:cp.revision,head:cp.snapshot.head,digest:cp.digest,stamp,ending:p.ending};
  assert(p.ending);
  const data={play:cp.play,local:cp,base:cp,queue:[],offset:0,part:null,seen:[],reports:[],backups:[],conflict:null,synced:true};
  const raw=JSON.stringify({data,seal:digest(data)});
  const world={version:2,pack:'pool-road-preview',revision:'synthetic',house75:link,commands:['archived'],party:[{},{}],seed:1,expected:'{}'};
  const body={world,looks:{}};
  const slot=JSON.stringify({...body,digest:digest(body)});
  fixture={raw,slot,link,key:'andnd.adventure.1.pool-road-preview.run.1.'+digest(['andnd.world75',world.pack,cp.play]).slice(0,32)};
 });
 stage='browser';
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  stage='install';
  const {raw,slot,link,key}=fixture;
  const {page,context}=await kit.install(browser,{raw,setup:ctx=>ctx.addInitScript(({key,slot})=>{
   localStorage.setItem(key,slot);localStorage.setItem(key+'.previous',slot);
   window.remote=0;window.verified=[];
   window.ZeroLink={ready:()=>true,cancel(){},send(...args){if(args.some(a=>String(a).includes('resume')))window.remote++;return false}};
   const send=Worker.prototype.postMessage,seen=new WeakSet();
   Worker.prototype.postMessage=function(...args){
    if(!seen.has(this)){seen.add(this);this.addEventListener('message',({data})=>{if(data.value?.stamp)window.verified.push(data.value.stamp)})}
    return send.apply(this,args);
   };
  },{key,slot})});
  stage='earlier';
  await page.locator('#session-earlier').click();
  stage='held';
  const ok=await page.evaluate(async link=>{
   const local=DMConnect.local,bad={...link,head:'f'.repeat(64)};
   if(await local.linkedSource(bad))return false;
   try{await local.route({play:link.play,op:'resume',linkedSource:bad,width:390},null,()=>{window.remote++;return null});return false}catch{return true}
  },link);assert(ok);
  stage='source';
  await page.locator('#session-check-source-0').click();
  await page.locator('#session-open-source-0').click();
  stage='resume';
  await page.waitForFunction(stamp=>window.verified.includes(stamp),link.stamp);
  assert(await page.evaluate(({key,slot})=>!window.remote&&localStorage.getItem(key)===slot&&localStorage.getItem(key+'.previous')===slot,{key,slot}));
  await context.close();
  const results={bound:true,staleHeld:true,staleResumeHeld:true,historyUnchanged:true,remoteResume:false};
  fs.writeFileSync('private/architecture-audit/5.4/inventory/linked.json',JSON.stringify(results)+'\n',{mode:0o600});
  console.log(results);
 }finally{await browser.close()}
}
run().catch(e=>{console.error(stage,e.name,e.code||'',e.stack.split('\n').filter(line=>line.includes('linked54.cjs')).map(x=>x.slice(-14)));process.exitCode=1});
