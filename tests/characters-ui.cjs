// Real offline taps. The recovery checks start from a legacy duel fixture.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const out=process.env.BELL_SHOTS,errors=[];
const resumeLegacyDuel=require('./legacy-duel.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({offline:true,viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 p.setDefaultTimeout(12500);
 p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
 p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
 const tap=id=>p.locator('#'+id).tap();
 const choose=(id,v)=>p.locator('#'+id).selectOption(v);
 const wait=f=>p.waitForFunction(f);
 const read=()=>p.evaluate(()=>Bell.state);
 const bytes=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
 const ready=async()=>{
   await wait(()=>document.getElementById('opening').hidden);
   if(await p.evaluate(()=>Bell.failed))throw Error(await p.locator('#modal').innerText());
   assert.deepEqual(errors,[]);
 };
 const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,name+'.png')})}};
 const reload=async()=>{
   const s=await read();await p.reload();await ready();assert.deepEqual(await read(),s);
 };
 async function size(width,height){
   await p.setViewportSize({width,height});
   await p.waitForFunction(([w,h])=>cam.w===w&&cam.h===h&&!dirty,[width,height]);
   const issues=await p.evaluate(()=>[...document.querySelectorAll('#modal .window,#modal button,#modal select,#modal input,#modal summary')].flatMap(e=>{
     const r=e.getBoundingClientRect();
     return r.width&&(r.left<0||r.right>innerWidth+1||e.scrollWidth>e.clientWidth+2||
       (e.matches('button,input,select,summary')&&r.height<43))?[e.id||e.className]:[];
   }));
   assert.deepEqual(issues,[],width+'x'+height+' controls: '+issues.join(','));
 }
 async function cell(q,r){
   const [x,y]=await p.evaluate(([q,r])=>{const {x,y}=cam.xy(game.battle.cellAt(q,r));return [x,y]},[q,r]);
   await p.touchscreen.tap(x,y);
 }
 const back=()=>p.evaluate(()=>window.briarBack());
 try{
   await p.addInitScript(()=>{const orig=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=450;return a}return orig(a)};
   });
   await p.goto(url);await ready();await shot('creator');
   assert.deepEqual(await bytes(),[null,null]);
   await tap('pickFighter');await p.locator('#heroName').fill('   ');await tap('beginQuest');
   assert(await p.locator('#draftError').isVisible());assert.deepEqual(await bytes(),[null,null]);
   await p.locator('#heroName').fill('Nessa');await p.locator('.creation summary').tap();
   await choose('background','Scholar');await choose('classSkill0','Insight');
   await choose('scores','1');await choose('startingKit','great');
   await size(320,568);await size(844,390);await size(390,844);
   await p.locator('.creation summary').tap();await shot('fighter-build');await tap('beginQuest');
   const hero=(await read()).actors.hero;
   assert.deepEqual([hero.cls,hero.background,hero.scores.con,hero.hp,hero.kit,hero.name],['fighter','Scholar',17,49,'great','Nessa']);
   assert.deepEqual(hero.prepared,[]);await reload();
   const before=await bytes();
   await tap('pause');await tap('restart');await tap('confirm');await tap('pickWizard');await back();
   assert.deepEqual(await bytes(),before);await reload();
   console.log('PASS invalid draft and cancel leave both slots alone. Customized fighter matches reviewed class, skills, scores and kit.');
   await tap('sheet');assert.equal(await p.locator('#viewAlly').count(),0);
   await tap('invite');await tap('decline');assert.equal((await read()).invitation,'declined');
   await tap('invite');await tap('recruit');await tap('viewAlly');await shot('ally-sheet');
   await tap('membership');await back();await reload();
   assert.deepEqual((await read()).members,['hero']);
   await tap('interact');await tap('when');assert.equal(await p.locator('#allyInsight').count(),0);await tap('leave');
   await tap('sheet');await tap('viewAlly');await tap('membership');await tap('viewHero');
   await p.locator('.character details').first().locator('summary').tap();
   await choose('kitChoice','guard');await p.locator('.character details').first().locator('summary').tap();
   await size(320,568);await shot('sheet-small');await size(844,390);await size(390,844);
   assert.match(await p.locator('.character .charStats').innerText(),/19/);await shot('fighter-sheet');
   await tap('close');assert.equal((await read()).actors.ally.kit,'focus');
   await tap('interact');await tap('allyInsight');await reload();await shot('insight');
   const check=(await read()).insight;assert.deepEqual([check.actorId,check.die,check.bonus,check.total],['ally',9,5,14]);
   assert.equal(await p.locator('#insight,#allyInsight').count(),0);
   await tap('accept');await tap('interact');await tap('questBypass');
   await cell(-2,0);await tap('move');await reload();await tap('turn');await cell(0,2);await tap('move');await reload();
   await tap('return');await p.locator('[data-exp=home]').tap();await tap('interact');await tap('finish');await reload();
   assert.deepEqual((await read()).milestone.eligible,['hero','ally']);await tap('reward');
   await p.locator('[data-action=raise-con]').tap();await shot('advancement');await tap('cancelLevel');
   assert.equal((await read()).actors.hero.level,5);await tap('levelUp');await tap('applyLevel');
   await reload();assert.deepEqual((await read()).milestone.claimed,['hero']);
   await tap('sheet');await tap('viewAlly');await tap('levelUp');await tap('applyLevel');await tap('close');await reload();
   const end=await read();
   assert.deepEqual([end.actors.hero.level,end.actors.hero.scores.str,end.actors.ally.level,end.actors.ally.prepared.length],[6,18,6,9]);
   await tap('sheet');assert.equal(await p.locator('#levelUp').count(),0);await tap('close');
   console.log('PASS decline, recruit, wait, rejoin, actor-specific Insight, bypass, report once and claim two independent level gains across reload.');
   await tap('interact');await tap('confirm');await tap('beginQuest');await tap('interact');await tap('accept');
   await tap('interact');await resumeLegacyDuel(p);await tap('turn');await wait(()=>game.battle.duel.phase?.kind==='reaction');
   await tap('skipShield');await reload();
   await tap('castList');await p.locator('[data-id=magic-missile]').tap();await p.locator('[data-do=cast]').tap();
   await tap('castConfirm');await reload();await tap('pause');await tap('retreat');await tap('return');
   const injury=await read();assert(injury.hp<32);assert.deepEqual(injury.book.slots,[3,3,2]);
   await tap('sheet');await tap('rest');await tap('shortRest');await choose('recover-hero','1,0,0');await shot('short-rest');
   await tap('takeShort');await reload();await tap('heal-hero');await reload();
   if(await p.locator('#endRest').isVisible())await tap('endRest');
   const healed=await read();assert(healed.hp>injury.hp);
   assert.deepEqual([healed.actors.hero.hitDice,healed.actors.hero.recovery,healed.camp.hours,healed.book.slots],[4,0,1,[4,3,2]]);
   if(!await p.locator('#rest').isVisible())await tap('sheet');
   await tap('rest');await tap('longRest');await choose('rest-hero','shield');await reload();
   assert.deepEqual(await read(),healed);
   await tap('sheet');await tap('rest');await tap('longRest');await choose('rest-hero','shield');
   await tap('takeLong');await tap('rest');assert.equal(await p.locator('#longRest').count(),0);
   await back();await back();await reload();
   const rested=await read();assert.deepEqual([rested.hp,rested.camp.hours,rested.actors.hero.recovery],[32,9,1]);
   assert(!rested.actors.hero.prepared.includes('shield'));
   await tap('interact');await resumeLegacyDuel(p);await tap('castList');
   assert.equal(await p.locator('[data-id=shield]').count(),0);
   assert.equal(await p.locator('[data-id=scorching-ray]').count(),1);
   assert.deepEqual(errors,[]);
   console.log('PASS wizard withdrawal, recovery choices, single Hit Die, interrupted long rest, cooldown and prepared spell list on re-entry.');
 }catch(e){
   console.error(await p.evaluate(()=>[paused,Bell.state?.scene,Bell.state?.story,document.body.innerText.slice(0,340)]).catch(()=>null));
   await shot('characters-error');throw e;
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
