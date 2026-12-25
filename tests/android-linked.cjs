// Isolated API 35 emulator, two disposable test-signed builds only.
// node tests/android-linked.cjs emulator-#### OLD.apk NEW.apk
'use strict';
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {guard,launch,dismissTutorial,read,wait,tap,touch,stop,snapshot,replaceFixture,runFixture,shot}=require('./android-controls.cjs');
const {screen,sq,action,current,selection}=require('./android-area-play.cjs');
const ready=()=>wait('!!document.querySelector(".sq-board canvas")&&!!SquareUI.current?.surface.cam');
const at=f=>wait('AreaUI.vault.current.board.floor==='+JSON.stringify(f)+'&&!AreaUI.vault.current.board.walk&&!AreaUI.vault.current.board.battle');
const turn=id=>wait('AreaUI.vault.current.board.battle?.active==='+JSON.stringify(id));
async function restart(label){
  const data=await selection(),live=await snapshot();
  await delay(2000);await stop(live);await screen(data.mode==='board'?'board':'read');
  assert.deepEqual(await selection(),data);
  console.log('PASS exact force-stop recovery',label);
}
async function press(selector){
  const root=selector.includes('[data-do=')?'document.querySelector(".t-overlay")?.firstElementChild?.shadowRoot?':'document';
  const match=root+'.querySelector('+JSON.stringify(selector)+')';
  await wait('!!'+match+'&&!!'+match+'.getClientRects().length&&!'+match+'.disabled');
  const point=await read('(()=>{const e='+match+';e.scrollIntoView({block:"nearest"});const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()');
  await touch(point,180);
}
const command=x=>press('[data-tac="'+x+'"]');
const target=()=>press('.t-field .sq-cell[data-unit=guardian]');
async function fighter(q,r){
  await turn('ally');await command('move');
  await press('.t-field .sq-cell[data-q="'+q+'"][data-r="'+r+'"]');
  await command('confirm');
  for(let n=0;n<2;n++){await command('strike');await target();await command('confirm')}
}
async function wizard(save){
  await turn('hero');await command('spells');await press('[data-do=spell][data-id=magic-missile]');
  await press('fieldset [data-do=choice]:last-child');await press('[data-do=cast]');await target();
  const before=(await current()).board;
  assert.equal(before.battle.aim.slot,3);
  assert.deepEqual(before.battle.aim.targets,['guardian']);
  if(save)await restart('pending third-level spell');
  await command('confirm');
  assert.equal((await current()).board.actors.hero.slots[2],before.actors.hero.slots[2]-1);
}
runFixture(async()=>{
  guard('0.17','0.18');
  await launch();await dismissTutorial();await screen('shelf');await tap('beacon');await ready();
  const old=await selection();
  await restart('0.17 Beacon Watch before upgrade');await ready();
  await replaceFixture(await snapshot());await ready();
  assert.deepEqual(await selection(),old);
  console.log('PASS 0.17 to 0.18 upgrade with play and map unchanged');
  await sq('exit');await screen('read');await tap('areaMenu');await tap('areaHome');await screen('shelf');
  // Only the random seed for the new play is fixed. All commands use real
  // control coordinates, including the Android WebView after each restart.
  await read(`(()=>{const fn=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>{if(a instanceof Uint32Array&&a.length===1){
      crypto.getRandomValues=fn;a[0]=7;return a}return fn(a)};return true})()`);
  await tap('floodgate');await screen('read');await action('talk');
  await tap('areaBoard');await ready();await at('quay');
  assert.equal((await current()).board.startSeed,7);await shot('wharf');
  await sq('engage');await fighter(3,2);await command('end');await wizard(true);await at('quay');
  assert.equal((await current()).play.cleared,false);
  await sq('go-enter');await at('works');await ready();await shot('gears');
  await sq('take');await at('works');assert.equal((await current()).board.itemOwner,'hero');
  await restart('collected crank');await ready();await sq('go-ascend');await at('loft');await ready();await shot('loft');
  await sq('engage');await wizard(false);await command('end');await fighter(6,3);await at('loft');
  assert.equal((await current()).play.cleared,false);
  await sq('go-descend');await at('works');await sq('go-leave');await at('quay');
  assert.equal((await current()).play.history.filter(h=>h.action.verb==='victory').length,1);
  await sq('exit');await screen('read');await action('talk');await action('finish');
  await restart('pending ending');await action('confirm');
  assert.equal((await current()).play.ending,'market');await action('talk');
  await restart('completed play');assert.deepEqual((await selection()).slots[0],old.slots[0]);
  console.log('PASS both 5e encounters, full round trip, one victory, final conversation and intact older play offline');
});
