// Hit the rendered objects themselves. The projection probe only reads the
// active camera. Picking, walking, saving and changing floors use actual input.
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const url=pathToFileURL(path.resolve('ANDND-Play.html')).href,dir=process.env.BELL_SHOTS;
// Independent landmarks from the cutaway models, not the picking regions.
const props={
  counter:[-3.15,.1,.94],box:[-3.12,0,.93],shutter:[0,3,1.75],
  up:[3.13,.626,.89],down:[3.13,.626,.286],exit:[0,-2.29,.35]
};
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
  p.setDefaultTimeout(11000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
  const session=await p.context().newCDPSession(p);
  const touch=(type,x,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{id:1,x,y}]});
  const tap=selector=>p.locator(selector).tap();
  const go=id=>tap('[data-exp="'+id+'"]');
  const state=()=>p.evaluate(()=>Bell.state);
  const shot=async name=>{
    if(!dir)return;
    fs.mkdirSync(dir,{recursive:true});
    await p.screenshot({path:path.join(dir,'transitions-'+name+'.png')});
  };
  const observe=()=>p.evaluate(()=>{
    const view=Board3D.view(),draw=view.drawStage;
    view.drawStage=(lens,...rest)=>{window.roomLens=lens;return draw(lens,...rest)};
  });
  async function room(place){
    await p.waitForFunction(name=>Bell.state?.world?.place===name&&!Bell.state.world.walk&&
      ExploreUI.roomActive()&&!Bell.failed,place);
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    assert(await p.locator('#joystick').isHidden());
    assert.equal(await p.locator('.sq-pad,.roomStickSpace,.dpad,.d-pad,[data-exp=joystick]').count(),0);
    assert.deepEqual(errors,[]);
    return (await state()).world;
  }
  async function point(id){
    const pos=await p.evaluate(([x,y,z])=>{
      const canvas=document.querySelector('.e-field canvas'),rect=canvas.getBoundingClientRect();
      const point=window.roomLens.xy({x,y},z);
      const left=Math.round(rect.left+point.x),top=Math.round(rect.top+point.y);
      const hit=document.elementFromPoint(left,top);
      return {x:left,y:top,blocked:hit===canvas?null:hit?.outerHTML.slice(0,90)??'outside viewport'};
    },props[id]??id);
    assert.equal(pos.blocked,null,'Model '+id+' is obscured at '+JSON.stringify(pos));
    return pos;
  }
  async function hit(id){
    const {x,y}=await point(id);
    await p.touchscreen.tap(x,y);
  }
  try{
    await p.goto(url);
    await tap('#beginQuest');await tap('#meetAlly');await tap('#recruit');
    await tap('#pause');await tap('#toggleJoystick');await tap('#resume');
    await observe();
    await tap('#bakeryDoor');
    const entered=await room('bakery');
    assert.equal(entered.door,true);
    await go('door');
    assert.equal((await room('bakery')).door,false);
    await shot('bakery');

    // Tap off the threshold. A camera drag beginning on the staircase must
    // leave the adventure untouched, even with the street joystick enabled.
    await hit([0,0,0]);
    assert.equal((await state()).world.walk?.target,'walk');
    assert.deepEqual((await room('bakery')).positions.hero,{q:0,r:0});
    const before=await state(),start=await point('up');
    const angle=await p.evaluate(()=>roomLens.angle);
    await touch('touchStart',start.x,start.y);
    await touch('touchMove',start.x+32,start.y);
    await touch('touchEnd');
    assert(await p.evaluate(a=>roomLens.angle<a,angle));
    assert.deepEqual(await state(),before);

    // A second contact must cancel picking, including when one of the
    // fingers happens to land on a tread or the doorway.
    const second=await point('up'),first=await point('exit');
    await touch('touchStart',first.x,first.y);
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
      {id:1,x:first.x,y:first.y},{id:2,x:second.x,y:second.y}
    ]});
    await touch('touchEnd');
    assert.deepEqual(await state(),before);
    console.log('PASS two contacts over the doorway and stairs leave the party in place');

    await hit('up');
    // The route lasts only 900 ms. Touch Stop at its live center without
    // waiting for Playwright's stability frames on the software renderer.
    const stop=await p.evaluate(()=>{
      const rect=document.querySelector('[data-exp=stop]')?.getBoundingClientRect();
      return rect&&{target:Bell.state.world.walk?.target,x:rect.left+rect.width/2,y:rect.top+rect.height/2,
        footer:document.querySelector('.e-scene footer').innerText.trim()};
    });
    assert.equal(stop?.target,'up');
    assert.equal(stop.footer,'Stop');
    await p.touchscreen.tap(stop.x,stop.y);
    const stopped=await room('bakery');
    assert.deepEqual(stopped.positions,before.world.positions);
    assert.deepEqual(stopped.events,before.world.events);
    await hit('counter');
    const counter=await room('bakery');
    assert.equal(counter.events.at(-1).what,'counter');
    assert.deepEqual(counter.positions.hero,{q:-2,r:1});
    await hit('up');
    assert.equal((await state()).world.walk?.target,'up');
    await p.reload();
    const loft=await room('loft');
    assert.deepEqual(loft.positions.hero,{q:2,r:2});
    assert.notDeepEqual(loft.positions.hero,loft.positions.ally);
    assert.equal(loft.events.filter(e=>e.what==='up').length,1);
    console.log('PASS portrait · counter, square tap, drag, rotated stair tap, Stop and reload during ascent');

    await observe();
    await p.setViewportSize({width:568,height:320});
    await p.waitForFunction(()=>window.roomLens?.w===document.querySelector('.e-field')?.clientWidth);
    await room('loft');await shot('loft');
    // An adjacent, ordinary floor square must not activate the staircase.
    await hit([2,1,0]);
    assert.deepEqual((await room('loft')).positions.hero,{q:2,r:1});
    await hit('shutter');
    assert.equal((await room('loft')).shutter,true);
    await hit('box');
    await p.locator('[data-exp="loot-tally"]').waitFor();
    const opened=(await state()).world;
    assert.equal(opened.tally,'box');
    assert.equal(opened.coins,true);
    await go('back');await room('loft');
    await hit('down');
    const returned=await room('bakery');
    assert.deepEqual(returned.positions.hero,{q:2,r:2});
    assert.equal(returned.door,false);
    await shot('door');
    await hit('exit');
    await p.waitForFunction(()=>Bell.state.world.place==='lane'&&!paused&&!Bell.failed);
    const end=await state();
    assert.equal(end.world.door,true);
    assert.equal(end.world.clock,entered.clock);
    assert.deepEqual([end.player.x,end.player.y],[2.70,2.22]);
    assert.deepEqual(end.world.events.map(e=>e.what).filter(k=>['enter','up','down','exit'].includes(k)),
      ['enter','up','down','exit']);
    await p.reload();await p.locator('#joystick').waitFor();
    assert.deepEqual((await state()).world,end.world);
    assert.deepEqual(errors,[]);
    console.log('PASS landscape · adjacent square, shutters, chest, descent, closed-door walk and exit to the street threshold exactly once');

    // At the landing, crossing is immediate. Reaching it manually must
    // never change floors until the player explicitly taps the object.
    await observe();
    await tap('#bakeryDoor');await room('bakery');
    await hit([2,2,0]);
    assert.deepEqual((await room('bakery')).positions.hero,{q:2,r:2});
    const atStairs=(await state()).revision;
    await hit('up');await room('loft');
    await hit('down');await room('bakery');
    assert.equal((await state()).revision,atStairs+2);
    await hit([0,-1,0]);
    const threshold=await room('bakery');
    assert.deepEqual(threshold.positions.hero,{q:0,r:-1});
    assert.equal(threshold.door,true);
    const atDoor=(await state()).revision;
    await hit('exit');
    await p.waitForFunction(()=>Bell.state.world.place==='lane'&&!paused&&!Bell.failed);
    const outside=await state();
    assert.equal(outside.revision,atDoor+1);
    assert.equal(outside.world.clock,entered.clock);
    assert.deepEqual(errors,[]);
    console.log('PASS manual approach · landing squares, both stair directions and an open doorway');
  }catch(error){
    await shot('failure');
    console.error(await p.evaluate(()=>[document.body.innerText.slice(0,450),Bell.state?.world?.place,Bell.state?.world?.walk]));
    throw error;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
