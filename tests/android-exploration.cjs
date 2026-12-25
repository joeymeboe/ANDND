// Offline API 35 lifecycle checks for disposable debuggable fixtures only.
// Pin the test signing identity and use the original 0.10 and new game HTML.
// node tests/android-exploration.cjs emulator-#### OLD.apk (prepare Shield)
// node tests/android-exploration.cjs emulator-#### OLD.apk NEW.apk (update)
// Append --installed after the native installer has upgraded the profile.
// Append --fresh on a different, empty profile with the new fixture installed.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const [serial,prior,next,mode]=process.argv.slice(2),sdk=process.env.ANDROID_HOME;
const pkg='io.joey.briarwick',shots=process.env.BELL_QA_SHOTS;
const run=(bin,...args)=>execFileSync(bin,args,{maxBuffer:24*1024*1024,timeout:30000});
const adb=(...args)=>run(path.join(sdk,'platform-tools/adb'),'-s',serial,...args);
const shell=(...args)=>adb('shell',...args).toString().trim();
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=file=>hash(fs.readFileSync(file));
const installed=()=>hash(adb('exec-out','cat',shell('pm','path',pkg).replace(/^package:/,'')));
function guard(){
  assert.match(serial,/^emulator-\d{4,5}$/);
  assert.match(process.env.ANDND_TEST_CERT_SHA256,/^[a-f\d]{64}$/i);
  assert.notEqual(process.env.ANDND_TEST_CERT_SHA256.toLowerCase(),'df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26');
  console.log('Disposable SHA-256',process.env.ANDND_TEST_CERT_SHA256);
  if(next)run('bash',path.join(__dirname,'android-emulator.sh'),'--check',prior,next);
  const tools=path.join(sdk,'build-tools/35.0.0');
  for(const [apk,v] of [[prior,'0.10'],[next,'0.11']]){
    if(!apk)continue;
    const info=run(path.join(tools,'aapt2'),'dump','badging',apk).toString();
    assert(info.includes("versionName='"+v+"'")&&info.includes('application-debuggable'));
    assert(info.includes("package: name='"+pkg+"'")&&!info.includes('android.permission.INTERNET'));
    const cert=run(path.join(tools,'apksigner'),'verify','--print-certs',apk).toString();
    assert.equal(cert.match(/^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$/m)[1],process.env.ANDND_TEST_CERT_SHA256.toLowerCase());
    const html=hash(run('unzip','-p',apk,'assets/ANDND-Play.html'));
    if(v==='0.10')assert.equal(html,hash(run('unzip','-p',path.join(__dirname,'../ANDND-0.10.apk'),'assets/ANDND-Play.html')));
    else assert.equal(html,digest(path.join(__dirname,'../ANDND-Play.html')));
    console.log('Fixture',v,'APK',digest(apk),'game HTML',html);
  }
  assert.match(adb('emu','avd','name').toString(),/^ANDND_TEST_/);
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  assert(mode===undefined||['--fresh','--installed'].includes(mode)&&next);
  const baseline=mode?next:prior;
  assert.equal(installed(),digest(baseline));
  console.log('PASS offline API 35 emulator, disposable signer and installed byte match',path.basename(baseline));
}
let socket,port,seq=0;
async function until(fn,label){
  let error;const start=Date.now();
  while(Date.now()-start<26000){
    try{const v=await fn();if(v)return v}catch(e){error=e}
    await delay(120);
  }
  throw Error(label+' timed out '+(error?.message||''));
}
function rpc(method,params){
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const s=socket;
    const timer=setTimeout(()=>{s.removeEventListener('message',handle);reject(Error('No reply for '+method))},5000);
    function handle({data}){
      const r=JSON.parse(data);
      if(r.id!==id)return;
      s.removeEventListener('message',handle);clearTimeout(timer);
      if(r.error)reject(Error(r.error.message));else resolve(r.result);
    }
    s.addEventListener('message',handle);
    s.send(JSON.stringify({method,params,id}));
  });
}
async function read(expression){
  const {result,exceptionDetails}=await rpc('Runtime.evaluate',{expression,returnByValue:true});
  if(exceptionDetails)throw Error(result.description||exceptionDetails.text);
  return result.value;
}
const wait=exp=>until(()=>read(exp),exp);
function disconnect(){
  if(socket){socket.close();socket=null}
  if(port){adb('forward','--remove','tcp:'+port);port=null}
}
async function launch(){
  shell('am','start','-W','-n',pkg+'/.MainActivity');
  const pid=shell('pidof',pkg);
  await delay(650);
  assert.match(pid,/^\d+$/);
  port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim();
  const page=await until(async()=>{
    const res=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)});
    return (await res.json()).find(p=>p.url==='https://appassets.androidplatform.net/ANDND-Play.html');
  },'fixture WebView');
  const url=new URL(page.webSocketDebuggerUrl);
  assert.equal(url.host,'127.0.0.1:'+port);
  socket=new WebSocket(url);
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error('WebView handshake failed')),7000);
    socket.onopen=()=>{clearTimeout(timeout);resolve()};
    socket.onerror=()=>{clearTimeout(timeout);reject(Error('WebView connection failed'))};
  });
  await wait('window.localAndroid && document.getElementById("opening").hidden && !dirty');
  assert.equal(await read('typeof window.BellDisk'),'object');
}
async function shot(name){
  if(!shots)return;
  fs.mkdirSync(shots,{recursive:true});
  // DOM state is restored before the Android compositor replaces the splash.
  await rpc('Runtime.evaluate',{awaitPromise:true,expression:
    'new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))'});
  await delay(650);
  fs.writeFileSync(path.join(shots,'android-'+name+'.png'),adb('exec-out','screencap','-p'));
}
const tap=id=>select("#"+id);
async function select(id){
  const point=await until(()=>read('(()=>{const t=document.querySelector('+JSON.stringify(id)+')||modal.firstElementChild?.shadowRoot?.querySelector('+JSON.stringify(id)+');if(!t||t.disabled||!t.getClientRects().length)return; t.scrollIntoView({block:"nearest"});const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()'),id);
  await touch(point);
}
async function touch(point){
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await delay(110);
}
const snapshot=()=>read('Bell.state');
async function verify(expected){
  assert.deepEqual(await snapshot(),expected);
  assert.equal(await read('!!Bell.failed'),false);
}
async function stop(expected){
  disconnect();
  shell('am','force-stop',pkg);
  await launch();
  if(expected)await verify(expected);
}
// Dismiss only Android's own first-launch full-screen tutorial, synchronously.
// A late tap from another process could otherwise land on the world after a restart.
async function dismissTutorial(){
  await delay(3000);
  const tree=()=>adb('exec-out','uiautomator','dump','/dev/tty').toString();
  const view=tree();
  if(!view.includes('text="Viewing full screen"'))return;
  const ok=view.match(/<node [^>]+>/g).find(n=>n.includes('text="Got it"')&&
    n.includes('package="android"')&&n.includes('resource-id="android:id/ok"'));
  assert(ok,'Expected the fullscreen tutorial dismissal');
  const [,a,b,c,d]=ok.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number);
  shell('input','tap',String((a+c)>>1),String((b+d)>>1));
  await delay(600);
  assert(!tree().includes('text="Viewing full screen"'));
}
const control=id=>select('[data-tac="'+id+'"]');
const tile=(q,r)=>select('[data-tac="tile"][data-q="'+q+'"][data-r="'+r+'"]');
async function command(...intents){
  // Use the real command writer. Script sequences with no artificial animation
  // delays where the test needs to interrupt a pending automatic decision.
  const result=await read('('+JSON.stringify(intents)+').every(i=>Bell.tactic(i))');
  assert(result,'Tactical decision was rejected');
  return snapshot();
}
const act=(action,props={})=>({kind:'act',aim:{action,...props}});
const end=act('end');

