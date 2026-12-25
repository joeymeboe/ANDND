// Run on a fresh, unlocked, offline API 35 test AVD with the debug 0.6 fixture
// already installed. Use the same disposable signer and environment as
// android-emulator.sh. The two embedded HTML files are ordinary game builds.
// Node 22: node tests/android-quest-only.cjs emulator-#### OLD.apk NEW.apk
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const [serial,prior,next]=process.argv.slice(2),sdk=process.env.ANDROID_HOME;
const pkg='io.joey.briarwick',shots=process.env.BELL_QA_SHOTS;
const run=(bin,...args)=>execFileSync(bin,args,{maxBuffer:24*1024*1024,timeout:30000});
const adb=(...args)=>run(path.join(sdk,'platform-tools/adb'),'-s',serial,...args);
const shell=(...args)=>adb('shell',...args).toString().trim();
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const digest=file=>hash(fs.readFileSync(file));
const installed=()=>hash(adb('exec-out','cat',shell('pm','path',pkg).replace(/^package:/,'')));
function guard(){
  assert.match(serial,/^emulator-\d{4,5}$/);
  run('bash',path.join(__dirname,'android-emulator.sh'),'--check',prior,next);
  for(const [apk,v] of [[prior,'0.6'],[next,'0.7']]){
    const info=run(path.join(sdk,'build-tools/35.0.0/aapt2'),'dump','badging',apk).toString();
    assert(info.includes("versionName='"+v+"'")&&info.includes('application-debuggable'));
    console.log('Fixture',v,'game HTML',hash(run('unzip','-p',apk,'assets/ANDND-Play.html')));
  }
  assert.match(adb('emu','avd','name').toString(),/^ANDND_TEST_/);
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  assert.equal(installed(),digest(prior));
  console.log('PASS offline API 35 test emulator, disposable signer and installed 0.6 bytes');
}
let socket,port,seq=0;
async function until(fn,label){
  let error;
  for(let i=0;i<100;i++){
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
  assert.match(pid,/^\d+$/);
  port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim();
  const page=await until(async()=>{
    const res=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)});
    return (await res.json()).find(p=>p.url==='https://appassets.androidplatform.net/ANDND-Play.html');
  },'fixture WebView');
  const url=new URL(page.webSocketDebuggerUrl);
  assert.equal(url.host,'127.0.0.1:'+port);
  socket=new WebSocket(url);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  await wait('window.localAndroid && document.getElementById("opening").hidden && !dirty');
  assert.equal(await read('typeof window.BellDisk'),'object');
}
async function shot(name){
  if(!shots)return;
  fs.mkdirSync(shots,{recursive:true});
  await delay(250);
  fs.writeFileSync(path.join(shots,'android-'+name+'.png'),adb('exec-out','screencap','-p'));
}
async function tap(id){
  const point=await until(()=>read('(()=>{const t=document.getElementById('+JSON.stringify(id)+');if(!t||t.disabled||!t.getClientRects().length)return; t.scrollIntoView({block:"nearest"});const r=t.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()'),id);
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await delay(110);
}
const snapshot=()=>read('Bell.state');
const stored=()=>read('Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith("andnd.lantern.")||k==="briarwick.hud.v1"||k==="andnd.spell-practice.v1"))');
async function verify(s){
  assert.deepEqual(await snapshot(),s);
  if(s.battle)assert.deepEqual(await read('WolfDuel.snapshot(game.battle)'),s.battle);
}
async function stop(){
  disconnect();
  shell('am','force-stop',pkg);
  await launch();
}
async function upgrade(){
  guard();
  await launch();
  assert.equal((await snapshot()).story,0,'Use a fresh 0.6 fixture with no active quest.');
  assert(await read('!!document.querySelector("#combat")'));
  // Set up an unfinished Lantern battle, editor settings and an old spell book.
  // The 0.7 UI must ignore all three, while the stored values remain unchanged.
  await read('(()=>{const s=Trials.save(localStorage,null,Trials.create());Trials.save(localStorage,s,Trials.start(s.state));localStorage.setItem("briarwick.hud.v1",JSON.stringify({portrait:{journal:{x:.7,y:.6,scale:1,opacity:.8}},landscape:{}}));localStorage.setItem(SpellPractice.key,JSON.stringify(SpellPractice.initial()));crypto.getRandomValues=a=>{a[0]=450;return a};return true})()');
  const retained=await stored();
  assert.equal(Object.keys(retained).length,4);
  await tap('pause');await tap('restart');await tap('confirm');
  await wait('Bell.state.seed===450');
  await tap('interact');await tap('accept');await tap('interact');await tap('questFight');
  await tap('turn');await wait('game.battle.duel.phase?.kind==="reaction"');
  const s=await snapshot();
  assert.equal(s.battle.duel.pending.attack.total,14);
  console.log('PASS 0.6 quest reached Shield on attack 14 with all slots and an inactive practice save');
  disconnect();
  assert.match(adb('install','-r',next).toString(),/Success/);
  assert.equal(installed(),digest(next));
  await launch();await verify(s);
  assert.deepEqual(await stored(),retained);
  assert.equal(await read('game.battle.duel.phase.kind'),'reaction');
  console.log('PASS 0.7 in-place upgrade restored full state, live board and pending reaction');
  await shot('shield');
  await tap('useShield');await wait('Bell.state.book.slots[0]===3');
  const paid=await snapshot();
  await stop();await verify(paid);
  assert.equal(paid.hp,32);
  assert.deepEqual(paid.book.slots,[3,3,2]);
  assert.equal(paid.battle.duel.rolls.length,1);
  console.log('PASS force-stop after Shield preserved 32 HP, one slot charge and one draw');
  await tap('pause');await tap('retreat');await tap('return');
  assert.equal((await snapshot()).story,1);
  await shot('street');
  const retired='#combat,#battle,#mode,#route,#stick,#edit,#wolfDuel,#spells,#lantern,#fight,#tap,#stickMode,#retry,#help';
  assert.equal(await read('document.querySelectorAll('+JSON.stringify(retired)+').length'),0);
  await tap('pause');await wait('paused==="menu"');
  assert.equal(await read('document.querySelectorAll('+JSON.stringify(retired)+').length'),0);
  console.log('PASS quest-only street and pause menu',await read('Array.from(modal.querySelectorAll("button"),b=>b.id).join(", ")'));
  await shot('pause');
  await tap('updates');
  await until(()=>adb('exec-out','uiautomator','dump','/dev/tty').toString().includes('Select one APK'),'native update panel');
  shell('input','keyevent','BACK');
  await delay(300);
  if(await read('paused==="menu"'))await tap('resume');
  await stop();
  assert.equal(await read('paused'), '');
  assert.equal((await snapshot()).story,1);
  assert.deepEqual(await stored(),retained);
  console.log('PASS native updater opens, old trial never resumes and archived data stays intact');
}
upgrade().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,360)'))}catch{}
  process.exitCode=1;
}).finally(disconnect);
