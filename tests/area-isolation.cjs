// Public canaries only. Check actual pixels' interaction targets, names and focus.
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const A=require('../game/area.js');
const payload={format:1,campaign:'isolation',area:'cove',rules:'5e-2014',revision:1,title:'Cove',entry:'pier',clock:null,
 places:[{id:'pier',name:'Pier',text:'Read <mark>as text</mark>.'},{id:'far',name:'QUIET_HOUSE',text:'QUIET_ROOM'}],
 people:[{id:'hidden.alias',name:'SECRET_SPEAKER',at:'far',text:'QUIET_VOICE'}],
 routes:[{id:'door.hidden',from:'pier',to:'far',label:'HIDDEN_PASSAGE',back:'Return',needs:['clue']}],
 items:[],facts:[{id:'clue',text:'PRIVATE_CLUE',knows:[]},{id:'secret',text:'GM_ONLY_LETTER',knows:['hidden.alias']}],
 events:[{id:'study',on:'inspect',at:'pier',label:'Search the tide pools',fact:'clue'}]};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844}});
 p.setDefaultTimeout(20000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
 const tap=id=>p.locator('#'+id).tap();
 const scene=name=>p.waitForFunction(n=>AreaUI.screen===n,name);
 const choose=async raw=>{
   const pick=p.waitForEvent('filechooser');await tap('areaImport');
   await (await pick).setFiles({name:'PRIVATE_FILENAME.json',mimeType:'application/json',buffer:Buffer.from(raw)});
 };
 const frame=async()=>[await p.locator('#areaRoot').innerHTML(),await p.locator('#areaRoot').ariaSnapshot()].join(' ');
 const sentinels=['SECRET_SPEAKER','QUIET_HOUSE','QUIET_ROOM','QUIET_VOICE','GM_ONLY_LETTER',
   'HIDDEN_PASSAGE','PRIVATE_CLUE','PRIVATE_FILENAME','hidden.alias','door.hidden','ERROR_CONTENT'];
 const safe=(text,allowed=[])=>{
   for(const marker of sentinels)if(!allowed.includes(marker))assert(!text.includes(marker),'unearned view');
 };
 for(const marker of sentinels)assert.throws(()=>safe('deliberate '+marker));
 await p.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
 await tap('adventures');await tap('ferry');
 const target=async verb=>{
   const n=await p.evaluate(x=>AreaPlay.view(AreaUI.vault.current.area,AreaUI.vault.current.play).actions.find(c=>c.verb===x).n,verb);
   await p.locator('svg g[data-area="choice-'+n+'"]').tap();
 };
 await target('take');await target('go');await target('ring');await scene('rings');await tap('areaBack');await target('go');
 assert.equal(await p.evaluate(()=>AreaUI.vault.current.play.revision),3);
 console.log('PASS token, ladder both ways and bell art share touch commands with their labels. Back spends nothing.');
 await tap('areaMenu');await tap('areaHome');
 await choose(JSON.stringify({...payload,secret:'ERROR_CONTENT'}));await p.waitForSelector('.ar-warning');safe(await frame());
 const raw=A.pack(payload);await choose(raw);await scene('preview');safe(await frame());
 await tap('acceptArea');await scene('read');safe(await frame());assert.equal(await p.locator('#areaRoot mark').count(),0);
 await tap('areaAsk');safe(await frame());await tap('areaBack');await tap('choice-0');
 safe(await frame(),['HIDDEN_PASSAGE','PRIVATE_CLUE']);assert((await frame()).includes('HIDDEN_PASSAGE'));
 await tap('actor-ally');safe(await frame());await tap('areaJournal');safe(await frame());
 await p.reload();await scene('read');safe(await frame());
 const count=await p.locator('#areaRoot [id^="choice-"]').count();assert.equal(count,1);
 console.log('PASS eleven positive leak controls. Rejected input, names, controls, markup, suggestions and journal are scoped through switch and cold reload.');
 await tap('areaMenu');await tap('areaHome');
 const head=await p.evaluate(()=>AreaUI.vault.revision);
 await choose(A.pack({...payload,revision:2,events:[] ,routes:[{...payload.routes[0],needs:[]}]}));
 await p.waitForSelector('.ar-warning');assert.equal(await p.evaluate(()=>AreaUI.vault.revision),head);
 await choose(A.pack({...payload,revision:2,title:'Cove at Dusk'}));await scene('preview');await p.reload();await scene('shelf');
 assert.equal(await p.evaluate(()=>AreaUI.vault.revision),head);
 await choose(A.pack({...payload,revision:2,title:'Cove at Dusk'}));await scene('preview');await tap('acceptArea');
 await p.reload();await scene('read');safe(await frame());
 assert.deepEqual(await p.evaluate(()=>[AreaUI.vault.current.play.revision,AreaUI.vault.current.area.revision]),[2,2]);
 assert.deepEqual(errors,[]);
 console.log('PASS rejected content, interrupted preview, compatible revision, retained active traveler and two committed decisions.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
