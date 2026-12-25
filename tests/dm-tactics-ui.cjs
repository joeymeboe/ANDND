// Full public HTML. The only injected value is the one-word scenario seed.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const file=path.resolve(process.env.DM_HTML||'ANDND-Play.html');
const areas=require('./area-lib.cjs').Area,map=require('../campaign/square.json');
const demo=areas.pack({format:1,campaign:'test',area:'custom',revision:1,rules:'5e-2014',title:'Watch point',
 entry:'quay',places:[{id:'quay',name:'Watch post',text:'Walk to the lantern deck.'}],
 items:[],people:[],routes:[],events:[],facts:[],clock:null,encounter:{at:'quay',label:'Explore',map}});
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
(async()=>{
 const initial=digest();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height,seed] of [[390,844,3],[320,568,8]]){
     const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
     const errors=[];
     p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(13000);
     await p.addInitScript(seed=>{
       const draw=crypto.getRandomValues.bind(crypto);
       crypto.getRandomValues=a=>{
         if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}
         return draw(a);
       };
     },seed);
     const tap=async selector=>{await p.locator(selector).first().tap();assert.deepEqual(errors,[])};
     const tactic=id=>tap('[data-tac="'+id+'"]'),square=id=>tap('[data-sq="'+id+'"]');
     const dm=id=>tap('[data-dm="'+id+'"]');
     const phrase=async text=>{await p.locator('#sqText').fill(text);await dm('send')};
     const twice=async name=>{
       const b=await p.locator('[data-dm="'+name+'"]').boundingBox();
       const x=b.x+b.width*.76,y=b.y+b.height*.5;
       await p.touchscreen.tap(x,y);await p.touchscreen.tap(x,y);
     };
     const pick=name=>p.locator('.dm-choices').getByRole('button',{name,exact:true}).tap();
     const board=()=>p.evaluate(()=>AreaUI.vault.current.board);
     const draft=()=>p.evaluate(()=>AreaUI.vault.current.tacticalDraft);
     const revision=()=>p.evaluate(()=>AreaUI.vault.revision);
     const log=()=>p.evaluate(()=>AreaUI.vault.current.tacticalLog||[]);
     const legacy=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
     const shot=async name=>{
       const bad=await p.evaluate(()=>[...document.querySelectorAll('.sq-dm button,.sq-tools button,.t-tools button')].filter(e=>{
         const r=e.getBoundingClientRect();return r.width&&(r.x<-.5||r.right>innerWidth+.5||r.height<43||r.width<43);
       }).map(b=>b.outerHTML));assert.deepEqual(bad,[]);
       const out=process.env.BELL_SHOTS;
       if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'tactics-'+width+'-'+name+'.png')})}
     };
     const reload=async selector=>{
       const previous=await board(),draftThen=await draft(),head=await revision();
       await p.reload();await p.waitForSelector(selector);
       assert.deepEqual(await board(),previous);assert.deepEqual(await draft(),draftThen);
       assert.equal(await revision(),head);
     };
     await p.goto(pathToFileURL(file).href);
     await tap('#beginQuest');await tap('#pause');await tap('#adventures');
     const saved=await legacy();
     await tap('#beacon');await p.waitForSelector('.sq-root');
     assert.equal((await board()).startSeed,seed);await shot('map');
     const initialState=await board();
     await square('ask');await shot('ask');
     await phrase('Can I go to Watch room?');
     assert.match(await p.locator('.sq-dm [role=status]').innerText(),/Watch room/);
     await phrase('I go to it');assert.equal(await p.locator('[data-dm=confirm]').count(),0);
     const text=' I go to Watch room! ';
     await p.locator('#sqText').fill(text);
     await reload('#sqText');assert.equal(await p.locator('#sqText').inputValue(),text);
     await p.setViewportSize({width,height:Math.round(.58*height)});
     await p.locator('#sqText').focus();
     // Wait for the same visualViewport resize and paint even without screenshots.
     await p.waitForFunction(h=>Math.round(document.querySelector('.sq-dm').getBoundingClientRect().height)===h,Math.round(.58*height));
     await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
     await shot('short');
     const sendBox=await p.locator('[data-dm=send]').boundingBox();
     assert(sendBox.y+sendBox.height<=Math.round(.58*height));
     await dm('send');assert((await draft()).pending);
     await p.setViewportSize({width:height,height:width});await shot('landscape');
     await reload('[data-dm=confirm]');
     await p.evaluate(()=>window.briarBack());
     assert.equal(await p.locator('#sqText').inputValue(),text);
     await dm('back');
     assert.equal(await draft(),null);assert.deepEqual(await board(),initialState);
     assert.deepEqual(await log(),[]);
     await p.setViewportSize({width,height});
     console.log('PASS',width,'question, ambiguity, draft and pending restart, short viewport, landscape, Back and zero spend');
     if(seed===3){
       await square('engage');await p.waitForFunction(()=>AreaUI.vault.current.board.battle?.pending?.kind==='shield');
       await tactic('ask');await shot('shield');
       assert.deepEqual(await p.locator('.dm-choices button').allTextContents(),['Cast Shield','Pass']);
       await pick('Cast Shield');await reload('[data-dm=confirm]');await shot('confirm');
       assert.equal((await board()).actors.hero.slots[0],4);
       await twice('confirm');assert.equal((await board()).actors.hero.slots[0],3);
       assert.equal((await board()).revision,3);assert.equal(await p.locator('.t-overlay').count(),0);
       assert.deepEqual((await log()).map(x=>x.actor),['hero']);
       await tactic('ask');assert.equal((await draft()).actor,'ally');await shot('fighter');
       await phrase('I attack the Dire wolf');await reload('[data-dm=confirm]');
       await dm('confirm');
       assert.equal((await board()).battle.units.ally.extra,1);
       assert.deepEqual((await log()).map(x=>x.actor),['hero','ally']);
       await reload('[data-tac=ask]');
       console.log('PASS',width,'Shield interruption, forced options, exact slot cost, ally turn and extra attack');
     }else{
       await square('menu');await square('wait');await square('engage');await tactic('ask');
       assert.deepEqual((await board()).members,['hero']);
       assert(!/Rowan/.test(await p.locator('.sq-dm').innerText()));await shot('wizard');
       const cast=' I cast Magic Missile at the Dire wolf! ';
       await p.locator('#sqText').fill(cast);await twice('send');
       await shot('cast');await reload('[data-dm=confirm]');
       assert.equal((await board()).actors.hero.slots[0],4);
       await dm('confirm');await reload('[data-tac=ask]');
       assert.equal((await board()).actors.hero.slots[0],3);
       assert.equal((await log())[0].input.text,cast);assert.equal((await log()).length,1);
       console.log('PASS',width,'solo wizard, double tap, exact typed input, cold spell preview and one committed slot');
     }
     assert(await p.evaluate(()=>!!AreaStore.inspect(AreaUI.vault.current,true)));
     assert.deepEqual(await legacy(),saved);
     if(seed===8){
       await tactic('pause');await tactic('leave-map');await tap('#areaMenu');await tap('#areaHome');
       const choose=p.waitForEvent('filechooser');await tap('#areaImport');
       await (await choose).setFiles({name:'watch.json',mimeType:'application/json',buffer:Buffer.from(demo)});
       await tap('#acceptArea');await tap('#actor-ally');await tap('#areaBoard');
       await p.waitForSelector('.sq-root');assert.equal((await board()).selected,'ally');
       await square('ask');assert.equal((await draft()).actor,'ally');
       await pick('Go to Watch room');await dm('confirm');
       await p.waitForFunction(()=>AreaUI.vault.current.board.floor==='room'&&!AreaUI.vault.current.board.walk);
       await reload('[data-sq=go-leave]');
       assert.equal((await board()).arrivals,1);
       assert.equal((await log())[0].actor,'ally');
       await square('go-leave');await p.waitForFunction(()=>AreaUI.vault.current.board.floor==='yard'&&!AreaUI.vault.current.board.walk);
       assert.equal((await board()).arrivals,2);assert.equal((await board()).selected,'ally');
       assert(await p.evaluate(()=>!!AreaStore.inspect(AreaUI.vault.current,true)));
       console.log('PASS',width,'imported public map, story lead, suggestion to enter, direct return and replay');
     }
     assert.deepEqual(errors,[]);await p.close();
   }
   assert.equal(digest(),initial);console.log('HTML SHA-256',initial);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
