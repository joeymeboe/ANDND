'use strict';
// Disposable public tower snapshot. Only the setup skips the prior battle.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  p.setDefaultTimeout(5500);
  const errors=[];
  p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('unexpected request')});
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  const tap=async s=>{await p.locator(s).tap();assert.deepEqual(errors,[])};
  const walk=async(...items)=>{for(const i of items)await tap(i.startsWith('#')||i.includes('[')?i:'[data-exp='+i+']')};
  const read=()=>p.evaluate(()=>Bell.state);
  const open=async()=>{
    await p.locator('#opening').waitFor({state:'hidden'});
    if(await p.locator('#areaLane').isVisible())await tap('#areaLane');
  };
  const reload=async(old=undefined)=>{
    await p.reload();await open();await p.waitForFunction(()=>Bell.state&&!Bell.failed);
    if(old)assert.deepEqual(await read(),old);
  };
  await p.goto(pathToFileURL(process.env.GAME_HTML).href);await open();
  await p.evaluate(()=>{
    let s=Explore.upgrade(Party.upgrade(Party.attach(BellQuest.create({story:1},null,154),Characters.create(Characters.defaults('wizard')))));
    const step=(kind,extra={})=>{s=BellQuest.step(s,{kind,run:s.run,revision:s.revision,...extra})};
    const go=(kind,extra={})=>{step('explore',{intent:{kind,...extra},actorId:extra.actorId??'hero',area:s.world.place});if(s.world.walk)go('arrive')};
    step('recruit');go('give',{item:'copper',count:30});go('enter');go('up');go('box');go('loot',{item:'tally'});go('down');go('exit');go('give',{item:'tally'});
    s.story=2;s.hp=s.actors.hero.hp=27;s.actors.ally.hp=39;s.actors.hero.slots=s.book.slots=[4,3,0];go('visit');
    const body=JSON.stringify(BellSave.validate(s));
    localStorage.setItem(BellSave.key+'.'+s.revision%2,JSON.stringify({body,sum:BellSave.digest(body)}));
  });
  await reload();
  const merchant=()=>p.evaluate(()=>Explore.transactions(Bell.state,'merchant'));
  const shop='.e-sheet [data-exp=shop]',back='.e-sheet [data-exp=back]';
  const before=await read();
  await walk('menu','sheet','#viewAlly','#openBag',shop,'buy-goods');
  const offered=await p.locator('#exchangeNote').innerText();
  assert.match(offered,/Nell.*25 cp.*5 cp/);
  await walk('cancel',back,back);
  assert.equal(await p.locator('#viewAlly').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await read(),before);
  await reload(before);
  await walk('shop','select-ally','buy-goods');
  assert.equal(await p.locator('#exchangeNote').innerText(),offered);
  await walk('confirm');
  let s=await read();
  assert.equal(s.world.bags.ally.copper,5);assert.equal(s.world.bags.hero.copper,20);
  assert.equal(s.world.shop.copper,75);assert.equal(s.world.bags.ally.goods,1);
  assert.deepEqual((await merchant()).map(v=>v.kind),['buy']);
  await reload(s);
  await walk('menu','sheet','#viewAlly','#openBag');
  assert.match(await p.locator('.e-sheet').innerText(),/Last trade.*Nell.*25 cp/);
  await walk(shop,'sell-goods','confirm');
  s=await read();assert.equal(s.world.bags.ally.copper,17);assert.equal(s.world.bags.ally.goods,0);
  assert.equal(s.world.shop.copper,63);
  await reload(s);
  await walk('deliver','confirm');
  s=await read();assert.equal(s.world.tally,'merchant');
  await reload(s);
  assert.deepEqual((await merchant()).map(v=>v.kind),['buy','sell','deliver']);
  assert.equal(await p.locator('[data-exp=deliver]').count(),0);
  console.log('PASS 390×844 Character → Nell → Bags → Trade. Cancel → Back ×2 restores Nell. Direct Trade quote matches. Buy 25 cp, reload, sell via Bags 12 cp, reload, hand over tally, reload. Merchant sees three receipts.');
  await walk('home','#interact','#finish','#reward','#applyLevel','#close');
  s=await read();assert.equal(s.story,3);assert.equal(s.actors.hero.level,6);
  assert.equal(s.actors.hero.hp,33);assert.equal(s.actors.ally.hp,39);
  assert.deepEqual(s.actors.hero.slots,[4,3,1]);
  const journal=s.world.events.filter(e=>['report','merchant'].includes(e.what));
  const patrol=()=>walk('#explore','patrol','confirm','engage');
  await walk('#explore','patrol','cancel');assert.deepEqual(await read(),s);
  await walk('patrol','confirm','engage');
  const cast=async()=>{
    await walk('[data-tac=spells]');
    const spell='[data-do=spell][data-id=scorching-ray]';
    await p.locator(spell).evaluate(e=>Promise.all(e.closest('.drawer').getAnimations().map(a=>a.finished)));
    await walk(spell,'[data-do=choice]:text-is("3rd level")','[data-do=cast]','[data-unit=wolf]');
  };
  await cast();await reload(await read());await walk('[data-tac=confirm]');
  let f=await read();assert.equal(f.world.patrol.hp,13);
  assert.deepEqual(f.actors.hero.slots,[4,3,0]);
  await walk('[data-tac=pause]','[data-tac=choose-withdraw]','[data-tac=confirm]','#return');
  f=await read();await reload(f);
  await walk('#sheet','#rest','#longRest','#takeLong','#close');
  const r=await read();assert.equal(r.actors.hero.level,6);
  assert.deepEqual(r.actors.hero.slots,[4,3,3]);assert.equal(r.world.clock-f.world.clock,28800);
  assert.equal(r.world.patrol.hp,13);
  await patrol();assert.equal((await read()).battle.units.wolf.hp,13);
  await cast();await walk('[data-tac=confirm]','#return');
  const v=await read();await reload(v);
  assert.equal(v.world.patrol.hp,0);assert.equal(v.story,3);assert.equal(v.world.place,'lane');
  for(const key of ['milestone','approach','route','foe','enemies'])assert.deepEqual(v[key],s[key]);
  assert.deepEqual(v.world.events.filter(e=>['report','merchant'].includes(e.what)),journal);
  assert.equal(journal.length,2);assert.deepEqual(v.actors.hero.slots,[4,3,2]);assert.deepEqual(errors,[]);
  console.log('PASS report → level 6 (+1 slot, HP 27→33, ally 39) → cancel patrol → deploy → reload preview → spend new slot → withdraw → reload → long rest restores 3 slots → resume 13 HP wolf → win → reload Bell Lane. One milestone, report and delivery.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

