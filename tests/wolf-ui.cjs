// Exercise the release HTML with touch events and real rolls. Inspect the board
// for tap coordinates and assertions only. Never force a hit or a reaction.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {pathToFileURL}=require('node:url');
const portrait={width:390,height:844}, landscape={width:844,height:390};

async function exercise(p){
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  p.on('request',r=>{if(!/^(file|data):/.test(r.url()))errors.push(r.url())});
  p.setDefaultTimeout(15000);
  const wait=fn=>p.waitForFunction(fn);
  const tap=selector=>p.locator(selector).tap();
  const open=id=>tap('[data-id="'+id+'"]');
  const preview=()=>tap('[data-do=cast]');
  const shot=async name=>{
    if(!process.env.WOLF_SHOTS)return;
    fs.mkdirSync(process.env.WOLF_SHOTS,{recursive:true});
    await p.waitForTimeout(240);
    await p.screenshot({path:path.join(process.env.WOLF_SHOTS,name+'.png')});
  };
  const rotate=async size=>{
    await p.setViewportSize(size);
    await p.waitForFunction(({width,height})=>cam.w===width&&cam.h===height&&!dirty,size);
  };
  const cell=async (q,r)=>{
    const point=await p.evaluate(([q,r])=>{
      const {x,y}=cam.xy(game.battle.cellAt(q,r));
      return {x,y,hit:document.elementFromPoint(x,y)?.id};
    },[q,r]);
    assert.equal(point.hit,'world','Unreachable hex '+q+','+r);
    await p.touchscreen.tap(point.x,point.y);
  };
  const snapshot=()=>p.evaluate(()=>{
    const b=game.battle, d=b.duel, hex=c=>[c.q,c.r];
    return {wizard:d.wizard,hp:d.hp,foe:d.foe,action:d.action,bonus:d.bonus,
      turn:b.turn,budget:b.budget,slots:d.book.slots,counts:d.book.counts,
      current:hex(b.current),wolf:hex(b.wolf),route:b.route.map(hex),pins:b.pins.map(hex)};
  });
  const idle=()=>wait(()=>!game.battle.duel.phase&&!game.steps.length&&!dirty);
  const street=()=>p.evaluate(()=>[hero.x,hero.y,story,localStorage.getItem(SpellPractice.key)]);
  await p.goto(pathToFileURL(path.resolve(__dirname,'../ANDND-Play.html')).href);
  await wait(()=>document.getElementById('opening').hidden);
  const before=await street();
  await tap('#combat');
  await idle();
  const fresh=await snapshot();
  assert.deepEqual([fresh.wizard,fresh.hp,fresh.foe,fresh.action,fresh.bonus,
    fresh.turn,fresh.budget,fresh.slots,fresh.counts],[true,32,37,true,true,1,6,[4,3,2],{}]);
  await shot('grid');
  await cell(1,-2);await tap('#pin');await cell(1,-1);
  const planned=await snapshot();
  assert.deepEqual(planned,{...fresh,pins:[[1,-2]],route:[[1,-2],[1,-1]]});
  await tap('#undo');
  assert.deepEqual((await snapshot()).route,planned.pins);
  await cell(1,-1);await rotate(landscape);
  assert.deepEqual(await snapshot(),planned);
  await shot('route-wide');await tap('#move');
  await wait(()=>!game.steps.length&&!game.battle.route.length);
  const walked=await snapshot();
  assert.deepEqual(walked,{...fresh,budget:4,current:[1,-1]});
  await rotate(portrait);

  await tap('#castList');
  assert.equal(await p.locator('[data-do=refill]').count(),0);
  await tap('[data-do=sort]');await tap('[data-order=recent]');
  await tap('[data-do=filter]');
  await p.getByRole('button',{name:'Level 1',exact:true}).tap();
  await tap('[data-do=apply]');
  assert.equal(await p.locator('[data-id=misty-step]').count(),0);
  await shot('spell-list');
  await open('magic-missile');await preview();
  await p.locator('#castCancel').waitFor();
  assert.deepEqual(await snapshot(),walked,'A preview must be free');
  await shot('spell-preview');await tap('#castCancel');
  assert.deepEqual(await snapshot(),walked,'Cancel must not spend a slot or count a cast');
  await tap('#castList');await tap('[data-do=clear]');
  await open('magic-missile');await preview();await tap('#castConfirm');await idle();
  const cast=await snapshot();
  assert(cast.foe>=22&&cast.foe<=31,'Three darts should deal 6 to 15 damage');
  assert.deepEqual(cast,{...walked,foe:cast.foe,action:false,slots:[3,3,2],counts:{'magic-missile':1}});

  await tap('#turn');
  await wait(()=>game.battle.turn===2||game.battle.duel.phase?.kind==='reaction');
  if(await p.evaluate(()=>game.battle.duel.phase?.kind==='reaction')){
    await shot('shield-choice');await tap('#skipShield');
  }
  await wait(()=>game.battle.turn===2&&!game.battle.duel.phase);
  const turn2=await snapshot();
  assert.notDeepEqual(turn2.wolf,walked.wolf,'The wolf should pursue the wizard');
  assert(turn2.hp>0&&turn2.hp<=fresh.hp);
  assert.deepEqual(turn2.slots,cast.slots);
  assert(turn2.action&&turn2.bonus);
  await shot('turn-two');

  await tap('#castList');
  assert.equal(await p.locator('[data-id]').first().getAttribute('data-id'),'magic-missile');
  await open('misty-step');await preview();
  // The wolf may have knocked Elara prone. A teleport still costs no walking movement.
  const target=await p.evaluate(()=>{
    const b=game.battle;
    const distance=(a,c)=>Math.max(Math.abs(a.q-c.q),Math.abs(a.r-c.r),Math.abs(a.q+a.r-c.q-c.r));
    const c=b.cells.find(c=>{
      const {x,y}=cam.xy(c);
      return !c.block&&distance(c,b.wolf)>2&&distance(c,b.current)>1&&
        distance(c,b.current)<=6&&document.elementFromPoint(x,y)?.id==='world';
    });
    return c&&[c.q,c.r];
  });
  assert(target,'No empty teleport hex in range');
  await cell(...target);await shot('teleport-preview');
  assert.deepEqual(await snapshot(),turn2);
  await tap('#castConfirm');await idle();
  const teleported=await snapshot();
  assert.deepEqual(teleported,{...turn2,current:target,bonus:false,slots:[3,2,2],
    counts:{'magic-missile':1,'misty-step':1}});
  await tap('#castList');await open('magic-missile');
  assert(await p.locator('[data-do=cast]').isDisabled());
  assert((await p.locator('.next').textContent()).trim().length>0);
  await shot('casting-limit');
  await tap('[data-do=back][aria-label=Close]');await open('fire-bolt');
  assert(await p.locator('[data-do=cast]').isEnabled());
  // A critical cantrip could finish the duel. Cancel so retry remains testable.
  await preview();await tap('#castCancel');
  assert.deepEqual(await snapshot(),teleported);

  await tap('#pause');await tap('#resume');assert.deepEqual(await snapshot(),teleported);
  await tap('#pause');await tap('#retry');await idle();
  const retry=await snapshot();
  assert.deepEqual(retry,{...fresh,counts:retry.counts});
  await tap('#pause');await tap('#retreat');
  await wait(()=>!game.battle&&paused==='');
  assert.deepEqual(await street(),before,'Duel changed the street or practice save');
  assert.deepEqual(errors,[]);
  console.log('Offline wolf duel passed movement, rotation, spell filters, cancellation, live slots, pursuit, teleport, turn restrictions and retry.');
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    await exercise(await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:portrait}));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