async function checkpoint(label,expected=undefined){
  const before=expected||await snapshot();
  const slots=await read('[BellDisk.read(0),BellDisk.read(1)]');
  assert(slots.some(v=>v&&JSON.parse(JSON.parse(v).body).revision===before.revision));
  const options=await read('BellQuest.choices(Bell.state)');
  await stop(before);
  const restored=await read('[BellDisk.read(0),BellDisk.read(1)]');
  assert.deepEqual(restored,slots,'The save generations changed during '+label);
  assert.deepEqual(await read('BellQuest.choices(Bell.state)'),options,'Next choices changed at '+label);
  console.log('PASS force-stop',label,'revision',before.revision,'slot hashes',...slots.map(hash));
  return before;
}
// The installer confirmation may remain above MainActivity after replacement.
// Open only the named fixture after the installed bytes have been checked.
async function openInstalled(){
  const xml=adb('exec-out','uiautomator','dump','/dev/tty').toString();
  if(!xml.includes('text="App installed."')||!xml.includes('text="ANDND"'))return;
  const button=xml.match(/<node [^>]+>/g)?.find(n=>n.includes('text="Open"')&&
    /package="com\.(google\.)?android\.packageinstaller"/.test(n));
  if(!button)return;
  const [,x,y,a,b]=button.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number);
  shell('input','tap',String((x+a)>>1),String((y+b)>>1));
  await delay(1200);
}

