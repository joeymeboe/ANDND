// Offline disposable API 35 WebView. Start with test-signed 0.13 installed.
// node tests/android-follow.cjs emulator-#### OLD.apk [NEW.apk]
// Omitting NEW leaves the recruited pair and two verified saves ready to upgrade.
'use strict';
const assert=require('node:assert/strict');
const {guard,launch,dismissTutorial,read,wait,rpc,shot,tap,touch,snapshot,verify,place,
  slots,checkpoint,visibleStick,replaceFixture,runFixture,mode,next}=require('./android-controls.cjs');

const idle='!paused && !dirty && !saveAt && !game.steps.length && !Bell.state.walk && hero.stride<.001';
async function prepare(){
  if(await read('!Bell.state')){
    for(const id of ['pickFighter','beginQuest','meetAlly','recruit','interact','accept'])await tap(id);
    await tap('pause');await tap('toggleJoystick');
    if(await read('paused==="menu"'))await tap('resume');
  }
  await wait(visibleStick);await wait(idle);
  const before=await place('lane');
  assert.equal(before.story,1);
  assert.equal(before.invitation,'joined');
  assert.deepEqual(before.members,['hero','ally']);
  assert.deepEqual(before.members.map(id=>before.actors[id].cls),['fighter','wizard']);
  assert((await slots()).every(Boolean));
  const calls=await models();
  assert.equal(calls.length,1,'Expected the original one-model street on 0.13');
  console.log('PASS 0.13 had a party of two in the save but only one 3D adventurer draw');
  await shot('before');
  await checkpoint('0.13 recruited pair before upgrading',before);
  return before;
}

async function suite(){
  assert.equal(mode,undefined);
  guard('0.13','0.14');
  await launch();await dismissTutorial();
  const before=await prepare();
  if(next)await upgraded(before);
}

// Observe a real frame in the street's WebGL context. Record the class flag
// and model coordinates delivered to the shader, not only the game object.
async function models(){
  await read(`(()=>{
    window.streetDraw=null;
    const gl=canvas.getContext('webgl'),program=gl.getParameter(gl.CURRENT_PROGRAM);
    const uniform=name=>gl.getUniformLocation(program,name);
    const type=uniform('type'),model=uniform('model'),fit=uniform('fitActor');
    const draw=world.draw,arrays=gl.drawArrays;
    world.draw=function(...args){
      const bodies=[];
      gl.drawArrays=function(mode,first,count){
        if(mode===gl.TRIANGLES && gl.getUniform(program,type)===2){
          const [x,y]=gl.getUniform(program,model),wizard=gl.getUniform(program,fit)[2];
          bodies.push({x,y,first,count,wizard});
        }
        return arrays.call(gl,mode,first,count);
      };
      try{return draw.apply(this,args)}
      finally{gl.drawArrays=arrays;world.draw=draw;window.streetDraw=bodies}
    };
    return true;
  })()`);
  return wait('window.streetDraw');
}

