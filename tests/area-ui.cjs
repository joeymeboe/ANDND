'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const file=path.resolve('ANDND-Play.html'),launch=pathToFileURL(file).href;
const a=require('../game/area.js');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const out=process.env.BELL_SHOTS;
 try{
   for(const [width,height] of [[390,844],[320,568]]){
     const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
     const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(13000);
     const tap=async id=>{await p.locator('#'+id).tap();assert.deepEqual(errors,[])};
     const label=async name=>p.locator('#areaRoot').getByRole('button',{name,exact:true}).tap();
     const scene=async name=>p.waitForFunction(x=>AreaUI.screen===x,name);
     const state=()=>p.evaluate(()=>AreaUI.vault.current.play);
     const legacy=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
     const frame=async n=>{
       const bad=await p.evaluate(()=>[...document.querySelectorAll('#areaRoot .ar-page button')].filter(e=>{
         const r=e.getBoundingClientRect();return r.x<0||r.right>innerWidth+.1||r.height<43;
       }).map(b=>b.id));assert.deepEqual(bad,[]);
       if(!out)return;
       fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'area-'+width+'-'+n+'.png')});
     };
     const openFile=async (name,text)=>{
       const chooser=p.waitForEvent('filechooser');await tap(name);
       await (await chooser).setFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(text)});
     };
     await p.goto(launch);await tap('beginQuest');await tap('pause');await tap('adventures');
     const saved=await legacy();
     await frame('shelf');await tap('ferry');await frame('start');
     await label('Take brass token');await label('Show brass token to Tess');
     assert.equal((await state()).known.hero.length,1);
     await p.reload();await scene('read');await frame('lesson');
     await tap('actor-ally');await tap('areaJournal');
     assert(!/short|twice|fact.signal|event.show/.test(await p.locator('#areaRoot').innerHTML));
     await p.evaluate(()=>window.briarBack());await scene('read');await tap('areaAsk');
     await p.locator('#areaText').fill('Can I climb?');await tap('sendDM');
     assert.equal((await state()).at.ally,'place.pier');assert(!(await state()).pending);
     await tap('areaAsk');await p.locator('#areaText').fill('I climb');
     await p.waitForFunction(()=>AreaUI.vault.current.draft==='I climb');
     await p.reload();await scene('ask');
     assert.equal(await p.locator('#areaText').inputValue(),'I climb');
     await tap('sendDM');await p.reload();await scene('read');assert((await state()).pending);
     await tap('choice-0');await frame('loft');
     for(let i=0;i<2;i++){await tap('areaAdvance');await tap('timeOne')}
     await p.setViewportSize({width:height,height:width});
     await frame('landscape');await label('Ring the bell');await frame('bell');
     assert(!/twice|fact.signal/.test(await p.locator('#areaRoot').innerHTML));
     await tap('ringShort');await tap('ringShort');await tap('ringSend');await frame('arrived');
     assert.equal((await state()).ending,'event.ring');await p.reload();await scene('read');
     await tap('areaNew');await tap('areaFresh');await tap('areaAdvance');await tap('timeAll');
     await p.reload();await scene('read');assert.equal((await state()).ending,'event.divert');
     await frame('late');await tap('areaMenu');await tap('areaHome');
     assert.deepEqual(await legacy(),saved);console.log('PASS',width,'taps, teaching, private journal, drafts, both outcomes, reload, rotation and prior save');
     await p.setViewportSize({width,height});
     const input={format:1,campaign:'test',area:'bay',revision:1,rules:'5e-2014',title:'Still waters',entry:'bay',
       places:[{id:'bay',name:'Breakwater',text:'The waves are quiet.'}],events:[],items:[],routes:[],people:[],facts:[],clock:null};
     const hash=()=>p.evaluate(()=>AreaUI.vault.revision);
     const old=await hash();await openFile('areaImport','{"secret":"<script>hidden-tag</script>"}');
     await p.waitForSelector('.ar-warning');
     assert(!/hidden-tag/.test(await p.locator('#areaRoot').innerHTML));assert.equal(await hash(),old);
     await openFile('areaImport',a.pack(input));await scene('preview');await tap('areaCancel');
     assert.equal(await hash(),old);await openFile('areaImport',a.pack(input));await scene('preview');await tap('acceptArea');await scene('read');
     assert(!/tide|tick|countdown/i.test(await p.locator('#areaRoot').innerHTML));
     await tap('areaMenu');await tap('areaOptions');await tap('areaLarge');await tap('areaStill');await tap('areaBack');await tap('areaResume');
     await frame('large');await p.reload();await scene('read');assert(await p.evaluate(()=>AreaUI.vault.data.large&&AreaUI.vault.data.still));
     await tap('areaMenu');await tap('areaHome');await tap('beacon');await scene('board');
     await p.waitForSelector('.sq-root');await frame('watch');
     await p.reload();await scene('board');await p.waitForSelector('.sq-root');
     assert.deepEqual(await legacy(),saved);assert.deepEqual(errors,[]);
     console.log('PASS',width,'invalid input, preview, cancel, untimed import, text size, reduced motion, square map and cold resumption');
     await p.close();
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
