// End-to-end quest checks. Each page gets a fresh offline browser profile.
// Use a fixed initial seed, then resume legacy fights for the v2 assertions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const out=process.env.BELL_SHOTS;
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href;
const errors=[];
const retired='#combat,#wolfDuel,#wolfAgain,#route,#travelPlan,#stick,#mode,#camera,#tilt,#retry,#edit,#help,#lantern,#fight,#battle,#tap,#stickMode,#spells,#resetCam,#lt-map,.lt-map,[data-do=refill]';
const resumeLegacyDuel=require('./legacy-duel.cjs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let p;
 const tap=id=>p.locator('#'+id).tap();
 const wait=f=>p.waitForFunction(f);
 const get=()=>p.evaluate(()=>Bell.state);
 const shot=async name=>{
   if(!out)return;
   fs.mkdirSync(out,{recursive:true});
   await p.screenshot({path:path.join(out,name+'.png')});
 };
 async function ready(){
   await wait(()=>document.getElementById('opening').hidden||!document.getElementById('opening').innerText.includes('Lighting'));
   if(await p.evaluate(()=>Bell.failed))throw Error(await p.locator('#modal').innerText());
   assert.deepEqual(errors,[]);
 }
 async function start(seed){
   if(p)await p.close();
   p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
   p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
   p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
   p.setDefaultTimeout(16000);
   await p.addInitScript(seed=>{
     const original=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a}return original(a)};
   },seed);
   await p.goto(url);await ready();
   await tap('beginQuest');
   assert.equal((await get()).seed,seed);
 }
 async function reload(name){
   const before=await get();
   await p.reload();await ready();
   assert.deepEqual(await get(),before,name+' changed saved state');
   const views=await p.evaluate(()=>[Bell.state.scene,paused,game.battle?.duel?WolfDuel.snapshot(game.battle):null]);
   assert.equal(views[1],({dialogue:'dialogue',choice:'explore',result:'win'})[views[0]]||'',name);
   if(views[0]==='fight')assert.deepEqual(views[2],before.battle,name+' board changed');
   console.log('PASS reload',name);
 }
 async function cell(q,r){
   const [x,y]=await p.evaluate(([q,r])=>{const {x,y}=cam.xy(game.battle.cellAt(q,r));return [x,y]},[q,r]);
   await p.touchscreen.tap(x,y);
 }
 async function cast(spell){
   await tap('castList');await p.locator('[data-id="'+spell+'"]').tap();
   await p.locator('[data-do=cast]').tap();
 }
 async function accept(){
   await tap('interact');await tap('accept');await tap('interact');
 }
 async function typed(text){
   await p.locator('#speak input').fill(text);await p.locator('#speak button').tap();
 }
 async function bounds(){
   const bad=await p.evaluate(()=>{
     const failures=[];
     for(const e of document.querySelectorAll('#modal button')){
       const r=e.getBoundingClientRect();
       if(r.width&&(r.left<0||r.right>innerWidth+1||r.height<43||e.scrollWidth>e.clientWidth+1))failures.push(e.id);
     }
     return failures;
   });
   assert.deepEqual(bad,[]);
 }
 async function controls(scene){
   const street=scene==='street', beforeInvite=(await get()).encounter===0;
   for(const [width,height] of [[320,568],[844,390],[390,844]]){
     await p.setViewportSize({width,height});
     await p.waitForFunction(([w,h])=>cam.w===w&&cam.h===h&&!dirty,[width,height]);
     assert.equal(await p.locator(retired).count(),0,'retired control on '+scene);
     if(street)assert.deepEqual(await p.locator('#hud button').evaluateAll(all=>all.map(b=>b.id).sort()),
       (beforeInvite?['explore','interact','journal','meetAlly','pause','sheet']:['explore','interact','journal','pause','sheet']));
     const issues=await p.evaluate(()=>{
       const bad=[];
       for(const b of document.querySelectorAll('#hud button')){
         const r=b.getBoundingClientRect();
         if(!r.width)continue;
         if(r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1||
            b.scrollWidth>b.clientWidth+1||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b)
           bad.push(b.id);
       }
       for(const c of game.battle?.cells||[]){
         const {x,y}=cam.xy(c);
         if(document.elementFromPoint(x,y)!==canvas)bad.push('blocked hex '+c.q+','+c.r);
       }
       return bad;
     });
     assert.deepEqual(issues,[],scene+' at '+width+'×'+height+': '+issues.join(', '));
   }
   if(!street){
     const decision=await get();
     await tap('sheet');assert.equal(await p.locator('#kitChoice,#rest,#invite,#membership').count(),0);
     await p.evaluate(()=>window.briarBack());assert.deepEqual(await get(),decision);
   }
   await shot(scene);
   const before=await get();
   await tap('pause');await bounds();
   assert.equal(await p.locator(retired).count(),0,'retired control in Pause');
   assert.deepEqual(await p.locator('#modal button').evaluateAll(all=>all.map(b=>b.id).sort()),
     street?['adventures','close','restart','resume','toggleJoystick']:['close','resume','retreat']);
   await shot(scene+'-pause');
   await tap('resume');
   assert.deepEqual(await get(),before,'pause changed quest');
 }
 async function drawer(){
   const before=await get();
   await tap('castList');
   assert.equal(await p.locator(retired).count(),0);
   await p.locator('[data-do=sort]').tap();await p.locator('[data-order=recent]').tap();
   await p.locator('[data-do=filter]').tap();
   await p.getByRole('button',{name:'Level 1',exact:true}).tap();
   await p.locator('[data-do=apply]').tap();
   assert.equal(await p.locator('[data-id=misty-step]').count(),0);
   await shot('filtered-spells');
   await p.locator('[data-id=magic-missile]').tap();
   await p.locator('[data-do=cast]').waitFor();
   await p.evaluate(()=>window.briarBack());
   assert.equal(await p.locator('[data-do=cast]').count(),0);
   assert(await p.locator('[data-id=magic-missile]').isVisible());
   await p.evaluate(()=>window.briarBack());await wait(()=>!paused);
   const after=await get();
   assert.equal(after.book.sort,'recent');assert.deepEqual(after.book.filters.level,['Level 1']);
   assert.deepEqual(after.book.slots,before.book.slots);
   assert.deepEqual(after.book.counts,before.book.counts);
   assert.equal(after.seed,before.seed);
 }
 try{
   await start(450);
   await controls('street');
   const dest=await p.evaluate(()=>cam.xy({x:-1.25,y:.4}));
   await p.touchscreen.tap(dest.x,dest.y);
   await wait(()=>!game.steps.length&&Math.hypot(hero.x+1.25,hero.y-.4)<.06);
   await reload('tap to walk');
   await tap('interact');await wait(()=>paused==='dialogue');
   await typed('I can help or maybe wait');
   assert.equal((await get()).story,0);await tap('leave');
   await tap('interact');await tap('when');await reload('question');
   await shot('question');await typed('I can help');assert.equal((await get()).story,1);
   await tap('mara');await tap('trail');await p.locator('[data-exp=back]').tap();
   await tap('journal');await tap('next');await reload('route choice');
   for(const [width,height] of [[320,568],[844,390],[390,844]]){
     await p.setViewportSize({width,height});await wait(()=>cam.w===innerWidth&&!dirty);
     await bounds();await shot('choice-'+width);
   }
   await p.evaluate(()=>window.briarBack());await tap('interact');await resumeLegacyDuel(p);
   await controls('fight');await drawer();
   await reload('entered combat with saved spell filters');await tap('turn');await reload('wolf moving');
   await wait(()=>game.battle.duel.phase?.kind==='reaction');await shot('reaction');
   const reaction=await get();assert.equal(reaction.battle.duel.pending.attack.total,14);
   await tap('pause');assert.equal(await p.locator('#retreat,#retry').count(),0);await tap('resume');
   await reload('Shield');await tap('sheet');await shot('reaction-sheet');
   await p.setViewportSize({width:844,height:390});
   await p.evaluate(()=>window.briarBack());assert.deepEqual(await get(),reaction);
   await p.setViewportSize({width:390,height:844});await tap('useShield');await reload('Shield charge');
   assert.deepEqual((await get()).book.slots,[3,3,2]);
   await cast('magic-missile');await reload('cast preview');
   await tap('castConfirm');await reload('cast during animation');
   const cost=await get();assert.deepEqual(cost.book.slots,[2,3,2]);assert(cost.foe<37);
   await tap('pause');await tap('retreat');await reload('withdrawal');
   await tap('return');await tap('interact');await resumeLegacyDuel(p);
   assert.deepEqual((await get()).book,cost.book);assert.equal((await get()).foe,cost.foe);
   await tap('pause');await tap('retreat');await tap('return');
   await tap('interact');await tap('questBypass');await controls('bypass');await cell(0,0);
   assert.deepEqual((await get()).battle.route,[]);
   await cell(-2,0);await tap('pin');await reload('detour waypoint');await tap('move');
   await reload('walking detour');assert.deepEqual((await get()).battle.current,[-2,0]);
   assert.equal((await get()).battle.budget,4);await tap('turn');await cell(0,2);
   await tap('move');await reload('reached the tracks');
   const result=await get();assert.equal(result.result,'bypass');assert.equal(result.route,'guarded');
   assert.deepEqual(result.book,cost.book);assert.equal(result.maraKnows,false);
   await tap('return');await p.locator('[data-exp=home]').tap();await reload('back on street');await tap('interact');
   await wait(()=>paused==='dialogue');assert(!/watchtower/i.test(await p.locator('.talktext p').innerText()));
   await tap('leaveLater');await reload('report later');assert(!(await get()).maraKnows);
   await tap('interact');await tap('finish');await reload('report shared');
   assert.equal((await get()).maraKnows,true);assert.equal(await p.locator('#finish').count(),0);
   await tap('seeNotes');await bounds();await shot('journal');
   assert.equal((await get()).journal.filter(s=>s.includes('told Mara')).length,1);
   console.log('PASS quest-only controls, mobile rotation, spell filters and Back, choices, reactions, spending, detour and deferred report');
   for(const [r,expected] of [[3,'victory'],[1,'defeat']]){
     await start(304);await accept();await resumeLegacyDuel(p);
     await cast('fireball');await cell(0,r);await tap('castConfirm');await reload(expected);
     const end=await get();assert.equal(end.result,expected);assert.equal(end.foe,0);assert.equal(end.book.slots[2],1);
     await shot(expected);
     if(r===3){
       assert.equal(end.story,2);assert.equal(end.route,'clear');await tap('return');await tap('interact');
       await tap('finish');await tap('close');await reload('victory reported');
     }else{
       assert.equal(end.hp,0);assert.equal(end.story,1);await tap('restart');await tap('cancelRestart');
       assert.deepEqual(await get(),end);await tap('restart');await tap('confirm');await tap('beginQuest');
       const fresh=await get();assert.equal(fresh.story,0);assert.equal(fresh.hp,32);assert.notEqual(fresh.run,end.run);
     }
   }
   await start(450);await accept();await resumeLegacyDuel(p);await tap('turn');
   await wait(()=>game.battle.duel.phase?.kind==='reaction');await tap('skipShield');await reload('declined Shield');
   assert((await get()).hp<32);assert.equal((await get()).book.slots[0],4);
   await tap('pause');await tap('retreat');await tap('return');await tap('interact');
   // Both invalid copies must leave the player in recovery without rewriting either.
   await p.evaluate(()=>{for(const n of [0,1])localStorage.setItem(BellSave.key+'.'+n,'damaged')});
   await p.reload();await p.locator('#reloadQuest').waitFor();
   assert(await p.evaluate(()=>[0,1].every(i=>localStorage.getItem(BellSave.key+'.'+i)==='damaged')));
   assert.deepEqual(errors,[]);
   console.log('PASS victory, double fall, explicit restart, declined reaction and storage protection');
 }catch(err){
   if(p){console.error(await p.evaluate(()=>[document.body.innerText.slice(0,500),Bell.state?.scene,paused]).catch(()=>''));await shot('failure')}
   throw err;
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
