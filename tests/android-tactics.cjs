// API 35 offline lifecycle tests. Build a debuggable 0.9 and 0.10 pair
// with one disposable signer, retaining the exact corresponding game HTML.
// Use a fresh ANDND_TEST_* emulator in airplane mode, with 0.9 installed.
// node tests/android-tactics.cjs emulator-#### OLD.apk  (prepare a Shield save)
// node tests/android-tactics.cjs emulator-#### OLD.apk NEW.apk  (upgrade and verify)
// Append --installed after android-bell-install.py performed the native upgrade.
// Append --fresh on a separate clean emulator with the new fixture installed.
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
  if(next)run('bash',path.join(__dirname,'android-emulator.sh'),'--check',prior,next);
  const tools=path.join(sdk,'build-tools/35.0.0');
  for(const [apk,v] of [[prior,'0.9'],[next,'0.10']]){
    if(!apk)continue;
    const info=run(path.join(tools,'aapt2'),'dump','badging',apk).toString();
    assert(info.includes("versionName='"+v+"'")&&info.includes('application-debuggable'));
    assert(info.includes("package: name='"+pkg+"'")&&!info.includes('android.permission.INTERNET'));
    const cert=run(path.join(tools,'apksigner'),'verify','--print-certs',apk).toString();
    assert.equal(cert.match(/^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$/m)[1],process.env.ANDND_TEST_CERT_SHA256.toLowerCase());
    const html=hash(run('unzip','-p',apk,'assets/ANDND-Play.html'));
    if(v==='0.9')assert.equal(html,hash(run('unzip','-p',path.join(__dirname,'../ANDND-0.9.apk'),'assets/ANDND-Play.html')));
    else assert.equal(html,digest(path.join(__dirname,'../ANDND-Play.html')));
    console.log('Fixture',v,'game HTML',html);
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
  await delay(250);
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
  if(expected.battle?.duel)assert.deepEqual(await read('WolfDuel.snapshot(game.battle)'),expected.battle);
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
async function prepare(){
  if(await read('!Bell.state')){
    // Deterministic quest creation. Combat dice are generated by the original app.
    await read('crypto.getRandomValues=a=>{a[0]=450;return a};true');
    await tap('beginQuest');
    await wait('Bell.state?.seed===450');
    await tap('sheet');await tap('invite');await tap('recruit');await tap('close');
  }
  if(await read('Bell.state.scene==="street"&&Bell.state.story===0')){
    await tap('interact');await tap('accept');await tap('interact');await tap('questFight');
    await tap('turn');
  }
  await wait('game.battle?.duel.phase?.kind==="reaction"');
  const pending=await snapshot();
  assert.equal(pending.version,2);
  assert.equal(pending.actors.hero.cls,'wizard');
  assert.equal(pending.actors.ally.cls,'fighter');
  assert.deepEqual(pending.members,['hero','ally']);
  assert.equal(pending.battle.duel.pending.attack.total,14);
  assert.equal(pending.battle.duel.rolls.length,1);
  assert.deepEqual(pending.book.slots,[4,3,2]);
  await stop(pending);
  await shot('legacy-shield');
  console.log('PASS committed v2 joined party in a solo fight, Shield open on attack 14, one draw across force-stop');
  return pending;
}

async function migrate(before){
  if(before){
    disconnect();
    assert.match(adb('install','-r',next).toString(),/Success/);
    assert.equal(installed(),digest(next));
    await launch();
    await verify(before);
  }
  const old=await snapshot();
  assert.equal(old.version,2);
  assert.equal(old.battle.duel.pending.attack.total,14);
  assert.equal(old.battle.duel.rolls.length,1);
  assert.deepEqual(old.members,['hero','ally']);
  await wait('game.battle?.duel.phase?.kind==="reaction"');
  await shot('upgraded-shield');
  await tap('useShield');
  await wait('Bell.state.book.slots[0]===3');
  const paid=await snapshot();
  assert.equal(paid.hp,32);
  assert.deepEqual(paid.book.slots,[3,3,2]);
  assert.deepEqual(paid.actors.ally,old.actors.ally);
  assert.deepEqual(paid.battle.duel.rolls,old.battle.duel.rolls);
  await stop(paid);
  await tap('pause');await tap('retreat');await tap('return');
  const v3=await snapshot();
  assert.equal(v3.version,3);
  assert.equal(v3.actors.hero.hp,32);
  assert.deepEqual(v3.actors.hero.slots,[3,3,2]);
  assert.deepEqual(v3.members,['hero','ally']);
  await stop(v3);
  console.log('PASS legacy Shield charged once, unchanged attack and companion, v3 after leaving the encounter');
}
async function runTest(){
  guard();
  await launch();
  await dismissTutorial();
  if(mode==='--fresh')return fresh();
  const old=mode==='--installed'?null:await prepare();
  if(!next)return;
  await migrate(old);
  await party();
}
runTest().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,650)'))}catch{}
  process.exitCode=1;
}).finally(disconnect);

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
const end=act('end'),auto={kind:'auto'},pass={kind:'react',accept:false};
async function begin(seed,map,first){
  await read('crypto.getRandomValues=a=>{a[0]='+seed+';return a};true');
  if(!first){
    await tap('pause');await tap('restart');await tap('confirm');
  }
  await tap('pickFighter');await tap('beginQuest');
  assert.equal((await snapshot()).seed,seed);
  await tap('sheet');await tap('invite');await tap('recruit');await tap('close');
  await tap('interact');await tap('accept');await tap('interact');
  await tap(map==='gate'?'questFight':'questYard');
  await wait('Bell.state.battle?.tactical&&!Bell.failed');
  const s=await snapshot();
  assert.equal(s.version,3);assert.equal(s.battle.map,map);
  assert.equal(s.battle.active,'hero');
  assert.deepEqual(s.members,['hero','ally']);
  assert.equal(s.actors.ally.cls,'wizard');
  assert.deepEqual(s.battle.order,map==='gate'?['hero','ally','wolf']:['hero','ally','wolf','wolf2']);
  return s;
}
async function party(){
  const start=await begin(1260,'gate',false);
  await shot('party-gate');
  await tile(0,0);await control('confirm');
  const moved=await snapshot();
  assert.equal(moved.battle.units.hero.move,20);
  assert.equal(moved.battle.units.ally.move,start.battle.units.ally.move);
  await stop(moved);
  await tile(0,1);await control('confirm');
  const first=await snapshot();
  assert.equal(first.battle.units.hero.extra,1);
  assert.equal(first.enemies.wolf,31);
  await stop(first);
  const ally=await command(act('strike',{target:'wolf'}),end);
  assert.equal(ally.battle.active,'ally');
  const aim=await command(act('move',{cell:{q:1,r:0}}),{kind:'aim',aim:{action:'magic-missile',slot:1,targets:['wolf']}});
  assert.equal(aim.battle.units.ally.move,20);
  assert.deepEqual(aim.actors.ally.slots,[4,3,2]);
  await stop(aim);await shot('ally-target');
  await control('confirm');
  const cast=await snapshot();
  assert.deepEqual(cast.actors.ally.slots,[3,3,2]);
  assert.deepEqual(cast.actors.hero,aim.actors.hero);
  assert.equal(cast.enemies.wolf,8);
  await stop(cast);
  console.log('PASS fighter move, first attack, wizard move, aim and spell cost survived process death');
  const enemy=await command(end);
  assert.equal(enemy.battle.active,'wolf');
  await stop();
  await wait('Bell.state.battle?.pending?.kind==="shield"');
  const hit=await snapshot();
  assert.equal(hit.battle.pending.actorId,'ally');
  assert.equal(hit.battle.pending.hit.total,15);
  assert.equal(hit.battle.rolls.length,enemy.battle.rolls.length+1);
  await stop(hit);await shot('ally-shield');
  await control('accept');
  const blocked=await snapshot();
  assert.equal(blocked.battle.active,'hero');assert.equal(blocked.battle.round,2);
  assert.equal(blocked.actors.ally.hp,start.actors.ally.hp);
  assert.deepEqual(blocked.actors.ally.slots,[2,3,2]);
  assert.deepEqual(blocked.battle.rolls,hit.battle.rolls);
  await command(act('strike',{target:'wolf'}));
  const won=await snapshot();
  assert.equal(won.result,'victory');
  await stop(won);
  console.log('PASS enemy turn, ally Shield prompt, one charge and victory survived process death');
  await tap('return');await tap('interact');await tap('finish');
  const reported=await snapshot();
  assert.deepEqual(reported.milestone.eligible,['hero','ally']);
  assert.deepEqual(reported.milestone.claimed,[]);
  await stop(reported);
  console.log('PASS both party members eligible after one saved report to Mara');
}

