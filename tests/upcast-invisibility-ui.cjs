'use strict';
// Disposable Bell Lane campaign. Every action is made by touch.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
   p.setDefaultTimeout(6500);
   const errors=[];
   p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push('unexpected request')});
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
   await p.addInitScript(()=>{
     const random=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=1832;return a}return random(a)};
   });
   const tap=async s=>{await p.locator(s).tap();assert.deepEqual(errors,[])};
   const read=()=>p.evaluate(()=>Bell.state);
   const open=async()=>{
     await p.locator('#opening').waitFor({state:'hidden'});
     if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
   };
   const reload=async()=>{
     const old=await read();
     await p.reload();await open();await p.locator('#tactics').waitFor();
     assert.deepEqual(await read(),old);
   };
   await p.goto(pathToFileURL(path.resolve(process.env.TACTICS_HTML||'ANDND-Play.html')).href);await open();
   for(const item of ['#beginQuest','#sheet','#invite','#recruit','#close','#interact','#accept','#interact','#questFight','[data-exp=engage]','[data-tac=spells]'])await tap(item);
   const spell='[data-do=spell][data-id=invisibility]';
   await p.locator(spell).evaluate(e=>Promise.all(e.closest('.drawer').getAnimations().map(a=>a.finished)));
   await tap(spell);
   const level3=p.locator('[data-do=choice]:text-is("3rd level")');
   const locations=await level3.evaluate(b=>{
     const animation=b.closest('section').getAnimations()[0];
     if(!animation)return [];
     animation.pause();
     const duration=animation.effect.getTiming().duration;
     const xy=[0,.25,.5,.9,1].map(f=>{
       animation.currentTime=duration*f;
       const r=b.getBoundingClientRect();
       return [r.x,r.y,r.width,r.height];
     });
     animation.finish();
     return xy;
   });
   assert(locations.every(x=>x.every((n,i)=>n===locations[0][i])));
   console.log('PASS level 3 button steady at',locations.length,'animation samples.');
   await tap('[data-do=choice]:text-is("3rd level")');
   assert.equal(await level3.getAttribute('aria-pressed'),'true');
   assert.match(await p.locator('.next').innerText(),/one or two party members/);
   await tap('[data-do=cast]');
   assert(await p.locator('[data-tac=confirm]').isDisabled());
   await tap('[data-unit=hero]');
   assert.match(await p.locator('.t-prompt').innerText(),/Cast now or tap a second target/);
   assert(await p.locator('[data-tac=confirm]').isEnabled());
   await tap('[data-unit=ally]');
   assert.deepEqual((await read()).battle.aim.targets,['hero','ally']);
   await tap('[data-tac=undo-target]');
   assert.deepEqual((await read()).battle.aim.targets,['hero']);
   await tap('[data-unit=ally]');await reload();
   assert.deepEqual((await read()).actors.hero.slots,[4,3,2]);
   await tap('[data-tac=confirm]');await reload();
   const state=await read();
   assert.deepEqual(state.actors.hero.slots,[4,3,1]);
   assert(state.battle.units.hero.invisible&&state.battle.units.ally.invisible);
   assert.equal(state.book.counts.invisibility,1);assert.deepEqual(errors,[]);
   console.log('PASS 360×780 upcast from Spells, first target optional Cast, second target, Undo, pending restart, single debit and restored pair.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
