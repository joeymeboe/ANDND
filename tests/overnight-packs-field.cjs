'use strict';
// Run on a disposable installation directory from source, or its staged release.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{chromium}=require('playwright'),{createHash}=require('node:crypto');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-permits-')),dir=path.join(root,'private');
const checkout=path.resolve(__dirname,'..');
const base=process.argv[2]?require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]):checkout;
const get=n=>require(path.join(base,'campaign/content-packs',n+'.cjs'));
const {run}=require('../campaign/content-packs/publish.cjs');
const html=path.join(root,'game.html');
const bundle=()=>require(path.join(base,'game/build.cjs')).assemble();
const hash=()=>createHash('sha256').update(bundle()).digest('hex');
function owner(k,v){
 const file=path.join(root,k+'.json');fs.writeFileSync(file,JSON.stringify(v),{mode:0o600});return file;
}
const identity='8'.repeat(64);
function services(){
 const desk=get('transfer').open(dir),field=get('field').open(dir,desk);
 return {call:q=>(q.op==='content-play'?field:desk).handle(identity,q),close(){field.close();desk.close()}};
}
(async()=>{
 let service,browser;
 try{
   fs.writeFileSync(html,bundle());const frozen=hash();
   const f=require('./overnight-packs-compat-fixture.cjs').build(1,{stage:4});
   service=services();
   const set=run(dir,['publish',owner('data',f.bundle),owner('approval',f.policy)]);
   const offer=service.call({op:'content-index'});
   assert.equal(set,offer.ticket.set);
   const read={op:'content-play',task:'options',set};
   assert.equal(service.call(read).state,'unavailable');
   const permit={reader:'open-field.1',set,campaign:'pilot',anchor:'pier',enabled:f.policy.allowed,ceiling:2};
   assert.equal(run(dir,['authorize',owner('permit',permit)]),set);
   assert.throws(()=>run(dir,['authorize',owner('rebind',{...permit,ceiling:4})]));
   assert.equal(service.call(read).state,'unavailable');
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   const p=await browser.newPage({viewport:{width:390,height:844},offline:true,hasTouch:true,isMobile:true});
   p.setDefaultTimeout(3500);
   const calls=[],errors=[];let view;
   p.on('pageerror',e=>errors.push(e.message));
   await p.exposeFunction('relay',q=>{
     if(q.op==='hello')return {status:'ready',packs:1,contentPlay:1};
     const r=service.call(q);calls.push([q.task||q.op,r.state]);if(r.view)view=r.view;
     return {status:'content',content:r};
   });
   await p.addInitScript(()=>{
     window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
       relay(JSON.parse(body)).then(r=>window.andndZeroReply(id,JSON.stringify({id,...r})));return true;
     }};
   });
   const tap=name=>p.getByRole('button',{name,exact:typeof name==='string'}).tap();
   async function enter(){
     await p.goto(pathToFileURL(html).href);await p.waitForFunction(()=>DMConnect.linked());
     await tap('Game content');
   }
   try{
     await enter();await tap('Check for content');await tap(/^Download set/);
     assert.equal(hash(),frozen);assert.deepEqual(errors,[]);
     console.log('Permit, download and unchanged client only',frozen);
   }catch(e){console.error(errors,calls.slice(-3),(await p.locator('main').innerText()).slice(0,250));throw e}
 }finally{service?.close();await browser?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