async function fresh(){
  assert.equal(await read('!Bell.state&&!!document.getElementById("beginQuest")'),true);
  const s=await begin(21,'yard',true);
  assert.equal(s.battle.units.wolf2.initiative,s.battle.units.wolf.initiative);
  await shot('party-yard');await stop(s);
  const prompt=await command(act('move',{cell:{q:1,r:-2}}),end,end,auto);
  assert.equal(prompt.battle.pending.actorId,'ally');
  assert.equal(prompt.battle.active,'wolf');
  await stop(prompt);
  const first=await command(pass,auto,pass);
  assert.equal(first.battle.active,'hero');
  assert.equal(first.battle.round,2);
  const down=await command(end,end,auto,pass,auto,pass);
  assert.equal(down.battle.active,'hero');
  assert.equal(down.actors.ally.hp,0);
  await stop(down);await shot('fallen');
  const saving=await command(end);
  assert.equal(saving.battle.active,'ally');
  assert.equal(saving.actors.ally.hp,0);
  await stop();
  await wait('Bell.state.battle?.active==="hero"&&Bell.state.battle.round===4');
  const after=await snapshot();
  assert.equal(after.battle.units.ally.failures,1);
  assert.equal(after.battle.rolls.filter(r=>r.kind==='death').length,1);
  assert.equal(after.battle.rolls.find(r=>r.kind==='death').value,8);
  console.log('PASS clean installation and mill yard, two enemy turns, one death save across force-stop');
  await control('items');await control('choose-potion');await tile(2,-2);await control('confirm');
  const rescued=await snapshot();
  assert.equal(rescued.actors.hero.potions,0);assert.equal(rescued.actors.ally.potions,1);
  assert.equal(rescued.actors.ally.hp,5);assert.equal(rescued.battle.units.ally.failures,0);
  await stop(rescued);await shot('rescue');
  console.log('PASS fighter potion rescues downed wizard, one use and restored HP retained after force-stop');
  await command(act('withdraw'));await tap('return');
  const returned=await snapshot();
  assert.equal(returned.approach,'yard');
  assert.equal(returned.actors.hero.potions,0);
  await stop(returned);
  await tap('pause');await tap('updates');
  await until(()=>adb('exec-out','uiautomator','dump','/dev/tty').toString().includes('Select one APK'),'native update panel');
  console.log('PASS withdrawal preserves yard and resources, native update panel reachable');
}
