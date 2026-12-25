// Campaign-only launcher in an isolated offline browser, with no Android storage or network.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const id='a'.repeat(32),book='andnd.campaign.bookmarks.1';
let stage='open';
async function android(browser){
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
 const errors=[];
 p.on('pageerror',()=>errors.push('script'));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('network')});
 p.setDefaultTimeout(4000);
 const tap=key=>p.locator('#'+key).tap();
 const back=()=>p.evaluate(()=>window.briarBack());
 const state=()=>p.evaluate(()=>CampaignApp.screen);
 const buttons=()=>p.locator('#areaRoot button').evaluateAll(nodes=>nodes.map(n=>n.id));
 const valid=()=>p.evaluate(()=>{
   const page=document.querySelector('#areaRoot main');
   return page.scrollWidth<=page.clientWidth+1&&Array.from(page.querySelectorAll('button')).every(n=>{
     const r=n.getBoundingClientRect();
     return r.left>=0&&r.right<=innerWidth+1&&r.width>=44&&r.height>=44;
   });
 });
 await p.addInitScript(()=>{
   window.legacyAccess=0;
   const blocked=()=>{window.legacyAccess++;throw Error('Standalone save accessed')};
   window.BellDisk=window.AreaDisk={read:blocked,write:blocked};
   window.DMFolder={ready:()=>false,forget(){},choose:blocked};
   if(!localStorage.length){
     for(const key of ['andnd.bell.v1','andnd.area.v1.0','andnd.area.v1.1','briarwick.demo.1'])
       localStorage.setItem(key,'preserve');
   }
 });
 await p.goto(url);
 assert.equal(await state(),'sessionHome');
 assert.deepEqual(await buttons(),['areaSettings','session-new','session-link','areaUpdate']);
 assert(await valid());assert.equal(await back(),false);
 stage='Back and display';
 await tap('session-link');assert.equal(await p.locator('.dm-connect[open]').count(),1);
 assert(await back());assert.equal(await p.locator('dialog').count(),0);
 await tap('session-new');assert.equal(await state(),'sessionNew');assert(await back());
 assert.equal(await p.evaluate(()=>document.activeElement.id),'session-new');
 await tap('areaSettings');assert.equal(await state(),'settings');
 await tap('toggle-large');await tap('toggle-still');assert(await valid());
 await tap('areaBack');assert.equal(await state(),'sessionHome');
 await p.evaluate(([book,id])=>localStorage.setItem(book,JSON.stringify([id])),[book,id]);await p.reload();
 stage='pre-existing bookmark';
 assert.equal(await state(),'sessionHome');assert(await valid());
 assert(await p.evaluate(()=>document.getElementById('areaRoot').classList.contains('ar-large')));
 await tap('session-resume-0');assert.equal(await p.locator('.dm-connect[open]').count(),1);
 assert(await back());assert.equal(await p.evaluate(k=>localStorage.getItem(k),book),JSON.stringify([id]));
 await p.setViewportSize({width:740,height:360});assert(await valid());
 await p.setViewportSize({width:390,height:844});
 stage='damaged bookmark list';
 await p.evaluate(k=>localStorage.setItem(k,'broken'),book);await p.reload();
 assert.deepEqual(await buttons(),['areaSettings','session-link','areaUpdate']);
 await p.evaluate(id=>{
   let linked=false;
   Object.assign(DMConnect,{linked:()=>linked,show({review}){linked=true;review()},
     recovery:()=>linked?id:null,play:async request=>{
       if(request.op!=='resume'||request.play!==id)throw Error();
       return {stamp:'0'.repeat(64),revision:0,actor:'hero',sheet:{level:1},name:'Example',
         place:'Camp',role:'Hero',text:'Ready',actions:[],journal:[]};
     }});
 },id);
 await tap('session-link');await tap('session-recover');assert.equal(await state(),'sessionPlay');
 await tap('session-home');assert.equal(await state(),'sessionHome');
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),book),'broken');
 assert(await p.evaluate(()=>!legacyAccess&&['andnd.bell.v1','andnd.area.v1.0','andnd.area.v1.1','briarwick.demo.1']
   .every(key=>localStorage.getItem(key)==='preserve')));
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('PASS direct Android home, Back and focus, display options, preserved old saves, existing and damaged bookmarks, recovery without overwrite');
}
async function desktop(browser){
 stage='browser preview';
 const p=await browser.newPage({offline:true,viewport:{width:390,height:844}});
 p.setDefaultTimeout(4000);await p.goto(url);
 for(const id of ['new','rogue','preview'])await p.locator('#session-'+id).click();
 assert.equal(await p.evaluate(()=>CampaignApp.screen),'sessionReview');
 assert.equal(await p.locator('#session-start,#session-pair,#areaUpdate').count(),0);
 assert.equal(await p.locator('.cr-review').count(),2);
 await p.close();
 console.log('PASS offline browser party preview without unsupported Android controls');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
 try{await android(browser);await desktop(browser)}finally{await browser.close()}
})().catch(e=>{
 console.error('HOLD',stage,e.name,String(e.stack).match(/production-home42\.cjs:\d+/g)?.slice(0,2));process.exitCode=1;
});
