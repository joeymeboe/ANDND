// Use a disposable offline API 35 test AVD with a test-signed 0.12 installed.
// node tests/android-transitions.cjs emulator-#### OLD.apk [NEW.apk]
// Without NEW the script prepares a closed bakery on 0.12 and stops there.
// Include NEW to exercise the actual WebView upgrade and both return routes.
'use strict';
const assert=require('node:assert/strict');
const {guard,launch,dismissTutorial,read,wait,rpc,shot,tap,exp,touch,snapshot,stop,place,
  slots,checkpoint,visibleStick,replaceFixture,runFixture,mode,next}=require('./android-controls.cjs');

async function prepare(){
  if(await read('!Bell.state')){
    for(const id of ['pickFighter','beginQuest','meetAlly','recruit','interact','accept'])await tap(id);
    await tap('pause');await tap('toggleJoystick');
    if(await read('paused==="menu"'))await tap('resume');
    await wait(visibleStick);
    // The old menu saved a pose away from the threshold. Exit should always
    // put the party at the actual front steps, including after this upgrade.
    await tap('explore');await exp('door');await exp('enter');await place('bakery');
    await exp('door');
  }
  const before=await place('bakery');
  assert.equal(before.world.door,false);
  assert.equal(before.story,1);
  assert.deepEqual(before.members,['hero','ally']);
  assert.deepEqual(before.world.positions.hero,{q:0,r:-1});
  assert(Math.hypot(before.player.x-2.7,before.player.y-2.22)>.5);
  await wait(visibleStick);
  await shot('old-entry');
  await checkpoint('closed 0.12 bakery entered from menu',before);
  await wait(visibleStick);
  return before;
}
// Read the live camera after each draw. The probe does not move the party,
// choose an action, or call the object's hit test.
async function observe(){
  await read(`(()=>{
    const view=Board3D.view(),draw=view.drawStage;
    view.drawStage=(camera,...args)=>{
      window.roomLens=camera;
      return draw(camera,...args);
    };
    return true;
  })()`);
  // Remount through the normal controls so the first lens is observed.
  await exp('menu');await exp('back-main');
  await wait('!!window.roomLens && ExploreUI.roomActive()');
}
async function object(name,x,y,z,settle){
  await rpc('Runtime.evaluate',{awaitPromise:true,expression:
    'new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))'});
  const point=await read(`(()=>{
    const canvas=document.querySelector('.e-field canvas');
    const b=canvas.getBoundingClientRect(),p=roomLens.xy({x:${x},y:${y}},${z});
    const x=b.left+p.x,y=b.top+p.y;
    return {x,y,free:document.elementFromPoint(x,y)===canvas};
  })()`);
  assert(point.free,name+' is under another control');
  console.log('Touch',name,point.x.toFixed(1),point.y.toFixed(1),'CSS px on canvas');
  await touch({x:point.x,y:point.y},settle);
}
function unchanged(before,after,...expected){
  for(const key of ['members','actors','story','journal','seed','rolls'])
    assert.deepEqual(after[key],before[key],key+' changed during transition');
  for(const key of ['clock','deadline','bags','tally','notes'])
    assert.deepEqual(after.world[key],before.world[key],key+' changed during transition');
  assert.deepEqual(after.world.events.slice(0,before.world.events.length),before.world.events);
  assert.deepEqual(after.world.events.slice(before.world.events.length).map(e=>e.what),expected);
  assert.notDeepEqual(after.world.positions.hero,after.world.positions.ally);
}
async function interrupt(target,destination){
  const pending=await snapshot();
  assert.equal(pending.world.walk?.target,target);
  assert.equal(pending.world.door,false);
  const old=await slots();
  const slot=old.find(v=>v&&JSON.parse(JSON.parse(v).body).revision===pending.revision);
  assert(slot,'Missing saved approach');
  await stop();
  const after=await place(destination);
  assert.equal(after.revision,pending.revision+1,'Expected one arrival');
  assert((await slots()).includes(slot),'Pending save generation was lost');
  assert.equal(await read('!!Bell.failed'),false);
  console.log('PASS force-stop during',target,'resumed',pending.revision,'→',after.revision,'at',destination);
  return after;
}
async function street(before,after,...expected){
  assert.equal(after.world.door,true);
  assert.equal(after.walk,null);
  assert.equal(after.scene,'street');
  assert.equal(after.player.x,2.7);assert.equal(after.player.y,2.22);
  assert.deepEqual(after.world.positions.hero,after.player);
  await wait('paused==="" && !dirty');
  await wait(visibleStick);
  const p=await read('[hero.x,hero.y]');
  assert.deepEqual(p,[2.7,2.22],'Rendered player must stand outside the bakery');
  unchanged(before,after,...expected);
}
async function upgraded(before){
  await replaceFixture(before);
  await wait(visibleStick);
  console.log('PASS 0.12 → 0.13 retained the closed bakery, complete party, joystick and both save generations');
  await observe();
  await shot('bakery');
  // Send the next touch as soon as the Stop control appears. A suppressed
  // follow-up click would let the party reach the loft instead.
  await object('upstairs before Stop',3.13,.626,.89,25);
  await exp('stop');
  const stopped=await snapshot();
  assert.equal(stopped.world.walk,null);
  assert.equal(stopped.world.place,'bakery');
  assert.equal(stopped.world.door,false);
  assert.equal(stopped.revision,before.revision+2);
  assert.deepEqual(stopped.world.positions,before.world.positions);
  unchanged(before,stopped);
  console.log('PASS immediate Stop after a stair tap kept both characters on their bakery squares');
  await object('upstairs',3.13,.626,.89);
  const upper=await interrupt('up','loft');
  assert.deepEqual(upper.world.positions.hero,{q:2,r:2});
  unchanged(before,upper,'up');
  await observe();
  await shot('loft');
  await object('ordinary loft square',-1,0,0);
  const moved=await place('loft');
  assert.deepEqual(moved.world.positions.hero,{q:-1,r:0});
  await object('downstairs',3.13,.626,.286);
  const lower=await place('bakery');
  assert.deepEqual(lower.world.positions.hero,{q:2,r:2});
  assert.equal(lower.world.door,false);
  unchanged(upper,lower,'walk','down');
  await shot('return');
  await object('closed door',0,-2.32,.24);
  const exit=await interrupt('exit','lane');
  await street(lower,exit,'door','exit');
  await shot('threshold');
  await checkpoint('doorstep after automatic opening',exit);
  console.log('PASS direct stair treads both ways and closed door to the correct street threshold');
  await tap('bakeryDoor');await place('bakery');await exp('up');await place('loft');
  await exp('down');await place('bakery');await exp('exit');const outside=await place('lane');
  await street(exit,outside,'enter','up','down','exit');
  assert.deepEqual(outside.world.positions,exit.world.positions);
  console.log('PASS bakery, upstairs, downstairs and street markers matched the model taps');
  await wait('!dirty');
  const door=await read('cam.xy(doorPoint(),1.1)');
  assert(await read('document.elementFromPoint('+door.x+','+door.y+')===canvas'));
  await touch({x:door.x,y:door.y});await place('bakery');
  await observe();
  await object('open doorway',0,-2.32,.24);
  const final=await place('lane');
  await street(outside,final,'enter','exit');
  await checkpoint('open doorway round trip',final);
  console.log('PASS direct exterior and interior door from adjacent landings, no added costs, rolls or journal entries');
}
async function suite(){
  assert.equal(mode,undefined);
  guard('0.12','0.13');
  await launch();await dismissTutorial();
  const before=await prepare();
  if(next)await upgraded(before);
}
runFixture(suite);
