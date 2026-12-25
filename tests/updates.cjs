// Offline touch regression for the generated 0.2 game. Drive the UI exclusively.
// Read the projection to aim taps and inspect state to verify what was committed.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'evidence', 'v02');
const portrait = {width:412, height:820}, landscape = {width:864, height:384};
fs.mkdirSync(output, {recursive:true});

async function exercise(page) {
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  page.on('request', request => {
    if (!/^(data|file):/.test(request.url())) errors.push(request.url());
  });
  page.setDefaultTimeout(12000);
  const wait = condition => page.waitForFunction(condition);
  const go = id => page.locator('#'+id).tap();
  const shot = async name => {
    await wait(() => !dirty);
    await page.screenshot({path:path.join(output, name+'.png')});
  };
  const rotate = async size => {
    await page.setViewportSize(size);
    await page.waitForFunction(({width,height}) => cam.w === width && cam.h === height && !dirty, size);
  };
  const tap = async (a,b) => {
    const point = await page.evaluate(([a,b]) => {
      const p = cam.xy(game.battle ? game.battle.cellAt(a,b) : {x:a,y:b});
      return {...p, hit:document.elementFromPoint(p.x,p.y)?.id};
    }, [a,b]);
    assert.equal(point.hit, 'world', 'Expected a clear tap at '+JSON.stringify(point));
    await page.touchscreen.tap(point.x, point.y);
  };
  const street = () => page.evaluate(() => ({
    x:hero.x, y:hero.y, story, planning:Travel.isPlanning(),
    waypoints:game.waypoints, preview:game.preview, moving:!!game.steps.length
  }));
  const duel = () => page.evaluate(() => {
    const b = game.battle, d = b.duel, hex = c => [c.q,c.r];
    return {
      hp:d.hp, foe:d.foe, guard:d.guard, action:d.action, current:hex(b.current),
      wolf:hex(b.wolf), pins:b.pins.map(hex), route:b.route.map(hex), turn:b.turn, steps:b.budget
    };
  });
  const settled = () => wait(() => !game.steps.length && Math.hypot(cam.x-hero.x*.81, cam.y-hero.y-.65)<.005);
  const closeTo = (a,b) => assert(Math.hypot(a.x-b.x,a.y-b.y)<.04,
    'Unexpected destination '+JSON.stringify([a,b]));
  const dragStick = async () => {
    const {x,y,width,height} = await page.locator('#stick').boundingBox();
    const session = await page.context().newCDPSession(page);
    try {
      for (const [type,offset] of [['touchStart',.5],['touchMove',.85],['touchEnd',null]]) {
        const touchPoints = offset === null ? [] : [{x:x+width*offset,y:y+height/2}];
        await session.send('Input.dispatchTouchEvent', {type,touchPoints});
        await page.waitForTimeout(150);
      }
    } finally { await session.detach(); }
  };
  await page.goto(pathToFileURL(path.join(root,'ANDND-Play.html')).href);
  await wait(() => document.getElementById('opening').hidden);
  assert(await page.locator('#stick').isVisible(), 'Thumbstick should be available at startup');
  const initial = await street();
  await go('route');
  assert(await page.locator('#routeMove').isDisabled());
  await tap(-1.8,1.3);
  await tap(.45,1.8);
  const two = await street();
  assert.equal(two.waypoints.length,2);
  await tap(2.75,1.8); // The direct line would cross Mara's footprint.
  const three = await street();
  assert.equal(three.waypoints.length,3);
  assert(three.preview.length > three.waypoints.length, 'Expected a detour around Mara');
  assert(three.planning && !three.moving);
  closeTo(three,initial);
  const baker = await page.evaluate(() => ({x:mara.x,y:mara.y}));
  let from = initial;
  for (const to of three.preview) {
    const dx=to.x-from.x, dy=to.y-from.y;
    const t=Math.max(0,Math.min(1,((baker.x-from.x)*dx+(baker.y-from.y)*dy)/(dx*dx+dy*dy||1)));
    assert(Math.hypot(from.x+t*dx-baker.x,from.y+t*dy-baker.y)>.805, 'Preview crossed the baker');
    from=to;
  }
  await go('routeUndo');
  assert.deepEqual(await street(),two,'Undo should remove the entire last leg, including bends');
  await tap(2.75,1.8);
  await shot('route');
  await rotate(landscape);
  assert.deepEqual(await street(),three,'Rotation lost the route');
  await shot('route-wide');
  await go('routeMove');
  await wait(() => !Travel.isPlanning() && game.steps.length);
  await settled();
  closeTo(await street(),three.waypoints.at(-1));
  await rotate(portrait);
  // Direct taps still work while the stick is visible.
  await tap(.4,-.2);
  await settled();
  closeTo(await street(),{x:.4,y:-.2});
  await go('route'); await tap(-2,4.5); await go('routeCancel');
  assert(!(await street()).planning);
  await go('route'); await tap(-2,4.5); await dragStick();
  const interrupted=await street();
  assert(!interrupted.planning && !interrupted.preview.length && interrupted.x>.4);
  await settled();
  await go('route'); await tap(-2,4.5); await tap(1,-2.4); await go('routeMove');
  await wait(() => game.steps.length && hero.y>.05);
  await dragStick();
  const stopped = await street();
  assert(!stopped.moving && !stopped.planning && stopped.y>-2);
  await settled();
  closeTo(await street(),stopped);
  console.log('Walk, preview, clearance, undo, rotation, execution, cancel and stick interruptions passed.');

  // A real quest state makes the return-to-street checks meaningful.
  await go('interact'); await go('accept');
  await settled();
  const home=await street();
  assert.equal(home.story,1);
  await go('pause');await go('fight'); // Classic sparring now lives in the pause menu.
  const fresh=await duel();
  assert.deepEqual(fresh,{hp:18,foe:14,guard:false,action:true,current:[0,-2],wolf:[0,1],
    pins:[],route:[],turn:1,steps:4});
  assert(await page.locator('#pulse').isDisabled());
  assert(await page.locator('#spark').isEnabled());
  await shot('combat');
  await tap(0,1); // Occupied.
  assert.deepEqual(await duel(),fresh);
  await tap(1,-2); await go('pin'); await tap(1,-1);
  const planned = await duel();
  assert.deepEqual(planned.route,[[1,-2],[1,-1]]);
  assert.deepEqual(planned.pins,[[1,-2]]);
  assert.deepEqual(planned.current,fresh.current);
  assert.equal(planned.steps,4);
  assert(await page.locator('#guard').isHidden());
  await go('undo');
  assert.deepEqual((await duel()).route,planned.pins);
  await tap(1,-1); await rotate(landscape);
  assert.deepEqual(await duel(),planned);
  await shot('combat-plan');
  await go('move');
  await wait(() => !game.steps.length && !game.battle.route.length);
  const walked=await duel();
  assert.equal(walked.steps,2);
  assert.deepEqual(walked.current,[1,-1]);
  assert.deepEqual(walked.pins,[]);
  assert(walked.action);
  await go('guard');
  await wait(() => !game.battle.duel.phase && game.battle.duel.guard);
  assert(await page.locator('#spark').isDisabled());
  await shot('guard');
  await go('turn');
  await wait(() => game.battle.duel.enemy);
  assert(await page.locator('#turn').isDisabled());
  await go('pause');
  await wait(() => paused==='menu');
  const frozen=await page.evaluate(() => game.battle.duel.phase?.elapsed);
  assert.notEqual(frozen,undefined,'Expected an active enemy turn');
  await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => game.battle.duel.phase?.elapsed),frozen);
  await go('resume');
  await wait(() => game.battle.turn===2);
  const guarded=await duel();
  assert.deepEqual([guarded.hp,guarded.foe,guarded.steps,guarded.action,guarded.guard],[18,11,4,true,false]);
  assert.notDeepEqual(guarded.wolf,walked.wolf);
  assert(await page.locator('#pulse').isEnabled());
  await rotate(portrait);
  await go('spark');
  await wait(() => !game.battle.duel.phase && !game.battle.duel.action);
  assert.equal((await duel()).foe,7);
  assert(await page.locator('#pulse').isDisabled());
  await go('turn');
  await wait(() => game.battle.turn===3);
  assert.equal((await duel()).hp,13);
  await go('pulse');
  await wait(() => paused==='result');
  assert.equal(await page.locator('#modal h2').textContent(),'The wolf retreats');
  assert.match(await page.locator('#modal').textContent(),/3 turns · 13 \/ 18/);
  await shot('victory');
  await go('return');
  assert.deepEqual(await street(),home);
  console.log('Combat preview, pin, undo, move, guard, enemy turn, pause, Spark, Pulse and victory passed.');

  // Enter the demo via Pause too. Retry after spending an action, then pass
  // four turns without guarding to check the loss and the rematch flow.
  await go('pause'); await go('fight'); await go('spark');
  await wait(() => game.battle.duel.foe===10);
  await go('pause'); await go('retry');
  assert.deepEqual(await duel(),fresh);
  for (let turn=1;turn<=4;turn++) {
    assert.equal((await duel()).hp,18-5*(turn-1));
    await go('turn');
    await page.waitForFunction(t => paused==='result'||game.battle?.turn===t+1,turn);
  }
  assert.equal(await page.locator('#modal h2').textContent(),'You yield');
  assert.match(await page.locator('#modal').textContent(),/4 turns · 0 \/ 18/);
  await shot('defeat');
  await go('again');
  assert.deepEqual(await duel(),fresh);
  await go('pause'); await go('retreat');
  assert.deepEqual(await street(),home);
  await page.reload();
  await wait(() => document.getElementById('opening').hidden);
  assert.deepEqual(await street(),home);
  assert.deepEqual(errors,[]);
  console.log('Loss, retry, rematch, return, quest persistence and offline checks passed.');
}

(async()=>{
  const browser=await chromium.launch({
    executablePath:process.env.CHROME||undefined,
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  });
  try {
    const page=await browser.newPage({viewport:portrait,offline:true,hasTouch:true,isMobile:true});
    await exercise(page);
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
