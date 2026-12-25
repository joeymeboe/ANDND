'use strict';
// All storage here belongs to isolated, offline browser contexts. Share
// earned checkpoints with the art sweep, never edit a run to teleport.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{install}=require('./room-journey.cjs');
const base=path.join(__dirname,'../private/world74/play');
const evidence=path.join(__dirname,'../evidence/production/world74/play');
const pk=require('../campaign/adventures/pool-road-preview/pack.json');
const storage='andnd.adventure.1.'+pk.id,prefix=storage+'.run.1.';
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const launch=()=>chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
 args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const file=name=>path.join(base,name+'.json');
const load=name=>JSON.parse(fs.readFileSync(file(name),'utf8'));
const wait=async p=>{
 await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');
 await p.waitForFunction(()=>!!roomJourney.lens()&&!document.querySelector('.oh-walking'));
};
const data=p=>p.evaluate(k=>Object.fromEntries(Object.entries(localStorage).filter(([n])=>n.startsWith(k))),prefix);
const read=async p=>Object.entries(await data(p)).find(([n])=>!n.endsWith('.previous'))[1];
const save=async(p,name)=>fs.writeFileSync(file(name),JSON.stringify(await data(p)),{mode:0o600});
const tap=(p,sel)=>p.locator(sel).first().tap();
const command=(p,id)=>tap(p,'[data-command="'+id+'"]:visible');
async function all(p,id){await tap(p,'[data-oh=all]:visible');await command(p,id)}
async function after(p,id,run=()=>all(p,id)){
 const old=await read(p);
 await run();
 await p.waitForFunction(([k,prior])=>Object.entries(localStorage).some(([n,v])=>n.startsWith(k)&&!n.endsWith('previous')&&v!==prior),[prefix,old]);
 await wait(p);
 const {world}=JSON.parse(await read(p)),last=world.commands.at(-1);
 assert.equal(last?.id??last,id);
 return world;
}
async function open(browser,html,width,initial){
 const p=await browser.newPage({viewport:{width,height:width===320?700:844},deviceScaleFactor:1,
   isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 p.setDefaultTimeout(16000);
 p.on('pageerror',e=>console.error(e.stack.slice(0,450)));
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);
 await p.addInitScript(s=>{
   if(s&&!sessionStorage.loaded){Object.assign(localStorage,s);sessionStorage.loaded='1'}
   const random=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=0,a):random(a);
 },initial);
 await p.goto(url);await tap(p,'#session-catalog-'+pk.id);
 return p;
}
async function resume(p){
 await tap(p,'[id^=session-expedition-resume-]');await wait(p);
}
async function openRoom(browser,html,width,id){
 const p=await open(browser,html,width,load(id));
 await resume(p);
 return p;
}
async function baseline(browser){
 fs.mkdirSync(base,{recursive:true});fs.mkdirSync(evidence,{recursive:true});
 const html=fs.readFileSync(path.join(base,'../baseline/0.153.html'),'utf8');
 const p=await open(browser,html,390);
 try{
   await tap(p,'#session-expedition-ready');await tap(p,'#session-expedition-enter');await wait(p);
   await p.emulateMedia({reducedMotion:'reduce'});
   await after(p,'arrival');
   await save(p,'old');
   await after(p,'e2');
   await save(p,'old-ismark');
 }finally{await p.close()}
}
module.exports={launch,base,evidence,storage,prefix,pk,open,openRoom,data,read,load,save,tap,command,all,after,wait,resume,baseline};
if(require.main===module)(async()=>{
 const browser=await launch();
 try{await baseline(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1});
