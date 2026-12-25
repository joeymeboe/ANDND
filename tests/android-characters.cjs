// Android 35, offline ANDND_TEST_* emulator with a fresh, debuggable 0.8 copy
// already installed. Supply the disposable signer fingerprint like android-emulator.sh.
// node tests/android-characters.cjs emulator-#### OLD.apk [NEW.apk [--fresh]]
// Supplying only the first APK prepares and verifies the pending reaction.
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
  for(const [apk,v] of [[prior,'0.8'],[next,'0.9']]){
    if(!apk)continue;
    const info=run(path.join(tools,'aapt2'),'dump','badging',apk).toString();
    assert(info.includes("versionName='"+v+"'")&&info.includes('application-debuggable'));
    assert(info.includes("package: name='"+pkg+"'")&&!info.includes('android.permission.INTERNET'));
    const cert=run(path.join(tools,'apksigner'),'verify','--print-certs',apk).toString();
    assert.equal(cert.match(/^Signer #1 certificate SHA-256 digest: ([a-f0-9]+)$/m)[1],process.env.ANDND_TEST_CERT_SHA256.toLowerCase());
    const html=hash(run('unzip','-p',apk,'assets/ANDND-Play.html'));
    if(v==='0.8')assert.equal(html,hash(run('unzip','-p',path.join(__dirname,'../ANDND-0.8.apk'),'assets/ANDND-Play.html')));
    else assert.equal(html,digest(path.join(__dirname,'../ANDND-Play.html')));
    console.log('Fixture',v,'game HTML',html);
  }
  assert.match(adb('emu','avd','name').toString(),/^ANDND_TEST_/);
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  assert(mode===undefined||mode==='--fresh'&&next);
  const baseline=mode==='--fresh'?next:prior;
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
  if(expected.scene==='fight')assert.deepEqual(await read('WolfDuel.snapshot(game.battle)'),expected.battle);
}
async function stop(expected){
  disconnect();
  shell('am','force-stop',pkg);
  await launch();
  if(expected)await verify(expected);
}
async function prepare(){
  const old=await snapshot();
  if(old.scene==='street'&&old.story===0){
    // Seed only the new quest. The ordinary 0.8 rules roll the attack.
    await read('crypto.getRandomValues=a=>{a[0]=450;return a};true');
    await tap('pause');await tap('restart');await tap('confirm');
    await wait('Bell.state.seed===450');
    await tap('interact');await tap('accept');await tap('interact');await tap('questFight');
    await tap('turn');
  }
  await wait('game.battle?.duel.phase?.kind==="reaction"');
  const s=await snapshot();
  assert.equal(s.version,1); assert.equal(s.story,1);
  assert.equal(s.battle.duel.pending.attack.total,14);
  assert.equal(s.battle.duel.rolls.length,1);
  assert.deepEqual(s.book.slots,[4,3,2]);
  await stop(s);
  console.log('PASS 0.8 real attack 14, Shield pending, unchanged roll and slots after force-stop');
  await shot('shield-before');
  return s;
}
async function migrate(before){
  disconnect();
  assert.match(adb('install','-r',next).toString(),/Success/);
  assert.equal(installed(),digest(next));
  await launch();
  const migrated=await snapshot();
  assert.equal(migrated.version,2);
  assert.equal(migrated.actors.hero.cls,'wizard');
  assert.equal(migrated.actors.hero.legacy,true);
  assert.deepEqual(migrated.members,['hero']);
  for(const key of Object.keys(before)){
    if(['version','battle'].includes(key))continue;
    assert.deepEqual(migrated[key],before[key],'Unexpected migration change in '+key);
  }
  const oldBoard=before.battle,now=migrated.battle;
  for(const key of Object.keys(oldBoard))if(key!=='duel')assert.deepEqual(now[key],oldBoard[key],key);
  for(const key of Object.keys(oldBoard.duel))assert.deepEqual(now.duel[key],oldBoard.duel[key],key);
  await verify(migrated);
  await wait('game.battle.duel.phase?.kind==="reaction"');
  await shot('shield-upgraded');
  await tap('sheet');
  assert.equal(await read("!!document.querySelector('#rest,#membership,#kitChoice,#invite')"),false);
  await tap('close');
  await verify(migrated);
  await wait('game.battle.duel.phase?.kind==="reaction"');
  console.log('PASS read-only wizard sheet leaves the suspended reaction and resources intact');
  console.log('PASS 0.8 to 0.9 retained the full quest and pending Shield 14, with seed, rolls, board, slots and history');
  await tap('useShield');
  await wait('Bell.state.book.slots[0]===3');
  const paid=await snapshot();
  assert.equal(paid.hp,32);
  assert.deepEqual(paid.book.slots,[3,3,2]);
  assert.deepEqual(paid.actors.hero.slots,paid.book.slots);
  assert.equal(paid.battle.duel.rolls.length,1);
  await stop(paid);
  await tap('castList');await select('[data-id="magic-missile"]');await select('[data-do="cast"]');
  const aimed=await snapshot();
  assert.deepEqual(aimed.book.slots,paid.book.slots);
  assert.equal(aimed.battle.duel.aim.id,'magic-missile');
  await stop(aimed);
  await tap('castConfirm');
  await wait('Bell.state.book.slots[0]===2');
  const cast=await snapshot();
  assert.deepEqual(cast.actors.hero.slots,[2,3,2]);
  assert.equal(cast.battle.duel.rolls.length,2);
  assert(cast.foe<paid.foe);
  await stop(cast);
  console.log('PASS Shield and Magic Missile charged once each across force-stop, including a saved spell preview');
  await tap('pause');await tap('retreat');await tap('return');
  assert.deepEqual((await snapshot()).actors.hero.slots,[2,3,2]);
  await fighter();
}

async function fighter(){
  await read('crypto.getRandomValues=a=>{a[0]=51;return a};true');
  await tap('pause');await tap('restart');await tap('confirm');await tap('pickFighter');
  await shot('creation');
  await tap('beginQuest');
  await wait('Bell.state.actors.hero.cls==="fighter"');
  const fresh=await snapshot();
  assert.equal(fresh.seed,51);
  assert.equal(fresh.actors.hero.level,5);
  assert.deepEqual(fresh.actors.hero.slots,[0,0,0]);
  assert.equal(fresh.story,0);
  await tap('sheet');await tap('invite');await tap('recruit');
  const joined=await snapshot();
  assert.deepEqual(joined.members,['hero','ally']);
  assert.equal(joined.actors.ally.cls,'wizard');
  assert.notEqual(joined.actors.hero.id,joined.actors.ally.id);
  await shot('party');
  await stop(joined);
  await tap('interact');await tap('allyInsight');
  const checked=await snapshot();
  assert.equal(checked.insight.actorId,'ally');
  assert.equal(checked.insight.die,6);
  await shot('insight');
  await stop(checked);
  assert.equal(await read('!!document.getElementById("allyInsight")'),false);
  await tap('accept');await tap('interact');await tap('questFight');
  await wait('!!game.battle?.duel');
  assert.equal(await read('!!document.getElementById("castList")'),false);
  console.log('PASS created fighter, recruited wizard, restored both actor records and one companion Insight draw');
  await tap('strike');await tap('move');
  await wait('!game.battle.duel.phase && !game.steps.length && !game.battle.route.length');
  await tap('strike');
  const preview=await snapshot();
  assert.equal(preview.battle.duel.aim.id,'strike');
  assert.equal(preview.battle.duel.rolls.length,0);
  await shot('strike');
  await stop(preview);
  await tap('castConfirm');
  await wait('Bell.state.battle?.duel.extra===1');
  const first=await snapshot();
  assert.equal(first.foe,22);
  assert.equal(first.battle.duel.rolls[0].value,19);
  assert.equal(first.battle.duel.action,false);
  await stop(first);
  await tap('sheet');await tap('viewAlly');
  assert.equal(await read("!!document.querySelector('#rest,#membership,#kitChoice,#invite')"),false);
  await shot('battle-sheet');await tap('close');await verify(first);
  console.log('PASS inspecting the companion in battle preserved the fighter’s remaining attack and resources');
  await tap('strike');await tap('castConfirm');
  await wait('Bell.state.battle?.duel.extra===0 && !game.battle.duel.phase');
  const two=await snapshot();
  assert.equal(two.foe,11);
  assert.equal(two.actors.hero.surge,1);
  await tap('maneuvers');await tap('surge');await tap('castConfirm');
  await wait('Bell.state.actors.hero.surge===0');
  const surged=await snapshot();
  assert.equal(surged.battle.duel.action,true);
  assert.deepEqual(surged.battle.duel.rolls,two.battle.duel.rolls);
  await stop(surged);
  await tap('strike');await tap('castConfirm');
  await wait('Bell.state.battle?.duel.extra===1 && !game.battle.duel.phase');
  await tap('strike');await tap('castConfirm');await wait('Bell.state.result==="victory"');
  const won=await snapshot();
  assert.equal(won.foe,0);
  assert.equal(won.actors.hero.surge,0);
  assert.deepEqual(won.actors.ally,joined.actors.ally);
  await stop(won);
  console.log('PASS restored fighter preview, critical 19, extra attack and Action Surge, won the encounter with ally resources unchanged');
  await tap('return');await tap('interact');await tap('finish');
  const reported=await snapshot();
  assert.deepEqual(reported.milestone.eligible,['hero','ally']);
  assert.deepEqual(reported.milestone.claimed,[]);
  await stop(reported);
  console.log('PASS report to Mara granted a single milestone with both actors eligible after force-stop');
  await tap('reward');await shot('advance');await tap('applyLevel');
  const one=await snapshot();
  assert.deepEqual(one.milestone.claimed,['hero']);
  assert.equal(one.actors.hero.level,6);
  assert.equal(one.actors.hero.scores.str,20);
  assert.equal(one.actors.ally.level,5);
  await stop(one);
  await tap('sheet');await tap('viewAlly');await tap('levelUp');await tap('applyLevel');
  const both=await snapshot();
  assert.deepEqual(both.milestone.claimed,['hero','ally']);
  assert.equal(both.actors.ally.level,6);
  assert.deepEqual(both.actors.ally.slots,[4,3,3]);
  assert.equal(both.actors.ally.prepared.length,9);
  assert.equal(both.actors.hero.surge,0);
  await stop(both);
  await tap('sheet');await tap('rest');await tap('shortRest');await tap('takeShort');
  const rested=await snapshot();
  assert.equal(rested.camp.hours,1);
  assert.equal(rested.camp.history.length,1);
  assert.deepEqual(rested.camp.history[0].members,['hero','ally']);
  assert.equal(rested.actors.hero.surge,1);
  assert.deepEqual(rested.actors.ally,both.actors.ally);
  assert.deepEqual(rested.insight,checked.insight);
  await stop(rested);
  await tap('sheet');await shot('fighter-rested');
  await tap('viewAlly');await shot('ally-advanced');
  console.log('PASS separate level gains across interruption, STR 20, nine prepared spells and a single shared short rest');
  await tap('close');await tap('pause');await tap('updates');
  await until(()=>adb('exec-out','uiautomator','dump','/dev/tty').toString().includes('Select one APK'),'native update panel');
  console.log('PASS native updater remains reachable');
}

// A second clean profile exercises first launch. Use a separate disposable
// emulator with the new signed test APK installed and no earlier ANDND data.
async function fresh(){
  assert.equal(await read('!Bell.state && !!document.getElementById("beginQuest")'),true);
  await shot('fresh');
  await tap('pickFighter');
  shell('input','keyevent','HOME');
  await delay(700);
  await stop();
  assert.equal(await read('!Bell.state && !!document.getElementById("beginQuest")'),true);
  console.log('PASS fresh install and interrupted creation never commit an unconfirmed character');
  await read('crypto.getRandomValues=a=>{a[0]=304;return a};true');
  await tap('beginQuest');
  await wait('Bell.state?.actors.hero.cls==="wizard"');
  const hero=await snapshot();
  assert.equal(hero.actors.hero.legacy,false);
  assert.equal(hero.actors.hero.level,5);
  assert.equal(hero.seed,304);
  assert.deepEqual(hero.members,['hero']);
  await tap('sheet');await shot('wizard-sheet');await tap('close');
  await tap('interact');await tap('accept');await tap('interact');await tap('questFight');
  await tap('castList');await select('[data-id="fireball"]');await select('[data-do="cast"]');
  await wait('game.battle.duel.aim?.s.id==="fireball"');
  const target=await read('(()=>{const {x,y}=cam.xy(game.battle.cellAt(0,3));return {x,y}})()');
  await touch(target);
  await wait('!!game.battle.duel.aim?.cell');
  await tap('castConfirm');
  await wait('Bell.state?.result==="victory"');
  const won=await snapshot();
  assert.equal(won.hp,hero.hp);
  assert.deepEqual(won.actors.hero.slots,[4,3,1]);
  await stop(won);
  await tap('return');await tap('interact');await tap('finish');await tap('reward');await tap('applyLevel');
  const final=await snapshot();
  assert.equal(final.actors.hero.level,6);
  assert.deepEqual(final.milestone.claimed,['hero']);
  assert.deepEqual(final.actors.hero.slots,[4,3,2]);
  assert.deepEqual(final.book.slots,final.actors.hero.slots);
  await stop(final);
  console.log('PASS solo wizard victory, exactly one spell slot spent and one level gained, state retained after restarts');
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
async function runTest(){
  guard();
  await launch();
  await dismissTutorial();
  if(mode==='--fresh')return fresh();
  console.log('Opened baseline game');
  const saved=await prepare();
  if(!next)return;
  await migrate(saved);
}
runTest().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,650)'))}catch{}
  process.exitCode=1;
}).finally(disconnect);
