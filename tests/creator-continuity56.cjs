// One offline party per viewport, with isolated browser storage and no desktop link.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(process.env.CREATOR_HTML||path.join(__dirname,'../ANDND-Play.html')).href;
const draftKey='andnd.campaign.creator.draft.2';
async function journey(browser,width,height,large){
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external request')});
 p.setDefaultTimeout(4000);
 await p.addInitScript(large=>localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true})),large);
 const field=id=>p.locator('#session-'+id);
 const tap=id=>field(id).tap(),value=id=>field(id).inputValue();
 const change=(id,v)=>field(id).selectOption(v),back=()=>p.evaluate(()=>window.briarBack());
 const draft=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k))?.body,draftKey);
 const spells=()=>field('panel').locator('select').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>[n.id,n.value])));
 const scroll=()=>field('panel').evaluate(panel=>panel.scrollTop);
 const shot=async label=>{
   if(process.env.CREATOR_SHOTS)await p.screenshot({path:path.join(process.env.CREATOR_SHOTS,'creator-'+width+'-'+label+'.png')});
 };
 let anchor,nav;
 async function check(role,tab){
   assert.deepEqual(errors,[]);
   const state=await p.evaluate(nav=>{
     const tabs=document.querySelector('.cr-tabs'),panel=document.querySelector('.cr-panel');
     const issues=[],boxes={};
     for(const frame of [document.querySelector('.ar-page'),panel]){
       if(frame.scrollWidth>frame.clientWidth+1)issues.push('horizontal overflow '+frame.className);
     }
     if(panel.clientHeight<100||panel.getBoundingClientRect().bottom>innerHeight+1)issues.push('panel clipped');
     for(const node of document.querySelectorAll('.cr-editor :is(button,input,select),#areaBack')){
       const r=node.getBoundingClientRect();
       if(r.width<44||r.height<44||r.left<0||r.right>innerWidth+1)issues.push('size '+node.id);
       if(panel.contains(node))continue;
       if(r.top<0||r.bottom>innerHeight||!node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
         issues.push('hidden '+node.id);
       if(tabs.contains(node))boxes[node.innerText]=[r.x,r.y,r.width,r.height];
     }
     const active=selector=>[...document.querySelectorAll(selector+' [aria-pressed=true]')].map(b=>b.id);
     return {issues,boxes,member:active('.cr-members'),tab:active('.cr-tabs'),mounted:tabs===nav};
   },nav);
   assert.deepEqual(state.issues,[],role+' '+tab);
   assert(state.mounted,'Replaced tab controls');
   assert.deepEqual(state.member,['session-switch-'+role]);
   assert.deepEqual(state.tab,['session-tab-'+tab]);
   assert.deepEqual(Object.keys(state.boxes),['Build','Race','Class','Attributes','Skills','Gear','Story','Spells']);
   anchor??=state.boxes;
   assert.deepEqual(state.boxes,anchor,'Tab movement in '+tab);
 }
 const start=async id=>{
   await p.goto(url);
   await p.evaluate(()=>document.fonts.ready);
   await tap('new');await tap(id);
   nav=await p.locator('.cr-tabs').elementHandle();
 };
 try{
   await start('wizard');
   await check('hero','build');
   await field('name').fill('Alder of the Northern Isles');
   await check('hero','build');
   await tap('abilities');await check('hero','scores');await back();
   await check('hero','build');assert.equal(await p.evaluate(()=>document.activeElement.id),'session-abilities');
   await tap('tab-race');await change('origin','Gnome');await change('pick-origin-subrace-0','Rock');
   await check('hero','race');
   await tap('tab-class');await check('hero','class');assert.equal(await value('class'),'wizard');
   await tap('tab-skills');await check('hero','skills');
   await tap('tab-story');await field('pick-note-bonds-0').fill('Old friends');await check('hero','story');
   await tap('tab-spells');await check('hero','spells');
   const book='pick-class-book-0',first=await value(book);
   const spell=await field(book).evaluate(s=>[...s.options].find(o=>!o.selected&&!o.disabled).value);
   await change(book,spell);assert.notEqual(await value(book),first);
   const choices=await spells();
   await field('panel').evaluate(panel=>{panel.scrollTop=panel.scrollHeight});
   const bottom=await scroll();
   assert(bottom>100);await check('hero','spells');await shot('spells');
   await tap('tab-scores');await check('hero','scores');
   await change('method','manual');await field('base-str').fill('12');
   await check('hero','scores');await shot('attributes');
   await tap('tab-spells');await check('hero','spells');
   assert.deepEqual(await spells(),choices);assert.equal(await scroll(),bottom);
   await tap('tab-scores');assert.equal(await value('base-str'),'12');await back();
   await check('hero','spells');assert.equal(await scroll(),bottom);
   await tap('switch-ally');await check('ally','build');await field('name').fill('Birch');
   await tap('tab-spells');await check('ally','spells');assert.match(await field('panel').innerText(),/no spells/);
   await tap('tab-class');await change('class','wizard');await check('ally','class');
   await tap('tab-spells');await check('ally','spells');assert.equal(await value(book),first);
   await tap('tab-scores');await change('method','manual');await field('base-dex').fill('');
   await tap('switch-hero');await check('hero','spells');assert.deepEqual(await spells(),choices);
   assert.equal(await scroll(),bottom);
   await tap('switch-ally');await check('ally','scores');assert.equal(await value('base-dex'),'');
   await tap('done');assert.equal(await field('base-dex').getAttribute('aria-invalid'),'true');
   await tap('tab-gear');await check('ally','gear');
   assert.equal(await draft(),undefined);
   await tap('save-draft');
   const saved=await draft();
   assert.equal(saved.who,'ally');assert(saved.ally.unfinished);
   assert.equal(saved.hero.value.ability.base.str,12);assert.equal(saved.hero.value.picks['class-book'][0],spell);
   assert.equal(saved.hero.value.picks['origin-subrace'][0],'Rock');assert.equal(saved.hero.value.picks['note-bonds'][0],'Old friends');
   assert.equal(saved.ally.value.cls,'wizard');assert.equal(saved.ally.value.name,'Birch');
   await start('resume-draft');await check('ally','gear');
   await tap('switch-hero');await check('hero','spells');assert.deepEqual(await spells(),choices);
   await tap('preview');await tap('fix-ally');
   nav=await p.locator('.cr-tabs').elementHandle();
   await check('ally','scores');assert.equal(await value('base-dex'),'');
   await field('base-dex').fill('14');await tap('done');
   assert.equal(await p.evaluate(()=>CampaignApp.screen),'sessionReview');
   await tap('revise-hero-scores');assert.equal(await value('base-str'),'12');await back();
   assert.equal(await p.evaluate(()=>document.activeElement.id),'session-revise-hero-scores');
   await tap('revise-ally-race');nav=await p.locator('.cr-tabs').elementHandle();
   await check('ally','race');assert.equal(await value('origin'),'Human');
   await p.setViewportSize({width,height:320});
   await check('ally','race');await tap('tab-spells');await check('ally','spells');await shot('short');
   await p.locator('#areaBack').tap();
   assert.equal(await p.evaluate(()=>CampaignApp.screen),'sessionReview');
   assert.deepEqual(await draft(),saved);assert.deepEqual(errors,[]);
   console.log('PASS',width+'×'+height,large?'large':'regular','and short viewport · stable tabs, both members, scroll, Back and draft repair');
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
 try{await journey(browser,320,568,true);await journey(browser,390,844,false)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
