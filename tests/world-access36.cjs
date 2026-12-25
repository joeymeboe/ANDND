// Reconcile the frozen Android speech path and only exercise the changed public HUD.
// No phone, live service, installed profile, campaign or key access.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const pin=require('./pinned-android-html.cjs');
const base=pin('0.31'),signed=pin('0.36');
const css=fs.readFileSync(path.join(__dirname,'../game/minimap.css'),'utf8');
const digest=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
function part(source,mark){
 const hits=source.split('\n;\n').filter(s=>s.includes(mark));
 a.equal(hits.length,1,mark);
 return hits[0];
}
function compare(){
 for(const mark of ['const TacticsMap=','function createTactics(','function createTacticsUI(','function createDMTacticsUI('])
   a(part(base,mark)===part(signed,mark),mark);
 const before=part(base,'const Board3D='),after=part(signed,'const Board3D=');
 a(before===after.replace(/     if\(state\.observePose\)\{\n[^\n]+\n[^\n]+\n     }\n/,''));
 const getFight=page=>{
   const s=part(page,'const SquareUI='),i=s.indexOf('function showFight('),j=s.indexOf('function show(previous)');
   a(i>0&&j>i);return s.slice(i,j);
 };
 a(getFight(base)===getFight(signed));
 a(part(base,'const AreaUI=').replace('ANDND · 0.31','ANDND · 0.36')===part(signed,'const AreaUI='));
 const file=path.join(__dirname,'../evidence/production/26/spoken31.log');
 const [fixture]=fs.readFileSync(file,'utf8').match(/(?<=game HTML )[a-f0-9]{64}/);
 const history=fs.readFileSync(path.join(__dirname,'../evidence/production/31/patch31.log'),'utf8');
 a(history.includes('focus-candidate31 '+fixture+' changed segments 0,6,10,12,18,21,22,26,27,29,37'));
 a.notEqual(fixture,require('./production-dm-releases.cjs')['0.31'][1]);
 console.log('PASS prior speech limited to the 0.31 focus candidate. Signed 0.31 to signed 0.36 retain tactical UI, rules, map, DM tactics, battle mount and reader controls. Board observer and displayed version excluded.');
}
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function assess(browser,file,large){
 const page=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:320,height:568}});
 page.setDefaultTimeout(9000);
 const errors=[];
 page.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push('network')});
 page.on('pageerror',e=>errors.push(e.message));
 const enter=async sel=>{await page.locator(sel).focus();await page.keyboard.press('Enter')};
 const wait=async f=>{
   await page.waitForFunction(f=>SquareUI.current?.state.floor===f&&!SquareUI.current.state.walk,f);await frames(page);
 };
 const state=()=>page.evaluate(()=>AreaUI.vault.current.board);
 const cd=await page.context().newCDPSession(page);
 const tree=async()=>{
   const {nodes}=await cd.send('Accessibility.getFullAXTree');
   return nodes.filter(n=>!n.ignored&&n.name?.value).map(n=>[n.role.value,n.name.value]);
 };
 const snapshot=async()=>{
   const observations=await tree();
   a(observations.some(([r,n])=>r==='dialog'&&n==='Exploration map'));
   a(observations.some(([r,n])=>r==='button'&&n==='Close'));
   a(!observations.some(([r,n])=>r==='button'&&['Menu','Ask DM','Back'].includes(n)));
   a(observations.some(([r,n])=>r==='StaticText'&&n.includes('Facing ')));
   return observations;
 };
 const open=async()=>{await enter('.cm-trigger');await frames(page);a(await page.evaluate(()=>document.activeElement.matches('.cm-close')))};
 const check=async()=>{
   const {bad,observed}=await page.evaluate(()=>{
     let observed=0;const bad=[];
     const box=n=>n.getBoundingClientRect();
     const sheet=box(document.querySelector('.cm-sheet'));
     for(const b of document.querySelectorAll('.cm-root button,.sq-tools>button')){
       const r=box(b);if(!r.width)continue;
       ++observed;
       if(Math.min(r.height,r.width)<43.9||r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5||
          b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)bad.push([b.className||b.dataset.sq,r.width,r.height,r.left,r.top,b.scrollWidth,b.scrollHeight]);
       if(b.closest('dialog')&&!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))bad.push(['occluded',b.className]);
     }
     const cm=document.querySelector('.cm-sheet');
     if(sheet.height>innerHeight||cm.scrollWidth>cm.clientWidth+1||cm.scrollHeight>cm.clientHeight+1)bad.push(['sheet overflow']);
     return {bad,observed};
   });
   a.deepEqual(bad,[]);return observed;
 };
 await page.goto(file);
 for(const id of ['beginQuest','pause','adventures'])await page.locator('#'+id).tap();
 if(large)for(const id of ['areaLibraryMenu','areaLarge','areaStill','areaBack'])await enter('#'+id);
 await enter('#beacon');await wait('yard');
 a.equal(await page.locator('#areaRoot').evaluate(n=>n.classList.contains('ar-large')),large);
 const measure=()=>page.locator('[data-sq=ask]').evaluate(b=>[b.clientWidth,b.scrollWidth]);
 const before=await measure();
 await page.addStyleTag({content:css});await frames(page);
 const after=await measure();
 a(after[1]<=after[0]+1);
 console.log('Ask DM label • available/used width before',before.join('/'),'with candidate CSS',after.join('/'));
 const original=await state();
 await open();
 const initial=await snapshot();a(!/Lantern deck|Watch room/i.test(JSON.stringify(initial)));
 a(initial.some(([role,label])=>role==='button'&&label==='Stairs up'));
 await page.keyboard.press('Escape');await frames(page);
 a(await page.evaluate(()=>document.activeElement.matches('.cm-trigger')));
 a.deepEqual(await state(),original);
 await open();await enter('button.cm-route:has-text("Stairs up")');await wait('roof');
 const arrival=await state();a.equal(arrival.arrivals,1);
 await page.reload();await wait('roof');a.deepEqual(await state(),arrival);
 await page.addStyleTag({content:css});await frames(page);
 await open();const restored=await snapshot();
 a(restored.some(([r,n])=>r==='button'&&/Stairs down.*Beacon Watch/.test(n)));
 let count=0;
 for(const [width,height] of [[320,568],[390,844],[844,390],[568,320]]){
   await page.setViewportSize({width,height});await frames(page);count+=await check();
 }
 await enter('.cm-tab:first-child');
 a.equal(await page.locator('.cm-pin,button.cm-route').count(),0);
 await enter('.cm-tab:last-child');
 await page.keyboard.press('Tab');a(await page.evaluate(()=>document.activeElement.matches('.cm-pin')));
 await page.keyboard.press('Space');await wait('yard');
 const returned=await state();
 a.equal(returned.arrivals,2);a.equal(returned.selected,original.selected);
 a.deepEqual(returned.members,original.members);
 a.deepEqual(errors,[]);
 console.log('PASS signed 0.36 + scoped CSS',large?'large text and reduced motion':'default','4 sizes',count,'target observations • keyboard, modal focus, visibility, restore and reciprocal return');
 await page.close();return returned.history;
}
(async()=>{
 compare();
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-ax-')),file=path.join(dir,'signed.html');
 let browser;
 try{
   fs.writeFileSync(file,signed,{mode:0o600});
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   console.log('Candidate CSS SHA-256',digest(css));
   console.log('Browser',browser.version(),'game SHA-256',require('./production-dm-releases.cjs')['0.36'][1]);
   a.deepEqual(await assess(browser,pathToFileURL(file).href,false),await assess(browser,pathToFileURL(file).href,true));
   console.log('PASS identical route history • 8 profiles • zero external requests. Browser AX for new map, no new Android speech measurement.');
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1});
