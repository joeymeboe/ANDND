// API 35 disposable profiles only. Use two debug fixtures with one TEST signer.
// node tests/android-grid-017.cjs emulator-#### OLD.apk NEW.apk
'use strict';
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {guard,launch,dismissTutorial,read,wait,tap,touch,stop,snapshot,replaceFixture,runFixture}=require('./android-controls.cjs');
const {screen,sq}=require('./android-area-play.cjs');
const ready=()=>wait('!!document.querySelector(".sq-board canvas")&&!!SquareUI.current?.surface.cam');
const state=()=>read('AreaUI.vault.current.board');
const preference='localStorage.getItem("andnd.square.stick")';
async function walk(q,r){
  const p=await read(`(()=>{
    const s=SquareUI.current.surface,board=document.querySelector('.sq-board'),canvas=board.querySelector('canvas');
    const box=board.getBoundingClientRect(),dest=s.cam.xy(s.xy({q:${q},r:${r}}));
    const rect=node=>{const b=node.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
    window.gridTrace=[];
    function record(){
      const root=document.querySelector('.sq-root'),b=document.querySelector('.sq-board'),c=SquareUI.current.surface;
      const point=c.cam.xy(c.xy({q:1,r:2}));
      gridTrace.push({walking:!!SquareUI.current.state.walk,layout:[...rect(b),...rect(b.querySelector('canvas')),point.x,point.y],
        unwanted:!!root.querySelector('.sq-pad,[data-sq=stick]')||/walking|joystick|d-?pad/i.test(root.innerText)});
      window.gridFrame=requestAnimationFrame(record);
    }
    record();
    return {x:box.x+dest.x,y:box.y+dest.y};
  })()`);
  await touch(p);
  await wait('gridTrace.some(t=>t.walking)&&!SquareUI.current.state.walk');
  const trace=await read('(cancelAnimationFrame(window.gridFrame),gridTrace)');
  assert.deepEqual((await state()).positions.hero,{q,r});
  assert(!trace.some(t=>t.unwanted));
  const drift=Math.max(...trace.flatMap(t=>t.layout.map((n,i)=>Math.abs(n-trace[0].layout[i]))));
  assert(drift<=0.5);
  console.log('PASS Android', (await state()).floor, trace.length,'frames, maximum drift',drift,'CSS px');
}
runFixture(async()=>{
  guard('0.16','0.17');
  await launch();await dismissTutorial();await screen('shelf');await tap('beacon');await ready();
  for(let n=0;n<2&&await read(preference)!=='1';n++){
    await sq('menu');await sq('stick');
  }
  assert.equal(await read(preference),'1');
  const first=await state();
  // WebView persists localStorage asynchronously. Prove the opt-in already
  // survived a real 0.16 restart before measuring what the upgrade changes.
  await delay(2500);await stop();await ready();
  assert.equal(await read(preference),'1');
  assert(await read('!!document.querySelector(".sq-pad:not([hidden])")'));
  assert.deepEqual(await state(),first);
  console.log('PASS restored 0.16 preference and board on cold launch before upgrade');
  await replaceFixture(await snapshot());
  await ready();assert.deepEqual(await state(),first);
  assert.equal(await read(preference),'1');
  await sq('menu');
  assert(!await read('!!document.querySelector(".sq-pad,[data-sq=stick],#joystick:not([hidden])")'));
  await sq('resume');
  console.log('PASS in-place upgrade from 0.16 retains the saved board, ignores the old grid stick preference');
  await walk(0,0);
  await sq('go-enter');
  await wait('SquareUI.current.state.floor==="room"&&!SquareUI.current.state.walk');
  await walk(0,3);
  const after=await state();
  await stop();await ready();assert.deepEqual(await state(),after);
  console.log('PASS force-stop and exact board recovery in the watch room');
});
