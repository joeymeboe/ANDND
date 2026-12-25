// Public drafts, in-memory transport and disposable storage only. Run against
// a scratch copy of the current single-page client via CREATOR_HTML.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),scratch=fs.realpathSync(process.env.CREATOR_HTML);
assert(scratch.startsWith('/tmp/')&&!scratch.startsWith(root+'/')&&scratch.endsWith('.html'));
const url=pathToFileURL(scratch).href,log=[],out=path.dirname(scratch);
const local='andnd.campaign.creator.draft.1',bookmark='andnd.campaign.bookmarks.1',oldKey='andnd.player.build.bell.1';
let phase='';
function bridge(large){
 localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
 const state=window.harness={connected:false,modal:false,starts:[],links:0};
 window.prepareOffline=()=>{
   const close=()=>{const open=state.modal;state.modal=false;return open};
   Object.assign(DMConnect,{available:true,linked:()=>state.connected,recovery:()=>null,close,
     show({review}){
       state.modal=true;state.links++;
       state.accept=()=>{close();state.connected=true;review()};
       state.reject=()=>{close();state.connected=false;review('The desktop is unavailable.')};
     },
     async play(request){
       if(request.op!=='new')throw Error('unexpected command');
       state.starts.push(structuredClone(request.draft));
       return {revision:0,stamp:'0'.repeat(64),actor:'hero',name:'Example',role:'Hero',sheet:{level:1},
         place:'Camp',text:'Ready',actions:[],bag:[],facts:[],journal:[],frame:null,chart:null};
     }});
 };
}
async function mobile(browser,width,large){
 const size=width===320?'320x568':'390x844',height=width===320?568:844;
 const p=await browser.newPage({viewport:{width,height},offline:true,isMobile:true,hasTouch:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(r.url()!==url&&!/^(data|blob):/.test(r.url()))errors.push('external')});
 p.setDefaultTimeout(3200);
 await p.addInitScript(bridge,large);
 const field=id=>p.locator('#session-'+id),value=id=>field(id).inputValue();
 const tap=id=>field(id).tap(),change=(id,v)=>field(id).selectOption(v);
 const fill=(id,v)=>field(id).fill(v);
 const back=()=>p.evaluate(()=>window.briarBack());
 const load=async()=>{
   await p.goto(url);await p.evaluate(()=>window.prepareOffline());
   await tap('new');
 };
 const key=id=>p.evaluate(id=>localStorage.getItem(id),id);
 const focus=async id=>assert.equal(await p.evaluate(()=>document.activeElement.id),'session-'+id);
 async function verify(screen,label){
   phase=size+' '+label;
   const item=await p.evaluate(()=>{
     const area=document.querySelector('.ar-page');
     const nodes=Array.from(area.querySelectorAll('button,input,select,textarea'));
     const faults=[];
     if(area.scrollWidth>area.clientWidth+1)faults.push('scroll');
     for(const node of nodes){
       const box=node.getBoundingClientRect();
       if(!node.getClientRects().length)continue;
       if(box.width<44||box.height<44||box.left<-1||box.right>innerWidth+1)faults.push(node.id);
     }
     const cta=document.querySelector('#session-preview,#session-pair,#session-start,#session-done');
     if(cta){
       const r=cta.getBoundingClientRect();
       if(r.top<0||r.bottom>innerHeight+1||!cta.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
         faults.push('unreachable '+cta.id);
     }
     return {screen:CampaignApp.screen,role:document.querySelector('.cr-members [aria-pressed=true]')?.id,
       field:document.activeElement.id,values:Object.fromEntries(nodes.filter(el=>el.matches('input,select,textarea')).map(el=>[el.id,el.value])),
       faults};
   });
   assert.equal(item.screen,screen);
   assert.deepEqual(item.faults,[]);
   assert.deepEqual(errors,[]);
   log.push({size,large,label,...item});return item;
 }
 const shot=async name=>{
   await p.evaluate(()=>document.fonts.ready);
   await p.screenshot({path:path.join(out,'creator-ui43-'+width+'-'+name+'.png')});
 };
 try{
   await load();
   await tap('fighter');await fill('name','Maple');
   await change('language','Dwarvish');
   const h=await verify('sessionHero','hero build');
   await shot('hero');
   await tap('switch-ally');await focus('switch-ally');await fill('name','Ivy');
   await tap('jump-abilities');await change('method','point');
   await verify('sessionAbilities','companion scores');
   await tap('more-str');assert.equal(await field('base-str').innerText(),'9');
   await back();await focus('jump-abilities');
   const a=await verify('sessionHero','companion after score Back');
   await tap('switch-hero');await focus('switch-hero');assert.deepEqual((await verify('sessionHero','hero reopened')).values,h.values);
   await tap('preview');await verify('sessionReview','both sheets');await shot('review');
   await tap('edit-ally');assert.deepEqual((await verify('sessionHero','companion reopened')).values,a.values);
   await tap('abilities');assert.equal(await field('base-str').innerText(),'9');await back();await focus('abilities');
   await back();await focus('edit-ally');await back();await focus('preview');
   assert.deepEqual((await verify('sessionHero','nested return')).values,h.values);
   assert.equal(await key(local),null);assert.equal(await key(bookmark),null);assert.equal(await key(oldKey),null);
   await tap('save-draft');const first=await key(local);assert(first);
   await fill('name','Pine');await tap('save-draft');
   await verify('sessionReplace','confirm replacement');await back();await focus('save-draft');
   assert.equal(await key(local),first);assert.equal(await value('name'),'Pine');
   await tap('switch-ally');await tap('abilities');await change('method','roll');await tap('roll');
   const dice=()=>p.locator('.cr-rolls li').allTextContents(),rolls=await dice();assert.equal(rolls.length,6);
   await change('method','manual');await fill('base-dex','');await back();
   await tap('save-draft');await tap('replace-draft');const revised=await key(local);assert.notEqual(first,revised);
   await load();await tap('resume-draft');assert.equal(await value('name'),'Ivy');
   await verify('sessionHero','interrupted companion restored');
   await tap('preview');assert.match(await field('error').textContent(),/ability/i);
   await tap('abilities');assert.equal(await value('base-dex'),'');
   await change('method','roll');assert.deepEqual(await dice(),rolls);await tap('done');
   await tap('preview');await tap('pair');await back();
   assert.equal(await p.evaluate(()=>harness.modal),false);
   await verify('sessionReview','canceled link');await tap('edit-hero');assert.equal(await value('name'),'Pine');await back();
   assert.equal(await key(local),revised);assert.equal(await key(bookmark),null);
   assert.equal(await p.evaluate(()=>harness.starts.length),0);
   await tap('pair');await p.evaluate(()=>harness.accept());
   await tap('start');await verify('sessionPlay','single mock start');
   const starts=await p.evaluate(()=>harness.starts);assert.equal(starts.length,1);
   assert.equal(starts[0].name,'Pine');assert.equal(starts[0].ally.name,'Ivy');
   assert.equal(starts[0].ally.ability.method,'roll');
   assert.equal(await key(local),revised);
   console.log('PASS',size,large?'large':'regular','role isolation, focus, phone layout, local restore, interrupted scores, dice, canceled link, one mock start');
 }finally{await p.close()}
}
module.exports={bridge,out,url};
if(require.main===module)(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium'});
 try{
   await mobile(browser,320,true);await mobile(browser,390,true);
   fs.writeFileSync(path.join(out,'creator-ui43-controls.json'),JSON.stringify(log,null,2)+'\n');
 }finally{await browser.close()}
})().catch(e=>{console.error('HOLD',phase,e.message.slice(0,400),e.stack.split('\n').filter(s=>s.includes('house-creator-ui43.cjs')).slice(-3));process.exitCode=1});
