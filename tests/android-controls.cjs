// Offline test profiles only. Pin the same disposable certificate for both
// fixtures. Run with test-signed, debuggable builds and the production HTML.
// node tests/android-controls.cjs emulator-#### OLD.apk [NEW.apk]
// For a second empty profile with NEW.apk installed append --fresh.
'use strict';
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
function guard(oldVersion='0.11',newVersion='0.12'){
  assert.match(serial,/^emulator-\d{4,5}$/);
  assert.match(process.env.ANDND_TEST_CERT_SHA256,/^[a-f\d]{64}$/i);
  assert.notEqual(process.env.ANDND_TEST_CERT_SHA256.toLowerCase(),'df8f40ce2bde171c490678770c8053673cf619f7abb9bbfd3b87e5e294f89c26');
  console.log('Disposable SHA-256',process.env.ANDND_TEST_CERT_SHA256);
  if(next)run('bash',path.join(__dirname,'android-emulator.sh'),'--check',prior,next);
  const tools=path.join(sdk,'build-tools/35.0.0');
  for(const [apk,v] of [[prior,oldVersion],[next,newVersion]]){
    if(!apk)continue;
    const info=run(path.join(tools,'aapt2'),'dump','badging',apk).toString();
    assert(info.includes("versionName='"+v+"'")&&info.includes('application-debuggable'));
    assert(info.includes("package: name='"+pkg+"'")&&!info.includes('android.permission.INTERNET'));
    const cert=run(path.join(tools,'apksigner'),'verify','--print-certs',apk).toString();
    assert.equal(cert.match(/^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$/m)[1],process.env.ANDND_TEST_CERT_SHA256.toLowerCase());
    const html=hash(run('unzip','-p',apk,'assets/ANDND-Play.html'));
    const archived=path.join(__dirname,'../ANDND-'+v+'.apk');
    // An earlier candidate APK may still exist while the current build is being tested.
    const current=fs.readFileSync(path.join(__dirname,'../android/AndroidManifest.xml'),'utf8');
    if(v===oldVersion||!current.includes('android:versionName="'+v+'"'))assert.equal(html,hash(run('unzip','-p',archived,'assets/ANDND-Play.html')));
    else assert.equal(html,digest(path.join(__dirname,'../ANDND-Play.html')));
    console.log('Fixture',v,'APK',digest(apk),'game HTML',html);
  }
  assert.match(adb('emu','avd','name').toString(),/^ANDND_TEST_/);
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  assert(mode===undefined||mode==='--fresh'&&next);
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
async function touch(point,settle=110){
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await delay(settle);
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
const exp=id=>select('[data-exp="'+id+'"]');
const slots=()=>read('[BellDisk.read(0),BellDisk.read(1)]');
async function photoOfAim(name){
  await wait('!!document.querySelector("#tactics .t-board3d canvas")');
  const board=await read(`(()=>{
    const gl=document.querySelector('#tactics .t-board3d canvas').getContext('webgl');
    return [document.querySelectorAll('#tactics .t-hex').length,gl.getParameter(gl.DEPTH_BITS)];
  })()`);
  assert.equal(board[0],39);assert(board[1]>0);
  console.log('PASS projected board, cells and depth bits',board);
  await shot(name);
}
async function prepare(){
  if(await read('!Bell.state')){
    // Fix only the starting seed. Touch drives the actual controls and saves.
    await read('crypto.getRandomValues=a=>{a[0]=1832;return a};true');
    for(const id of ['pickFighter','beginQuest','meetAlly','recruit','interact','accept','interact','questFight'])await tap(id);
    await exp('engage');await wait('Bell.state.battle?.active==="hero"');
    await tile(0,-1);
  }
  const saved=await checkpoint('0.11 pending move before update');
  assert.deepEqual(saved.members,['hero','ally']);
  assert.deepEqual(saved.battle.aim.cell,{q:0,r:-1});
  assert.equal(saved.battle.units.hero.move,30);
  assert.equal(saved.story,1);assert.equal(saved.world.place,'gate');
  await photoOfAim('move-before');
  return saved;
}
const drag=(type,...touchPoints)=>rpc('Input.dispatchTouchEvent',{type,touchPoints});
const centerOf=selector=>read(`(()=>{
  const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height};
})()`);
async function points(){
  // Intersect polygon diagonals rather than using the perspective-skewed box.
  return read(`[-1,1].map(r=>{
    const p=document.querySelector('[data-tac="tile"][data-q="0"][data-r="'+r+'"]').points;
    const a=p[0],b=p[1],c=p[3],d=p[4];
    const ax=c.x-a.x,ay=c.y-a.y,bx=d.x-b.x,by=d.y-b.y;
    const t=((b.x-a.x)*by-(b.y-a.y)*bx)/(ax*by-ay*bx);
    return {x:a.x+t*ax,y:a.y+t*ay};
  })`);
}
async function orbit(){
  const preview=await snapshot(),[p,g]=await points();
  const center=await centerOf('#tactics .t-board');
  const x=center.x-center.width*.12,y=center.y;
  await drag('touchStart',{x,y});
  for(let i=1;i<=5;i++)await drag('touchMove',{x:x+i*center.width*.04,y});
  await drag('touchEnd');
  await wait('!!document.querySelector("#tactics .b3-reset")?.getClientRects().length');
  const [pivot,other]=await points();
  const drift=Math.hypot(p.x-pivot.x,p.y-pivot.y);
  const cross=(g.x-p.x)*(other.y-p.y)-(g.y-p.y)*(other.x-p.x);
  assert(drift<1,'Camera moved away from the tapped ground point');
  assert(cross< -100,'A right drag must turn the view counterclockwise');
  await verify(preview);
  await shot('pivot');
  await select('#tactics .b3-reset');
  await verify(preview);
  console.log('PASS right drag counterclockwise, off-center tap stayed fixed, reset did not advance combat. Pivot drift',drift.toFixed(3),'CSS px');
}
async function replaceFixture(before){
  const oldGenerations=await slots();
  disconnect();
  assert.match(adb('install','-r',next).toString(),/Success/);
  assert.equal(installed(),digest(next));
  await launch();await verify(before);
  assert.deepEqual(await slots(),oldGenerations);
}
async function upgrade(before){
  await replaceFixture(before);
  assert.equal(await read('!!document.querySelector("#joystick")?.getClientRects().length'),false);
  await photoOfAim('move-upgraded');
  console.log('PASS 0.11 → 0.12 upgrade preserved both generations, party, stats, positions, pending turn and aim');
  await control('cancel');
  await tile(0,-1);
  await wait('Bell.state.battle?.aim?.cell?.r===-1');
  await orbit();
  await control('confirm');
  const settled=await checkpoint('confirmed move in 0.12');
  const hero=settled.battle.units.hero;
  assert.deepEqual([hero.q,hero.r,hero.move],[0,-1,25]);
  assert.deepEqual(before.battle.rolls,settled.battle.rolls);
  assert.equal(settled.world.clock,before.world.clock);
  console.log('PASS one five-foot step after upgrade, no duplicate movement, roll or time cost');
}
async function place(name){
  await wait('Bell.state.world?.place==='+JSON.stringify(name)+'&&!Bell.state.world.walk');
  return snapshot();
}
const visibleStick='!!document.querySelector("#joystick")?.getClientRects().length';
async function stick(dx,dy){
  await wait(visibleStick);
  const {x,y,width}=await centerOf('#joystick');
  const free=await read('document.elementFromPoint('+x+','+y+')?.closest("#joystick")!=null');
  assert(free,'Joystick covered');
  assert(width>40);
  await drag('touchStart',{x,y});
  await drag('touchMove',{x:x+.36*width*dx,y:y+.36*width*dy});
  await delay(230);
  await drag('touchEnd');
  await wait('!document.querySelector("#joystick").classList.contains("held")');
  await delay(180);
}
async function fresh(){
  assert(await read('!Bell.state&&!BellDisk.read(0)&&!BellDisk.read(1)'),'Expected an empty fresh profile');
  await tap('beginQuest');
  assert.equal(await read(visibleStick),false);
  await tap('pause');await tap('toggleJoystick');
  if(await read('paused==="menu"'))await tap('resume');
  await wait(visibleStick);
  const start=await place('lane');
  await shot('street');
  await stick(1,0);
  const moved=await snapshot();
  assert(moved.player.x>start.player.x+.05,'The street joystick did not move the player right');
  assert.equal(moved.player.y!==start.player.y||moved.player.x!==start.player.x,true);
  await checkpoint('joystick on the street',moved);
  await wait(visibleStick);
  console.log('PASS optional joystick moved right and retained preference across force-stop');
  await tap('bakeryDoor');
  const room=await place('bakery');
  assert(room.world.door);
  assert.deepEqual(room.world.positions.hero,{q:0,r:-1});
  await wait(visibleStick);await shot('bakery');
  assert(await read('/square/i.test(document.querySelector(".e-scene footer").innerText)'));
  await stick(0,-1);
  const step=await place('bakery');
  assert.equal(step.world.positions.hero.q,0);
  assert(step.world.positions.hero.r>room.world.positions.hero.r);
  assert.equal(step.world.clock,room.world.clock);
  await checkpoint('interior grid position',step);
  await wait(visibleStick);
  await exp('up');await place('loft');await wait(visibleStick);
  await shot('loft');
  await exp('menu');await exp('joystick');
  if(await read('!!document.querySelector(\'[data-exp="back-main"]\')'))await exp('back-main');
  await wait('!('+visibleStick+')');
  await exp('down');await place('bakery');await exp('exit');await place('lane');
  await wait('paused===""');
  await checkpoint('returned to street with joystick disabled');
  assert(!await read(visibleStick));
  console.log('PASS door from street, visible square floor guidance, joystick step, upstairs, disable joystick, exit and reload');
}
async function runTest(){
  guard();
  await launch();
  await dismissTutorial();
  if(mode==='--fresh')return fresh();
  const old=await prepare();
  if(next)await upgrade(old);
}
function runFixture(test){
 return test().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,800)'))}catch{}
  process.exitCode=1;
 }).finally(disconnect);
}
if(require.main===module)runFixture(runTest);
module.exports={guard,launch,dismissTutorial,read,wait,rpc,shot,tap,exp,touch,snapshot,verify,stop,place,
  slots,checkpoint,visibleStick,replaceFixture,runFixture,mode,next};