async function checkBoard(label){
  const probe=await until(()=>read(`(()=>{
    const canvas=document.querySelector('.t-board3d canvas');
    if(!canvas||!canvas.clientWidth||!canvas.clientHeight)return;
    const gl=canvas.getContext('webgl')||canvas.getContext('webgl2');
    if(!gl||gl.isContextLost())return;
    const cells=[...document.querySelectorAll('.t-hex[data-tac="tile"]')];
    if(cells.length!==39)return;
    return {size:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      depth:gl.getParameter(gl.DEPTH_BITS),enabled:gl.isEnabled(gl.DEPTH_TEST),
      cells:new Set(cells.map(node=>node.dataset.q+','+node.dataset.r)).size};
  })()`),label+' 3D board');
  assert(probe.enabled&&probe.depth>0&&probe.size.every(n=>n>0));
  assert.equal(probe.cells,39);
  console.log('PASS',label,'WebGL depth buffer and 39 projected cells',probe);
  await shot(label);
}
async function turnCamera(){
  const initial=await snapshot();
  const shape='document.querySelector(\'.t-board3d polygon[data-q="0"][data-r="1"]\').getAttribute("points")';
  const coords=await read(shape);
  const [x,y,step]=await read(`(()=>{
    const r=document.querySelector('.t-board3d svg.t-board').getBoundingClientRect();
    return [r.left+r.width*.37,r.top+r.height/2,r.width*.055];
  })()`);
  const drag=(type,touchPoints)=>rpc('Input.dispatchTouchEvent',{type,touchPoints});
  await drag('touchStart',[{x,y}]);
  for(let i=1;i<=4;i++)await drag('touchMove',[{x:x+step*i,y}]);
  await drag('touchEnd',[]);
  await wait(shape+'!=='+JSON.stringify(coords));
  await verify(initial);
  await shot('gate-turned');
  await select('.t-board3d .b3-reset');
  await wait(shape+'==='+JSON.stringify(coords));
  await verify(initial);
  console.log('PASS camera drag changed projection, reset restored cells, no turn or movement consumed');
}
async function gateFight(){
  await wait('Bell.state.battle?.active==="hero"');
  const battle=(await snapshot()).battle;
  assert.equal(battle.map,'gate');
  assert.deepEqual(battle.order,['hero','ally','wolf']);
  await checkBoard('gate');
  await turnCamera();
  await tile(0,0);
  await wait('Bell.state.battle?.aim?.action==="move"');
  assert.deepEqual((await snapshot()).battle.aim.cell,{q:0,r:0});
  await control('confirm');
  const fighter=(await snapshot()).battle.units.hero;
  assert.deepEqual([fighter.q,fighter.r,fighter.move],[0,0,20]);
  for(let i=0;i<2;i++){
    await tile(0,1);
    await wait('Bell.state.battle?.aim?.target==="wolf"');
    await control('confirm');
  }
  await control('end');
  const aim=await command({kind:'aim',aim:{action:'magic-missile',slot:1,targets:['wolf']}});
  assert.equal(aim.battle.active,'ally');
  assert.deepEqual(aim.actors.ally.slots,[4,3,2]);
  await checkpoint('0.11 projected encounter spell preview',aim);
  await checkBoard('gate-aim');
  await control('confirm');
  const won=await snapshot();
  assert.equal(won.result,'victory');
  assert.deepEqual(won.actors.ally.slots,[3,3,2]);
  assert.equal(won.book.counts['magic-missile'],1);
  assert.equal(won.enemies.wolf,0);
  assert.equal(won.story,1);
  await tap('return');
  console.log('PASS projected hex movement, two target picks, companion spell committed once, tower still unvisited');
}
function legacyReaction(s){
  assert.equal(s.version,3);
  assert.equal(s.scene,'fight');
  assert.deepEqual(s.members,['hero','ally']);
  assert.equal(s.battle.active,'wolf');
  assert.equal(s.battle.pending.kind,'shield');
  assert.equal(s.battle.pending.actorId,'ally');
  assert.equal(s.battle.pending.hit.total,15);
  assert.equal(s.actors.hero.cls,'fighter');
  assert.equal(s.actors.ally.cls,'wizard');
  assert.deepEqual(s.actors.ally.slots,[3,3,2]);
  assert.equal(s.enemies.wolf,8);
  assert.equal(s.battle.rolls.at(-1).actorId,'wolf');
}
async function prepare(){
  if(await read('!Bell.state')){
    // The fixture chooses only the initial seed. All turns use normal saves and rolls.
    await read('crypto.getRandomValues=a=>{a[0]=1260;return a};true');
    await tap('pickFighter');await tap('beginQuest');
    await tap('sheet');await tap('invite');await tap('recruit');await tap('close');
    await tap('interact');await tap('accept');await tap('interact');await tap('questFight');
    await wait('Bell.state.battle?.active==="hero"');
    const attack=act('strike',{target:'wolf'});
    const aim=await command(act('move',{cell:{q:0,r:0}}),attack,attack,end,
       act('move',{cell:{q:1,r:0}}),{kind:'aim',aim:{action:'magic-missile',slot:1,targets:['wolf']}});
    assert.equal(aim.battle.active,'ally');
    assert.deepEqual(aim.actors.ally.slots,[4,3,2]);
    await checkpoint('0.10 companion spell preview',aim);
    await control('confirm');
    await command(end);
  }
  await wait('Bell.state.battle?.pending?.kind==="shield"');
  const hit=await checkpoint('0.10 companion Shield');
  legacyReaction(hit);
  await shot('shield-before');
  console.log('PASS pending companion Shield on 15, single spell charge and wounded gate wolf');
  return hit;
}
async function upgrade(before){
  if(before){
    disconnect();
    assert.match(adb('install','-r',next).toString(),/Success/);
    assert.equal(installed(),digest(next));
    await launch();
    await verify(before);
  }
  const old=await snapshot();
  legacyReaction(old);
  const slots=await read('[BellDisk.read(0),BellDisk.read(1)]');
  assert.deepEqual(JSON.parse(JSON.parse(slots[old.revision%2]).body),old);
  await checkBoard('shield-upgraded');
  await control('accept');
  const paid=await checkpoint('0.11 resumed companion response');
  assert.equal(paid.battle.active,'hero');
  assert.equal(paid.battle.round,2);
  assert.deepEqual(paid.actors.ally.slots,[2,3,2]);
  assert.equal(paid.actors.ally.hp,old.actors.ally.hp);
  assert.deepEqual(paid.battle.rolls,old.battle.rolls);
  console.log('PASS same pending Shield, same attack roll, one cost and correct active fighter');
  const won=await command(act('strike',{target:'wolf'}));
  assert.equal(won.result,'victory');
  await tap('return');
  const found=await checkpoint('0.10 encounter settled in new world');
  assert.equal(found.version,4);
  assert.deepEqual(found.actors.ally.slots,[2,3,2]);
  assert.equal(found.story,2);
}
const exp=id=>select('[data-exp="'+id+'"]');
async function place(name){
  await wait('Bell.state.world?.place==='+JSON.stringify(name)+'&&!Bell.state.world.walk');
  return snapshot();
}
async function fresh(){
  assert(await read('!Bell.state&&!BellDisk.read(0)&&!BellDisk.read(1)'),'Expected an empty fresh profile');
  // One failed Survival check, then fighter, wizard and wolf initiative.
  await read('crypto.getRandomValues=a=>{a[0]=71;return a};true');
  await tap('pickFighter');await tap('beginQuest');
  await tap('sheet');await tap('invite');await tap('recruit');await tap('close');
  await tap('interact');await tap('accept');
  const accepted=await place('lane');
  assert.equal(accepted.version,4);
  assert.equal(accepted.world.deadline-accepted.world.clock,1800);
  await tap('explore');await exp('door');await exp('enter');
  const door=await checkpoint('bakery doorway',await place('bakery'));
  assert.deepEqual(door.world.positions.hero,{q:0,r:-1});
  assert(door.world.door);
  await shot('bakery');
  await exp('up');
  const loft=await checkpoint('loft stair landing',await place('loft'));
  assert.deepEqual(loft.world.positions.hero,{q:2,r:2});
  await exp('box');await exp('loot-tally');await exp('loot-coins');
  await exp('back');
  await shot('loft');
  await exp('down');await place('bakery');
  await exp('exit');
  const out=await place('lane');
  assert.equal(out.world.tally,'hero');
  assert(!out.world.coins&&out.world.bags.hero.copper>accepted.world.bags.hero.copper);
  assert.equal(out.world.clock,accepted.world.clock);
  assert(!out.world.known);
  await tap('interact');
  await wait('!!document.querySelector(\'[data-exp="check-hero"]\')');
  const pending=await checkpoint('Survival decision before rolling');
  assert.equal(pending.scene,'choice');
  assert.equal(pending.world.checkedBy,null);
  assert.equal(pending.seed,71);
  await exp('check-hero');
  const checked=await checkpoint('Survival result before combat',await place('gate'));
  assert.equal(checked.world.checkedBy.actorId,'hero');
  assert.equal(checked.world.checkedBy.die,6);
  assert.equal(checked.world.events.filter(e=>e.what==='check').length,1);
  assert.equal(checked.world.clock-accepted.world.clock,1200);
  assert.equal(checked.seed,1132085498);
  await exp('engage');
  await gateFight();
  const trail=await place('gate');
  assert.deepEqual(trail.world.positions.hero,{q:0,r:0});
  assert.equal(trail.route,'clear');
  await exp('tower');
  const arrival=await place('tower');
  assert.equal(arrival.story,2);
  assert(arrival.world.clock<arrival.world.deadline);
  await shot('tower');
  await exp('deliver');await exp('confirm');
  await exp('shop');await exp('buy-goods');await exp('cancel');
  assert.deepEqual((await snapshot()).world.shop,arrival.world.shop);
  await exp('buy-goods');await exp('confirm');
  await shot('trade');
  const trade=await checkpoint('purchase at the cart');
  assert.equal(trade.world.tally,'merchant');
  assert.equal(trade.world.bags.hero.copper,arrival.world.bags.hero.copper-25);
  assert.equal(trade.world.bags.hero.goods,1);
  assert.equal(trade.world.shop.copper,arrival.world.shop.copper+25);
  assert.equal(trade.world.shop.goods,arrival.world.shop.goods-1);
  await exp('menu');await exp('wait');await exp('wait-10');
  const left=await checkpoint('merchant departure');
  assert.equal(left.world.clock-trade.world.clock,600);
  assert(left.world.clock>=left.world.deadline);
  assert.equal(left.world.events.filter(e=>e.what==='bell').length,1);
  assert.equal(await read('!!document.querySelector(\'[data-exp="shop"]\')'),false);
  await shot('departed');
  await exp('home');await place('lane');
  await tap('explore');await exp('tell');await exp('back');
  await tap('interact');await tap('finish');
  const report=await checkpoint('final report to Mara');
  assert.equal(report.story,3);
  assert(report.world.told&&report.maraKnows);
  assert.deepEqual(report.milestone.eligible,['hero','ally']);
  assert.deepEqual(report.actors.ally.slots,[3,3,2]);
  assert.equal(report.world.events.filter(e=>e.what==='report').length,1);
  assert.equal(report.world.events.filter(e=>e.what==='check').length,1);
  assert.equal(report.world.events.filter(e=>e.what==='tell').length,1);
  assert.equal(report.world.trust,1);
  await shot('report');
  await tap('close');await tap('explore');await exp('enter');await place('bakery');
  await exp('up');await place('loft');
  await exp('shutter');
  await wait('Bell.state.world.shutter&&!Bell.state.world.walk');
  const back=await checkpoint('return to the looted loft');
  assert(back.world.known&&!back.world.coins);
  assert.equal(back.world.tally,'merchant');
  assert.equal(back.world.trust,report.world.trust);
  assert.deepEqual(back.world.bags,report.world.bags);
  await exp('box');
  await wait('!!document.querySelector(".e-sheet")&&document.body.innerText.includes("The chest is empty.")');
  await exp('back');
  await shot('revisit');
  console.log('PASS bakery, one crossing roll, 3D fight, delivery, trade, departure, report and persistent revisit');
}
async function runTest(){
  guard();
  if(mode==='--installed')await openInstalled();
  await launch();
  await dismissTutorial();
  if(mode==='--fresh')return fresh();
  const old=mode==='--installed'?null:await prepare();
  if(next)await upgrade(old);
}
runTest().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,800)'))}catch{}
  process.exitCode=1;
}).finally(disconnect);