const separation=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function matchPose(a,b,label){
  assert(a&&b&&separation(a,b)<.005,label+' mismatched the saved location');
}
function sameParty(old,current){
  for(const k of ['actors','run','story','rolls','seed','camp','milestone'])assert.deepEqual(current[k],old[k],k);
  for(const k of ['bags','clock','deadline','tally','notes'])assert.deepEqual(current.world[k],old.world[k],k);
}
async function street(label,photo){
  await wait(visibleStick);await wait(idle);
  const before=await place('lane'),generations=await slots();
  const waiting=before.invitation==='waiting';
  const goal=waiting?before.world.waiting:before.world.positions.ally;
  assert.deepEqual(before.members,waiting?['hero']:['hero','ally']);
  await wait('!!game.ally && Math.hypot(game.ally.x-('+goal.x+'),game.ally.y-('+goal.y+'))<.005');
  const {ally,hero}=await read('({ally:game.ally,hero:game.hero})');
  assert.equal(ally.cls,before.actors.ally.cls);
  assert.equal(hero.cls,before.actors.hero.cls);
  assert.equal(!!ally.waiting,waiting);
  matchPose(ally,goal,'Companion');
  matchPose(hero,before.player,'Hero');
  const calls=await models();
  const mesh=require('../game/scene.json').meshes.find(m=>m.name==='hero');
  const bodies=calls.filter(c=>c.first===mesh.first&&c.count===mesh.count);
  assert.equal(bodies.length,2,'Expected both party bodies in one street draw');
  matchPose(bodies.find(b=>b.wizard===0),hero,'Fighter draw');
  matchPose(bodies.find(b=>b.wizard===1),ally,'Wizard draw');
  assert(calls.some(c=>!c.first&&c.count>0&&separation(c,ally)<.005),'Expected the wizard hat at the companion');
  if(photo)await shot(photo);
  await verify(before);
  assert.deepEqual(await slots(),generations,'Displaying the party rewrote a save generation');
  console.log('PASS',label,'two WebGL adventurer meshes, distinct class shader and wizard hat, unchanged disk at revision',before.revision);
  return before;
}
async function selectCompanion(before){
  const saved=await slots();
  const p=await read('cam.xy(game.ally,.95)');
  assert(await read('document.elementFromPoint('+p.x+','+p.y+')===canvas'),'Companion torso is obstructed');
  await touch({x:p.x,y:p.y});
  await wait('paused==="character" && document.querySelector("#viewAlly")?.getAttribute("aria-pressed")==="true"');
  assert.equal(await read('document.querySelector(".summaryName strong").textContent'),before.actors.ally.name);
  const action=before.invitation==='joined'?'Wait at the bakery':'Rejoin party';
  assert((await read('document.getElementById("membership").textContent')).includes(action));
  await verify(before);assert.deepEqual(await slots(),saved);
  console.log('PASS direct torso touch selected',before.actors.ally.name,'and offered',action,'without moving or committing a turn');
}
async function walk(dx,dy){
  await wait(visibleStick);await wait(idle);
  const initial=await read('({x:hero.x,y:hero.y})');
  const {x,y,w}=await read(`(()=>{
    const r=document.getElementById('joystick').getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width};
  })()`);
  const send=(type,...touchPoints)=>rpc('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',{x,y});
  try{
    await send('touchMove',{x:x+w*.37*dx,y:y+w*.37*dy});
    await wait('Math.hypot(hero.x-('+initial.x+'),hero.y-('+initial.y+'))>1.36');
  }finally{await send('touchEnd')}
  await wait(idle);
}
async function roundTrip(before){
  await read(`(()=>{
    const v=Board3D.view(),draw=v.drawStage;
    v.drawStage=(cam,...args)=>{window.roomLens=cam;return draw(cam,...args)};
    return true;
  })()`);
  const entry=await read('cam.xy(doorPoint(),1.1)');
  assert(await read('document.elementFromPoint('+entry.x+','+entry.y+')===canvas'),'Exterior doorway covered');
  await touch({x:entry.x,y:entry.y});
  const inside=await place('bakery');
  assert.deepEqual(inside.members,['hero','ally']);
  assert.deepEqual(inside.world.positions,{hero:{q:0,r:-1},ally:{q:1,r:-1}});
  await wait('!!window.roomLens');await shot('inside');
  const exit=await read(`(()=>{
    const c=document.querySelector('.e-field canvas'),b=c.getBoundingClientRect();
    const p=roomLens.xy({x:0,y:-2.32},.24),x=p.x+b.left,y=p.y+b.top;
    return {x,y,free:document.elementFromPoint(x,y)===c};
  })()`);
  assert(exit.free,'Interior doorway covered');
  await touch({x:exit.x,y:exit.y});await place('lane');
  const final=await street('returned together','threshold');
  assert.deepEqual([final.player.x,final.player.y],[2.7,2.22]);
  assert.deepEqual(final.world.events.slice(before.world.events.length).map(e=>e.what),['door','enter','exit']);
  assert.deepEqual(final.journal,before.journal);
  sameParty(before,final);
  console.log('PASS direct exterior and interior 3D taps brought both members to the corresponding landing once');
  return final;
}

async function upgraded(before){
  await replaceFixture(before);
  const joined=await street('0.13 → 0.14 recruited pair','joined');
  assert.deepEqual(joined,before);
  await selectCompanion(joined);await shot('ally-sheet');await tap('close');
  if(await read('!!document.querySelector("#allyMarker:not([hidden])")')){
    await tap('allyMarker');
    await wait('paused==="character" && document.querySelector("#viewAlly")?.getAttribute("aria-pressed")==="true"');
    await verify(joined);await tap('close');
    console.log('PASS name marker opened the same companion tab');
  }
  await walk(.72,.70);
  const moved=await street('after joystick movement','moved');
  assert(separation(joined.player,moved.player)>.9);
  assert(separation(joined.world.positions.ally,moved.world.positions.ally)>.3,'Companion did not follow');
  assert.deepEqual(moved.journal,joined.journal);
  sameParty(joined,moved);
  await checkpoint('both members after walking',moved);
  await street('joined position after reload');
  await tap('sheet');await tap('viewAlly');
  assert.equal(await read('document.querySelector(".summaryName strong").textContent'),moved.actors.ally.name);
  await tap('close');await verify(moved);
  console.log('PASS Sheet and the companion tab still select the same actor');

  await selectCompanion(moved);await tap('membership');await tap('close');
  const waiting=await street('waiting at bakery','waiting');
  assert.equal(waiting.invitation,'waiting');
  const clear=separation(moved.player,{x:1.1,y:.55})>.82;
  assert.deepEqual([waiting.world.waiting.x,waiting.world.waiting.y],clear?[1.1,.55]:[2.14,.48]);
  assert.equal(waiting.world.positions.ally,undefined);
  sameParty(before,waiting);
  await checkpoint('companion waiting at bakery',waiting);
  await street('waiting pose after reload');
  await walk(-1,0);
  const solo=await street('waiting companion stayed as player moved');
  assert(separation(solo.player,waiting.player)>.9);
  assert.deepEqual(solo.world.waiting,waiting.world.waiting);
  await selectCompanion(solo);await tap('membership');await tap('close');
  const together=await street('companion rejoined','rejoined');
  assert.equal(together.invitation,'joined');
  assert.equal(together.world.waiting,null);
  assert.equal(together.journal.length,joined.journal.length+2);
  sameParty(before,together);
  await checkpoint('rejoined pair',together);
  await street('rejoined pose after reload');
  const final=await roundTrip(together);
  await checkpoint('street after returning through doorway',final);
  await street('last restored street');
  sameParty(before,final);
  console.log('PASS identity, equipment, supplies, quest, clock, deadline and rolls survived movement, waiting, rejoining, visit and reload');
}
runFixture(suite);
