// Only for a disposable, offline ANDND_TEST_ API 35 emulator with debuggable
// test APKs. Use Node 22. The packaged HTML stays byte-for-byte unchanged.
// Invoke with emulator-#### legacy.apk quest.apk later.apk and the same test
// certificate variable as android-emulator.sh. The old fixture must be installed.
// Keep the app's archive and data disposable. The legacy stage cycles through
// all four legacy states and archives any previous synthetic native slots.
// Set BELL_QA_SHOTS to keep representative screenshots after both restarts.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'), {createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const pkg='io.joey.briarwick';
const [serial,legacy,quest,later,stage='all']=process.argv.slice(2);
const sdk=process.env.ANDROID_HOME;
const shots=process.env.BELL_QA_SHOTS;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const run=(bin,args)=>execFileSync(bin,args,{maxBuffer:24*1024*1024,timeout:30000});
const adb=(...args)=>run(path.join(sdk,'platform-tools/adb'),['-s',serial,...args]);
const shell=(...args)=>adb('shell',...args).toString().trim();
const installed=()=>hash(adb('exec-out','cat',shell('pm','path',pkg).replace(/^package:/,'')));
const sha=apk=>hash(fs.readFileSync(apk));
const asset=apk=>hash(run('unzip',['-p',apk,'assets/ANDND-Play.html']));
let socket,port,seq=0;
function guard(){
  assert.match(serial,/^emulator-\d{4,5}$/);
  for(const [a,b] of [[legacy,quest],[quest,later]]){
    run('bash',[path.join(__dirname,'android-emulator.sh'),'--check',a,b]);
    for(const file of [a,b]){
      const aapt=path.join(sdk,'build-tools/35.0.0/aapt2');
      assert.match(run(aapt,['dump','badging',file]).toString(),/application-debuggable/);
    }
  }
  assert.equal(asset(quest),asset(later));
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  assert.match(adb('emu','avd','name').toString(),/^ANDND_TEST_/);
  const current=installed();
  assert([legacy,quest,later].some(x=>sha(x)===current),'Unexpected installed build');
  console.log('PASS API 35, offline, isolated signer, debuggable fixtures, quest HTML',asset(quest));
}
async function until(fn,label){
  let err;
  for(let i=0;i<90;i++){
    try{const val=await fn(); if(val)return val;}catch(e){err=e}
    await delay(100);
  }
  throw new Error('Timed out: '+label+' '+(err?.message||''));
}
function rpc(method,params){
  const id=++seq;
  return new Promise((resolve,reject)=>{
    const s=socket;
    const timer=setTimeout(()=>{s.removeEventListener('message',listener);reject(Error(method+' timed out'))},5000);
    function listener(event){
      const r=JSON.parse(event.data);
      if(r.id!==id)return;
      clearTimeout(timer);s.removeEventListener('message',listener);
      if(r.error)reject(Error(r.error.message));else resolve(r.result);
    }
    s.addEventListener('message',listener);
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
  disconnect();
  shell('am','start','-W','-n',pkg+'/.MainActivity');
  const pid=shell('pidof',pkg);
  assert.match(pid,/^\d+$/);
  port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim();
  const page=await until(async()=>{
    const r=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)});
    return (await r.json()).find(p=>p.url==='https://appassets.androidplatform.net/ANDND-Play.html');
  },'test WebView');
  const endpoint=new URL(page.webSocketDebuggerUrl);
  assert.equal(endpoint.host,'127.0.0.1:'+port);
  socket=new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject});
  await wait('document.getElementById("opening").hidden');
  await delay(200);
}
async function replace(file){
  disconnect();
  // Reset the disposable debuggable pair to the earlier build between upgrade cases.
  const result=adb('install','-r','-d',file).toString();
  assert.match(result,/Success/);
  assert.equal(installed(),sha(file));
  await launch();
}
async function shot(label){
  if(!shots)return;
  fs.mkdirSync(shots,{recursive:true});
  await delay(150);
  fs.writeFileSync(path.join(shots,'android-'+label+'.png'),adb('exec-out','screencap','-p'));
}
async function touch(x,y){
  await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function tap(selector){
  if(!selector.startsWith('['))selector='#'+selector;
  const scope=selector.startsWith('[')?'modal.firstElementChild?.shadowRoot?':'document';
  const target=scope+'.querySelector('+JSON.stringify(selector)+')';
  await until(()=>read('(()=>{const t='+target+';if(!t||t.disabled||!t.getClientRects().length)return; t.scrollIntoView({block:"nearest"});t.click();return true})()'),selector);
}
async function migrate(story){
  if(installed()!==sha(legacy))await replace(legacy);else await launch();
  // A prior cycle used the same disposable package. Archive its two synthetic
  // slots before presenting fresh legacy data. Only run-as on our checked test app.
  shell('run-as',pkg,'mkdir','-p','files');
  for(const name of ['bell-lane-0.json','bell-lane-1.json']){
    const files=shell('run-as',pkg,'ls','files').split(/\s+/);
    if(files.includes(name))shell('run-as',pkg,'mv','files/'+name,'files/'+name+'.prior-'+Date.now());
  }
  await read('(()=>{story='+story+';mode="tap";save();for(const k of ["andnd.bell.v1.0","andnd.bell.v1.1"])localStorage.removeItem(k);})()');
  const old=await read('JSON.parse(localStorage.getItem("briarwick.demo.1"))');
  // Let the old WebView flush its legacy localStorage before replacement.
  await delay(1700);
  await replace(quest);
  const now=await read('({state:Bell.state,mode})');
  assert.equal(now.state.story,story);
  assert.equal(now.state.maraKnows,story===3);
  assert.equal(now.state.route,story<2?'guarded':'unknown');
  assert.equal(now.mode,old.mode);
  assert.deepEqual(now.state.player,old.player);
  console.log('PASS migrated legacy story',story,'position, mode and knowledge');
}
const state=()=>read('Bell.state');
async function stop(){
  disconnect();
  shell('am','force-stop',pkg);
  await launch();
}
async function verify(saved,label){
  const now=await state();
  assert.deepEqual(now,saved,label+' changed the stored decision ['+saved.revision+' → '+now?.revision+']');
  const actual=await read('({paused,view:game.battle?.duel?WolfDuel.snapshot(game.battle):null})');
  assert.equal(actual.paused,({dialogue:'dialogue',choice:'trail',result:'win'})[saved.scene]||'',label);
  if(saved.scene==='fight')assert.deepEqual(actual.view,saved.battle,label+' board');
}
let variant;
async function checkpoint(label,picture=false){
  const before=await state();
  assert(before&& !await read('Bell.failed'));
  await stop();
  await verify(before,label+' force-stop');
  if(picture)await shot(label+'-resumed');
  if(stage!=='stop'){
    if(variant===later){
      disconnect();
      assert.match(adb('install','-r','-d',quest).toString(),/Success/);
      assert.equal(installed(),sha(quest));
    }
    await replace(later);variant=later;
    await verify(before,label+' update');
    if(picture)await shot(label+'-upgraded');
  }
  console.log('PASS',label,'revision',before.revision,'HP',before.hp,'slots',before.book.slots.join('/'),
    stage==='stop'?'force-stop':'force-stop + signed upgrade',hash(JSON.stringify(before)).slice(0,16));
}
async function reset(seed){
  // Only the seed is controlled. All subsequent actions use the actual UI.
  await read('crypto.getRandomValues=a=>{a[0]='+seed+';return a}; true');
  const current=await state();
  if(current.scene==='dialogue')await tap('close');
  if(current.scene==='choice')await tap('turnBack');
  if(current.scene==='fight'||current.scene==='bypass'){
    if(current.battle.duel?.pending)await tap('skipShield');
    if(current.battle.duel?.aim)await tap('castCancel');
    await wait('!game.battle?.duel?.phase');
    await tap('pause');await tap('retreat');
  }
  await delay(180);
  const s=await state();
  if(s.scene==='result'&&s.result!=='defeat')await tap('return');
  if(s.result!=='defeat')await tap('pause');
  await tap('restart');await tap('confirm');
  await wait('Bell.state.scene==="street"&&Bell.state.seed==='+seed);
}
async function accept(){
  await tap('interact');await tap('accept');await tap('interact');
}
async function cell(q,r){
  const {x,y}=await read('cam.xy(game.battle.cellAt('+q+','+r+'))');
  await touch(x,y);
}
async function cast(spell){
  await tap('castList');await tap('[data-id="'+spell+'"]');await tap('[data-do=cast]');
}
async function scenarios(){
  assert.equal(await read('typeof window.BellDisk'), 'object','Native save bridge required for immediate stops');
  if(stage!=='endings'){
    if(stage!=='casts'){
    await reset(450);await tap('interact');
    await wait('paused==="dialogue"');await tap('when');await wait('Bell.state.topic==="when"');
    await checkpoint('conversation');
    await tap('accept');await wait('Bell.state.story===1');await checkpoint('promise');
    await tap('interact');await wait('Bell.state.scene==="choice"');await checkpoint('choice');
    await tap('questFight');await wait('Bell.state.scene==="fight"');await checkpoint('entry');
    await tap('turn');await wait('Bell.state.battle.duel.pending');
    await checkpoint('shield',true);
    const reaction=await state();
    assert.equal(reaction.battle.duel.pending.attack.total,14);
    await tap('useShield');await wait('Bell.state.book.slots[0]===3');await checkpoint('shield-accepted');
    }
    if(await read('paused==="duel-book"'))await stop();
    await cast('magic-missile');await wait('Bell.state.battle.duel.aim');
    await checkpoint('aim');
    await tap('castConfirm');await wait('Bell.state.book.slots[0]===2');
    await checkpoint('cast');
    const spent=await state();assert(spent.foe<37);
    await tap('pause');await tap('retreat');await wait('Bell.state.result==="withdrawal"');
    await checkpoint('withdrawal');
    await tap('return');await tap('interact');await tap('questFight');
    await wait('Bell.state.scene==="fight"');
    assert.deepEqual((await state()).book,spent.book);assert.equal((await state()).foe,spent.foe);
    await tap('pause');await tap('retreat');await tap('return');
    await tap('interact');await tap('questBypass');await wait('Bell.state.scene==="bypass"&&!dirty');
    await cell(-2,0);await tap('pin');await wait('Bell.state.battle.locked>0');
    await checkpoint('waypoint');await tap('move');await wait('Bell.state.battle.budget===4');
    await checkpoint('detour');assert.deepEqual((await state()).battle.current,[-2,0]);
    await tap('turn');await wait('!dirty');await cell(0,2);await tap('move');
    await wait('Bell.state.result==="bypass"');await checkpoint('bypass');
    const done=await state();assert.equal(done.route,'guarded');assert.deepEqual(done.book,spent.book);
    await tap('return');await tap('interact');await tap('leaveLater');await wait('Bell.state.scene==="street"');
    await checkpoint('report-later');assert(!(await state()).maraKnows);
    await tap('interact');await tap('finish');await wait('Bell.state.maraKnows');
    await checkpoint('reported',true);assert.equal((await state()).journal.filter(t=>t.includes('told Mara')).length,1);
  }
  for(const [r,expected] of [[3,'victory'],[1,'defeat']]){
    await reset(304);await accept();await tap('questFight');await cast('fireball');
    await cell(0,r);await tap('castConfirm');await wait('Bell.state.scene==="result"');
    await checkpoint(expected);
    const result=await state();
    assert.equal(result.result,expected);assert.equal(result.foe,0);
    assert.equal(result.hp===0,expected==='defeat');assert.equal(result.book.slots[2],1);
  }
  await reset(450);await accept();await tap('questFight');await tap('turn');
  await wait('game.battle.duel.phase?.kind==="reaction"');await tap('skipShield');
  await wait('Bell.state.hp<32');await checkpoint('shield-declined');
  assert.equal((await state()).book.slots[0],4);
}
async function extras(){
  await reset(1869);await accept();await tap('questFight');
  await tap('turn');await wait('Bell.state.hp===13');await checkpoint('wounded');
  await tap('turn');await wait('Bell.state.result==="defeat"');await checkpoint('ordinary-defeat');
  assert.equal((await state()).foe,37);
  await reset(450);
  await tap('interact');
  await wait('Bell.state.walk?.talk');
  const target=(await state()).walk.path.at(-1);
  await stop();
  await wait('Bell.state.scene==="dialogue"');
  const arrival=await state();
  assert(Math.hypot(arrival.player.x-target.x,arrival.player.y-target.y)<.01);
  assert.equal(arrival.story,0);
  await tap('leave');await tap('interact');await tap('accept');
  console.log('PASS interrupted walk to Mara resumed at the correct endpoint and conversation');
  await tap('interact');await tap('questFight');await wait('Bell.state.scene==="fight"&&!dirty');
  await cell(0,0);await tap('move');await wait('Bell.state.battle.current[1]===0');
  await checkpoint('combat-move');
  await cell(0,-2);await tap('move');await wait('Bell.state.battle.duel.pending');
  await checkpoint('opportunity',true);
  const prompt=(await state()).battle;
  assert.equal(prompt.duel.pending.attack.total,14);
  assert.equal(prompt.duel.enemy,false);
  assert.equal(prompt.route.length,2);
  await tap('useShield');await wait('Bell.state.book.slots[0]===3');
  await checkpoint('continued-move');
  const completion=(await state()).battle;
  assert.deepEqual(completion.current,[0,-2]);
  assert.equal(completion.budget,2);
  assert.equal(completion.duel.hp,32);
  assert.equal(completion.duel.rolls.length,1);
}
async function main(){
  guard(); variant=installed()===sha(later)?later:quest;
  if(stage==='all'||stage==='legacy'){
    for(const n of [1,2,3,0])await migrate(n);
    if(stage==='legacy')return;
    variant=quest;
  }else await launch();
  if(stage!=='extra')await scenarios();
  if(stage==='all'||stage==='extra'||stage==='casts'||stage==='endings')await extras();
}
main().catch(async e=>{
  console.error(e);
  if(socket)try{console.error(await read('document.body.innerText.slice(0,360)'))}catch{}
  process.exitCode=1;
}).finally(disconnect);
