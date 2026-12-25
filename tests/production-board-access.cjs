// Isolate public boards in a disposable, disconnected browser. Use only
// public commands and the actual hit map. Never open a player's save.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto'),assert=require('node:assert/strict');
const file=path.resolve(process.argv[2]),area=fs.readFileSync(path.resolve(__dirname,'../examples/Split-Level.andnd'),'utf8');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:390,height:844}});
   p.setDefaultTimeout(3500);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(file).href);
   console.log('Offline 390x844 Chromium '+browser.version()+' · SHA-256 '+createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
   await p.evaluate(raw=>{
     const demo=document.createElement('div');
     demo.style.cssText='position:fixed;inset:0;z-index:99';document.body.append(demo);
     window.startBoard=map=>SquareUI.mount(demo,{map,state:Square.create(map,1,'wizard'),save(){return true},close(){}});
     window.splitMap=Area.read(raw).encounter.map;
     const m=structuredClone(SquareDemo);
     m.floors[0].links[0].locked=true;m.floors[0].links[1].hidden=true;
     startBoard(m);
   },area);
   const loc=selector=>p.locator('.sq-root '+selector),sq=id=>loc('[data-sq="'+id+'"]'),tac=id=>loc('[data-tac="'+id+'"]');
   const enter=async control=>{await control.focus();await control.press('Enter')};
   const focused=async selector=>assert(await loc(selector).evaluate(node=>node===document.activeElement),selector);
   const battle=()=>p.evaluate(()=>SquareUI.current.state.battle);
   const revision=()=>p.evaluate(()=>SquareUI.current.state.revision);
   const hit=async target=>{
     const point=await p.evaluate(id=>{
       const sf=SquareUI.current.surface,obj=sf.targets.find(t=>t.id===id);
       const box=document.querySelector('.sq-board canvas').getBoundingClientRect();
       const pt=sf.cam.xy(obj,obj.height*.5);return {x:box.x+pt.x,y:box.y+pt.y};
     },target);
     await p.touchscreen.tap(point.x,point.y);
   };
   const initial=await revision();
   await enter(sq('menu'));await focused('[data-sq=resume]');
   assert(await loc('.sq-tools').evaluate(x=>x.inert));
   await p.keyboard.press('Shift+Tab');await focused('.sq-layer [data-sq=exit]');
   await p.keyboard.press('Tab');await focused('[data-sq=resume]');
   await p.keyboard.press('Enter');await focused('[data-sq=menu]');
   const cursor=loc('.sq-cell[tabindex="0"]');
   assert.equal(await cursor.getAttribute('data-unit'),'hero');
   await cursor.press('ArrowLeft');await focused('.sq-cell[tabindex="0"]');
   assert.match(await cursor.getAttribute('aria-label'),/Column 2, row 6.*5 ft to move/);
   assert.equal(await revision(),initial);
   const door=loc('.b3-opening');
   assert.equal(await door.count(),1);
   assert.match(await door.getAttribute('aria-label'),/Locked/);
   assert.equal(await door.getAttribute('aria-label'),await sq('go-enter').getAttribute('aria-label'));
   assert.equal(await sq('go-ascend').count(),0);assert.equal(await loc('.b3-elevation').count(),0);
   for(const action of [()=>enter(door),()=>sq('go-enter').tap(),()=>hit('enter')]){
     await loc('.sq-notice').evaluate(n=>n.hidden=true);
     await action();
     assert(await loc('.sq-notice').isVisible());
     assert.match(await loc('.sq-notice').innerText(),/locked/i);
     assert.equal(await revision(),initial);
   }
   console.log('Beacon Watch · Map menu focus loop and return, arrow focus without movement, locked model/label/keyboard parity, hidden route omitted, no flat-map height labels.');
   await p.evaluate(()=>startBoard(splitMap));
   assert.equal(await loc('.b3-elevation').count(),10);
   assert.equal(await loc('.sq-cell[aria-label*="Elevation 5 feet"]').count(),2);
   assert.equal(await loc('.sq-cell[aria-label*="Elevation 10 feet"]').count(),8);
   assert.equal(await loc('.b3-silence').count(),2);
   for(const row of [2,3])assert.match(await loc('.sq-cell[data-q="5"][data-r="'+row+'"]').getAttribute('aria-label'),/Silence.*verbal/);
   assert.match(await sq('engage').innerText(),/Face the sentinel/);
   const point=await loc('.b3-elevation').first().evaluate(el=>{
     const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;
     return {x,y,events:getComputedStyle(el).pointerEvents,under:document.elementFromPoint(x,y).getAttribute('data-q')};
   });
   assert.equal(point.events,'none');assert.equal(point.under,'0');
   await p.touchscreen.tap(point.x,point.y);
   assert.deepEqual(await p.evaluate(()=>SquareUI.current.state.walk?.path.at(-1)),{q:0,r:4});
   await enter(sq('stop'));await focused('.sq-cell[tabindex="0"]');
   await p.evaluate(()=>startBoard(splitMap));
   await enter(sq('engage'));assert.equal((await battle()).active,'ally');
   await enter(tac('end'));assert.equal((await battle()).active,'hero');
   console.log('Split Level · Verified import digest, 10 elevation labels and two Silence markers, accessible details, actual tap through a height marker, Stop restores square focus.');
   const mesh=await p.evaluate(()=>{
     const sf=window.beforeSurface=SquareUI.current.surface;
     const armor={cls:'armor',x:0,y:0,yaw:0,phase:0};
     const first=sf.armorMesh([armor]),room=sf.geometry([],sf.cam);
     const pose=sf.armorMesh([{...armor,phase:1,stride:.8,crouch:.6,hit:.5}]);
     return {sameRoom:room===sf.geometry([armor],sf.cam),changed:first.some((v,i)=>v!==pose[i]),
       bytes:pose.byteLength,room:room.byteLength,finite:pose.every(Number.isFinite)};
   });
   assert(mesh.sameRoom&&mesh.changed&&mesh.finite&&mesh.bytes<mesh.room);
   await enter(tac('items'));await focused('[data-tac=close]');
   assert(await loc('.t-layout').evaluate(x=>x.inert));
   await p.keyboard.press('Shift+Tab');assert(await loc('.t-overlay').evaluate(x=>x.contains(document.activeElement)));
   await p.keyboard.press('Tab');await focused('[data-tac=close]');
   await p.keyboard.press('Enter');await focused('[data-tac=items]');
   assert(await p.evaluate(()=>beforeSurface===SquareUI.current.surface));
   console.log('Rune sentinel · Different finite armor pose '+mesh.bytes+' bytes, same retained '+mesh.room+'-byte room through Items focus loop and Back.');
   await hit('@take');
   assert.equal((await battle()).aim.action,'pick-up');
   const taking=await loc('.t-live').innerText();assert.match(taking,/Copper pin.*Free interaction/);
   await enter(tac('cancel'));await focused('[data-tac=items]');
   await enter(tac('items'));await enter(tac('choose-pick-up'));
   assert.equal(await loc('.t-live').innerText(),taking);
   await enter(tac('confirm'));assert.equal((await battle()).loot,null);
   assert.equal((await battle()).itemOwner,'hero');assert.equal((await battle()).units.hero.action,true);
   assert.equal(await loc('.b3-opening').count(),0);
   await enter(loc('.sq-cell[data-q="2"][data-r="3"]'));await focused('[data-tac=cancel]');
   const warning=await loc('.t-risk').innerText();
   assert.match(warning,/Drop 10 ft.*1d6.*prone/);assert((await loc('.t-live').innerText()).includes(warning));
   await enter(tac('confirm'));await focused('[data-tac=decline]');
   assert.equal((await battle()).pending.kind,'feather-fall');
   assert.match(await tac('accept').innerText(),/Cast Feather Fall/);assert.match(await loc('.t-live').innerText(),/level 1 slot/i);
   const slots=(await battle()).units.hero.slots[0],hp=(await battle()).units.hero.hp;
   await enter(tac('accept'));assert.equal((await battle()).units.hero.slots[0],slots-1);
   assert.equal((await battle()).units.hero.hp,hp);
   assert.equal((await battle()).pending,null);
   console.log('Tactics · Copper pin model/Items same preview, action preserved. 10 ft fall warning includes 1d6 and prone, initial focus Pass, Feather Fall spends one slot and prevents damage.');
   await p.evaluate(()=>startBoard(splitMap));
   await enter(sq('engage'));await enter(tac('end'));await enter(tac('end'));
   await tac('decline').waitFor();await focused('[data-tac=decline]');
   const caster=(await battle()).units.hero;
   assert.equal((await battle()).pending.kind,'counterspell');
   assert.match(await tac('accept').innerText(),/Cast Counterspell/);
   assert.match(await loc('.t-live').innerText(),/Level 3 slot/);
   await enter(tac('decline'));await focused('[data-tac=decline]');
   assert.equal((await battle()).pending.kind,'missile-shield');
   assert.deepEqual((await battle()).units.hero.slots,caster.slots);
   assert.match(await tac('accept').innerText(),/Cast Shield/);
   assert.match(await loc('.t-live').innerText(),/Level 1 slot/);
   await enter(tac('accept'));
   const after=(await battle()).units.hero;
   assert.deepEqual(after.slots,[caster.slots[0]-1,...caster.slots.slice(1)]);
   assert.equal(after.hp,caster.hp);assert.equal((await battle()).pending,null);
   assert.deepEqual(errors,[]);
   console.log('Rune sentinel · End both turns, enemy auto, Pass Counterspell without spending, cast Shield for one level 1 slot, zero HP lost. Focus starts on Pass for both. Zero page errors or external requests.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
