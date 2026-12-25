// Touch the app as shipped, including its shelf and existing saves. Only the
// new play's world seed is fixed. Every state transition comes through the UI.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const {createHash}=require('node:crypto'),{readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const file=path.resolve('ANDND-Play.html');
const digest=()=>createHash('sha256').update(readFileSync(file)).digest('hex');
(async()=>{
 const start=digest();
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const [width,height] of [[390,844],[320,568]]){
     const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width,height}});
     const errors=[];
     p.on('pageerror',e=>errors.push(e.message));
     p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
     p.setDefaultTimeout(12000);
     await p.addInitScript(()=>{
       const draw=crypto.getRandomValues.bind(crypto);
       crypto.getRandomValues=a=>{
         if(a instanceof Uint32Array&&a.length===1){a[0]=7;return a}
         return draw(a);
       };
     });
     const tap=async selector=>{await p.locator(selector).first().tap();assert.deepEqual(errors,[])};
     const tactic=id=>tap('[data-tac="'+id+'"]'),square=id=>tap('[data-sq="'+id+'"]');
     const state=()=>p.evaluate(()=>AreaUI.vault.current.board);
     const legacy=()=>p.evaluate(()=>[0,1].map(i=>localStorage.getItem(BellSave.key+'.'+i)));
     const target=()=>tap('.t-field .sq-cell[data-unit=guardian]');
     const story=()=>p.evaluate(()=>AreaUI.vault.current.play);
     const shot=async name=>{
       if(process.env.BELL_SHOTS)await p.screenshot({path:path.join(process.env.BELL_SHOTS,name+'-'+width+'.png')});
     };
     const choose=async(verb,id)=>{
       const i=await p.evaluate(([verb,id])=>{
         const b=AreaUI.vault.current;
         return AreaPlay.options(b.area,b.play).findIndex(c=>c.verb===verb&&(!id||c.id===id));
       },[verb,id]);
       assert(i>=0,verb);await tap('#choice-'+i);
     };
     const active=id=>p.waitForFunction(id=>AreaUI.vault.current.board.battle?.active===id,id);
     async function strike(q,r){
       await active('ally');await tactic('move');
       await tap('.t-field .sq-cell[data-q="'+q+'"][data-r="'+r+'"]');
       await tactic('confirm');
       for(let i=0;i<2;i++){await tactic('strike');await target();await tactic('confirm')}
     }
     async function cast(){
       await active('hero');
       await tactic('spells');await tap('[data-do=spell][data-id=magic-missile]');
       await tap('[data-do=choice]:has-text("3rd level")');await tap('[data-do=cast]');await target();
       const aimed=await state();
       assert.deepEqual(aimed.battle.aim.targets,['guardian']);
       assert.equal(aimed.battle.aim.slot,3);
       await p.reload();await p.waitForSelector('[data-tac=confirm]');
       assert.deepEqual(await state(),aimed);await tactic('confirm');
       assert.equal((await state()).actors.hero.slots[2],aimed.actors.hero.slots[2]-1);
     }
     const floor=name=>p.waitForFunction(name=>{
       const s=AreaUI.vault.current.board;
       return s.floor===name&&!s.walk&&!s.battle;
     },name);
     const checkLayout=async()=>{
       const problems=await p.evaluate(()=>{
         const root=document.querySelector('.sq-actions'),frame=root.getBoundingClientRect();
         const bad=[...root.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().bottom>frame.bottom+1||b.scrollHeight>b.clientHeight+1);
         return bad.map(b=>b.innerText);
       });
       assert.deepEqual(problems,[]);
     };
     try{
       await p.goto(pathToFileURL(file).href);
       await tap('#beginQuest');await tap('#pause');await tap('#adventures');
       const saved=await legacy();await shot('shelf');
       await tap('#floodgate');await shot('reader');
       await choose('talk','ivo');
       await tap('#areaBoard');await floor('quay');
       assert.equal((await state()).startSeed,7);
       await checkLayout();await square('engage');await strike(3,2);
       await tactic('end');await cast();await floor('quay');
       assert(!(await story()).cleared);
       assert.equal(await p.locator('.sq-actions [data-sq=exit]').count(),0);
       await square('go-enter');await square('stop');await floor('quay');
       await square('go-enter');await floor('works');await shot('works');await checkLayout();
       await square('take');await floor('works');assert.equal((await state()).itemOwner,'hero');
       await square('go-ascend');await floor('loft');await checkLayout();
       assert.match(await p.locator('[data-sq=engage]').innerText(),/armor/i);
       await square('engage');await cast();await tactic('end');
       await strike(6,3);await floor('loft');
       assert(!(await story()).cleared);
       await square('go-descend');await floor('works');
       await square('go-leave');await floor('quay');await checkLayout();
       const won=await state();
       assert.deepEqual(won.effects.map(e=>[e.floor,e.outcome]),[['quay','victory'],['loft','victory']]);
       assert((await story()).cleared);assert.equal((await story()).history.filter(h=>h.action.verb==='victory').length,1);
       await tap('.sq-actions [data-sq=exit]');await choose('talk','ivo');
       await shot('return');assert.equal(await p.locator('#areaBoard').count(),0);
       const ending=width===390?'market':'orchard';
       await choose('finish',ending);await p.reload();await p.waitForSelector('#areaMenu');
       await choose('confirm');await choose('talk','ivo');
       const finished=await story();assert.equal(finished.ending,ending);
       await p.reload();await p.waitForSelector('#areaMenu');
       assert.deepEqual(await state(),won);assert.deepEqual(await story(),finished);
       await tap('#areaMenu');await tap('#areaHome');
       assert.match(await p.locator('#floodgate').innerText(),/Finished/);
       assert.deepEqual(await legacy(),saved);assert.deepEqual(errors,[]);
       console.log('PASS',width+'×'+height,'offline reader, two fights, two restored spell targets, gear room, stop, crank, stairs, one grant, restored choice,',ending,'ending, no earlier save changes');
     }catch(e){
       console.error('At',width,errors,await p.locator('#areaRoot').innerText().catch(()=>''));await shot('problem');throw e;
     }
     await p.close();
   }
   assert.equal(start,digest());console.log('HTML SHA-256',start);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

