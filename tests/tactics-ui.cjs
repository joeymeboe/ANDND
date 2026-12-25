// Offline players enter via the same quest buttons as the phone. Only the
// initial random seed is fixed. Every decision below uses touch or Back.
'use strict';
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const dir=process.env.BELL_SHOTS;
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const errors=[];
 let p;
 const read=()=>p.evaluate(()=>Bell.state);
 const battle=async()=>(await read()).battle;
 const tap=async selector=>{
   await p.locator(selector).tap();
   if(await p.evaluate(()=>Bell.failed))throw Error(await p.locator('#modal').innerText());
   assert.deepEqual(errors,[]);
 };
 const doIt=id=>tap('[data-tac="'+id+'"]');
 const hex=(q,r)=>tap('[data-q="'+q+'"][data-r="'+r+'"]');
 const token=id=>tap('[data-unit="'+id+'"]');
 const back=()=>p.evaluate(()=>window.briarBack());
 const shot=async name=>{
   if(!dir)return;
   await p.locator('#toast').waitFor({state:'hidden'});
   fs.mkdirSync(dir,{recursive:true});
   await p.screenshot({path:path.join(dir,'tactics-'+name+'.png')});
 };
 async function open(cls,map,seed,joined=true){
   if(p)await p.close();
   p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
   p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
   p.on('pageerror',e=>{console.error(e);errors.push(e.message)});
   p.setDefaultTimeout(9500);
   await p.addInitScript(seed=>{
     const random=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}return random(a)};
   },seed);
   await p.goto(url);
   if(cls==='fighter')await tap('#pickFighter');
   await tap('#beginQuest');
   if(joined){await tap('#meetAlly');await tap('#recruit')}
   await tap('#interact');await tap('#accept');await tap('#interact');
   await tap(map==='gate'?'#questFight':'#questYard');
   await tap('[data-exp=engage]');await p.locator('.t-board3d canvas').waitFor();
   assert((await battle()).tactical);
   assert.equal(await p.locator('.t-track button').count(),2+Number(joined)+Number(map==='yard'));
 }
 async function reload(){
   const old=await read();
   await p.reload();await p.locator('#tactics').waitFor();
   assert.deepEqual(await read(),old);
 }
 async function rotate(name){
   for(const [width,height] of [[320,568],[568,320],[844,390],[390,844]]){
     await p.setViewportSize({width,height});
     await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
     const missed=await p.evaluate(()=>[...document.querySelectorAll('.t-layout button,.t-hex')].flatMap(e=>{
       const box=e.getBoundingClientRect();
       const top=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
       return box.x<-.5||box.y<-.5||box.right>innerWidth+1||box.bottom>innerHeight+1||
         top?.closest('[data-tac]')!==e||e.scrollWidth>e.clientWidth+1?
         [[e.outerHTML.slice(0,100),top?.outerHTML.slice(0,100)]]:[];
     }));
     assert.deepEqual(missed,[],name+' unreachable controls at '+width+' pixels. '+JSON.stringify(missed.slice(0,2)));
     if(width!==844)await shot(name+'-'+width);
   }
 }
 const confirm=()=>doIt('confirm');
 const spell=async id=>{
   // The drawer animates independently of the board. Wait for the intended
   // row, then verify which dialog received the touch before casting.
   const row='[data-do=spell][data-id="'+id+'"]';
   const name=await p.locator(row+' strong').innerText();
   await p.locator(row).evaluate(e=>Promise.all(e.closest('.drawer').getAnimations().map(a=>a.finished)));
   await tap(row);
   assert.equal(await p.locator('.t-overlay .dialog-head h2').innerText(),name);
   await tap('[data-do=cast]');
 };
 try{
   await open('fighter','gate',1832);
   assert.deepEqual((await battle()).order,['hero','ally','wolf']);
   await rotate('gate');
   await hex(0,0);await reload();await doIt('cancel');
   assert.equal((await battle()).units.hero.move,30);
   await doIt('move');await hex(0,0);await confirm();
   assert.equal((await battle()).units.hero.move,20);
   await doIt('strike');await token('wolf');await confirm();
   assert.equal((await battle()).units.hero.extra,1);await reload();
   await hex(1,0);await confirm();await token('wolf');await confirm();
   const before=await battle();
   assert.equal(before.units.hero.extra,0);assert.equal(before.units.hero.move,15);
   await doIt('end');
   assert.equal((await battle()).active,'ally');
   await hex(1,-1);await confirm();await reload();
   await rotate('ally');
   await doIt('spells');await tap('[data-do=sort]');await tap('[data-order=often]');
   await tap('[data-do=filter]');await tap('[data-kind=level] [data-do=choice]:has-text("Level 1")');
   await tap('[data-kind=action] [data-do=choice]:text-is("Action")');await tap('[data-kind=cost] [data-do=choice]:has-text("Uses a slot")');
   await tap('[data-do=apply]');assert.equal(await p.locator('[data-do=spell]').count(),1);
   await shot('drawer');await spell('magic-missile');await token('wolf');
   const preview=await battle();
   assert.equal(preview.aim.action,'magic-missile');
   await tap('[data-tac=info][data-id=hero]');await shot('inspect');await back();assert.deepEqual(await battle(),preview);
   await rotate('target');await reload();await confirm();await reload();
   const after=await read();
   assert.equal(after.battle.active,'ally');assert.equal(after.battle.units.ally.move,25);
   assert.deepEqual(after.actors.ally.slots,[3,3,2]);assert.deepEqual(after.battle.units.hero,before.units.hero);
   assert.equal(after.book.counts['magic-missile'],1);
   await doIt('spells');assert.match(await p.locator('[data-do=sort]').innerText(),/Most used/);
   await tap('[data-do=clear]');await back();await doIt('end');
   await p.waitForFunction(()=>Bell.state.battle?.round===2);
   assert.equal((await battle()).active,'hero');
   for(let i=0;i<2;i++){await token('wolf');await confirm()}
   await doIt('more');await doIt('choose-surge');await confirm();
   for(let i=0;i<2&&(await battle());i++){await token('wolf');await confirm()}
   assert.equal((await read()).result,'victory');
   await tap('#return');assert.equal((await read()).story,1);await tap('[data-exp=tower]');await tap('[data-exp=home]');await tap('#interact');await tap('#finish');
   assert.deepEqual((await read()).milestone.eligible,['hero','ally']);
   console.log('PASS gate · move, attack, move and attack again · companion controls, filtered casting, frozen target and one cost · wolf response · Action Surge · report');
   await open('wizard','yard',2);
   assert.equal((await battle()).active,'ally');await rotate('yard');
   await doIt('more');await doIt('choose-dodge');await confirm();
   await doIt('end');assert.equal((await battle()).active,'hero');
   await doIt('spells');await spell('fireball');await hex(0,0);
   assert.match(await p.locator('.t-risk').innerText(),/Elara/);await shot('blast');await reload();await back();
   assert.equal((await read()).actors.hero.slots[2],2);
   await doIt('spells');await spell('magic-missile');await token('wolf');await token('wolf2');
   await doIt('undo-target');await token('wolf2');await confirm();
   const yard=await battle();
   assert(yard.units.wolf.hp<37&&yard.units.wolf2.hp<37);await doIt('pause');await doIt('choose-withdraw');await confirm();
   assert.equal((await read()).result,'withdrawal');await tap('#return');await tap('#interact');
   assert.equal(await p.locator('#questFight').count(),0);await tap('#questYard');await tap('[data-exp=engage]');
   assert.deepEqual((await read()).enemies,{wolf:yard.units.wolf.hp,wolf2:yard.units.wolf2.hp});
   console.log('PASS yard · ally first · two enemies · Fireball warning and cancellation · split Magic Missile · withdrawal and re-entry');
   for(const id of ['hero','ally']){
     await open('fighter','gate',287);
     assert.equal((await battle()).pending.kind,'tie');await reload();await doIt('tie-'+id);
     assert.equal((await battle()).active,id);assert.equal((await battle()).rolls.length,3);
   }
   console.log('PASS all tied · choose either character after restart without another roll');
   await open('wizard','gate',1,false);
   await p.locator('[data-tac=accept]').waitFor();
   const pending=await battle();assert.equal(pending.pending.kind,'shield');
   await rotate('reaction');await reload();await doIt('accept');
   assert.deepEqual((await read()).actors.hero.slots,[3,3,2]);
   assert.deepEqual((await battle()).rolls,pending.rolls);
   console.log('PASS solo · enemy first · Shield remains pending and resumes once across rotation and reload');
   await open('wizard','gate',275);
   await doIt('spells');await spell('fireball');await token('hero');
   assert.match(await p.locator('.t-risk').innerText(),/Elara/);
   await confirm();await reload();
   const down=await battle();
   assert.equal(down.active,'ally');assert.equal(down.units.hero.hp,0);
   await shot('rescue');await doIt('items');await doIt('choose-potion');await token('hero');
   await reload();await confirm();await reload();
   const healed=await read();
   assert.equal(healed.battle.active,'ally');assert.equal(healed.actors.hero.hp,9);
   assert.equal(healed.actors.hero.potions,1);assert.equal(healed.actors.ally.potions,0);
   assert.equal(healed.battle.units.ally.action,false);
   console.log('PASS rescue · zero HP leaves companion playable, one dose spent and hero restored through reload');
   assert.deepEqual(errors,[]);
 }catch(error){
   if(p){
     console.error(await p.evaluate(()=>document.body.innerText.slice(0,740)).catch(()=>null));
     await shot('failure');
   }
   throw error;
 }finally{await browser.close()}
})();
