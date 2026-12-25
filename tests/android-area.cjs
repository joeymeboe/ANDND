// Android API 35, English disposable emulator. Never point at a production install.
// Set ANDND_TEST_CERT_SHA256 to the disposable test signing certificate.
// node tests/android-area.cjs emulator-#### OLD.apk NEW.apk [--fresh]
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {setTimeout:delay}=require('node:timers/promises');
const [serial]=process.argv.slice(2);
const adb=(...args)=>execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,...args],{maxBuffer:24*1024*1024,timeout:30000});
const shell=(...args)=>adb('shell',...args).toString().trim();
const {guard,launch,dismissTutorial,read,wait,tap,stop,slots,snapshot,checkpoint,replaceFixture,runFixture,mode,next}=require('./android-controls.cjs');
const tree=()=>adb('exec-out','uiautomator','dump','/dev/tty').toString();
function buttons(){
  return (tree().match(/<node [^>]+>/g)||[]).filter(n=>/package="(?:com\.google\.|com\.)?android\.documentsui"/.test(n));
}
function center(node) {
  const [x,y,a,b]=node.match(/bounds="(.*?)"/)[1].match(/\d+/g).map(Number);
  return [String((x+a)>>1),String((y+b)>>1)];
}
function findDoc(nodes,title) {return nodes.find(node=>node.includes('text="'+title+'"')||node.includes('content-desc="'+title+'"'))}
async function docTap(title){
  for(let n=0;n<5;n++) {
    const nodes=buttons(),node=findDoc(nodes,title);
    if(node&&(title!=='SAVE'||findDoc(nodes,'Files in Downloads'))){shell('input','tap',...center(node));await delay(600);return}
    if(title==='SAVE'||/\.json$/.test(title)){
      if(findDoc(nodes,'Downloads')&&!findDoc(nodes,'Files in Downloads')){
        shell('input','tap',...center(findDoc(nodes,'Downloads')));continue;
      }
      const menu=findDoc(nodes,'Show roots');
      if(menu&&!findDoc(nodes,'Files in Downloads')){
        shell('input','tap',...center(menu));continue;
      }
    }
    await delay(300);
  }
  throw Error('Android picker control missing: '+title);
}

const hash=s=>createHash('sha256').update(s).digest('hex');
const pkg='io.joey.briarwick';
const userFiles=()=>shell('ls','-1','/sdcard/Download').split('\n').filter(Boolean);
const saves=()=>read('[AreaDisk.read("andnd.area.v1",0),AreaDisk.read("andnd.area.v1",1)]');
const prefs=()=>hash(shell('run-as',pkg,'cat','shared_prefs/updates.xml','2>/dev/null || true'));
async function native(){
  const bell=await slots(),prior=await saves(),updates=prefs();
  assert.equal(await read('!!(window.isSecureContext && crypto.subtle && AreaDisk && localAndroid)'),true);
  const key='fixture-'+Date.now();
  const check=await read(`(()=>{
    const d=AreaDisk,k=${JSON.stringify(key)},other=k+'/../other',first='{"seq":1,"text":"Café ☃"}',second='{"seq":2}';
    const big='x'.repeat(2*1024*1024);
    return {
      key:d.read("",0)==null&&d.read(k,2)==null&&!d.write(k,-1,"","","x")&&d.read("x".repeat(513),0)==null,
      first:d.read(k,0)===""&&d.read(k,1)===""&&d.write(k,0,"","",first)&&d.read(k,0)===first,
      stale:!d.write(k,1,"","",second)&&d.read(k,1)==="",
      second:d.write(k,1,first,"",second)&&d.read(k,1)===second&&!d.write(k,0,first,"","x"),
      isolation:d.write(other,0,"","","elsewhere")&&d.read(other,0)==="elsewhere"&&d.read(k,0)===first,
      limit:!d.write(k,0,first,second,"")&&!d.write(k,0,first,second,big+"x")&&
        !d.write(k,0,first,second,"é".repeat(1024*1024+1))&&d.write(k,0,first,second,big)&&d.read(k,0)===big,
      picker:!d.pick("bad token")&&!d.pick("'")&&!d.exportPlay("big",big+"x")&&!d.exportPlay("empty","")&&d.take(0)==null
    }
  })()`);
  for(const [field,ok] of Object.entries(check))assert.equal(ok,true,field);
  await stop();
  assert.equal(await read(`AreaDisk.read("${key}",0).length===2097152&&AreaDisk.read("${key}",1)==='{"seq":2}'`),true);
  console.log('PASS secure WebView, two generations, Unicode, key separation, stale writer, 2 MiB readback, oversize rejection and force-stop');
  // Induce an actual failed AtomicFile.startWrite in ONLY this disposable install.
  const dir='no_backup/campaign-v1';
  shell('run-as',pkg,'chmod','500',dir);
  try{
    assert.equal(await read(`AreaDisk.write("${key}",0,AreaDisk.read("${key}",0),AreaDisk.read("${key}",1),"should fail")`),false);
  }finally{shell('run-as',pkg,'chmod','700',dir)}
  assert.equal(await read(`AreaDisk.read("${key}",0).length===2097152`),true);
  assert.deepEqual(await saves(),prior);
  assert.deepEqual(await slots(),bell);
  console.log('PASS denied native write preserved the earlier generation, campaign and Bell Lane');
  const setup=()=>read(`window.__replies=[];window.areaDocument=(...args)=>window.__replies.push(args);true`);
  await setup();
  assert(await read('AreaDisk.pick("abort")&&!AreaDisk.pick("overlap")'));
  await delay(700);
  assert(buttons().length,'Expected the standalone document picker');
  shell('input','keyevent','BACK');
  await wait('__replies.length===1');
  assert.deepEqual(await read('__replies.shift()'),['abort','cancel','']);
  const fixture=JSON.stringify({line:"<script>window.__unexpected=1</script>\nCafé ☃ · ’ \\"});
  const oldFiles=userFiles();
  assert(await read('AreaDisk.exportPlay("create",'+JSON.stringify(fixture)+')'));
  await docTap('SAVE');
  await wait('__replies.length===1');
  assert.deepEqual(await read('__replies.shift()'),['create','ok','']);
  const files=userFiles().filter(n=>!oldFiles.includes(n));
  assert.equal(files.length,1);const name=files[0];
  assert.match(name,/^ANDND-play(?: \(\d+\))?\.json$/);
  assert.deepEqual(adb('exec-out','cat','/sdcard/Download/'+name),Buffer.from(fixture));
  assert(await read('AreaDisk.pick("import")'));
  await delay(600);await docTap(name);await wait('__replies.length===1');
  assert.deepEqual(await read('__replies.shift()'),['import','ok',fixture]);
  assert.equal(await read('!!window.__unexpected'),false);
  assert(await read('AreaDisk.pick("interrupted")'));await delay(500);
  assert(buttons().length,'Expected open standalone picker');
  shell('am','force-stop',pkg);
  // DocumentsUI can survive its caller. Close only that orphan picker.
  for(let i=0;i<3 && buttons().length;i++){shell('input','keyevent','BACK');await delay(400)}
  await stop();
  assert.deepEqual(await saves(),prior);assert.deepEqual(await slots(),bell);
  assert.deepEqual(adb('exec-out','cat','/sdcard/Download/'+name),Buffer.from(fixture));
  assert.equal(prefs(),updates);
  console.log('PASS selector cancellation, simultaneous request refused, document creation and byte readback, inert text, interrupted picker and updater isolation');
}
async function prepare(){
  if(await read('!Bell.state')){
    for(const id of ['pickFighter','beginQuest','meetAlly','recruit','interact','accept'])await tap(id);
  }
  await wait('!paused && Bell.state?.story===1 && !game.steps.length && !dirty && !saveAt');
  const before=await checkpoint('0.14 recruited party before installing',await snapshot());
  assert.deepEqual(before.members,['hero','ally']);
  assert.equal(before.world.place,'lane');
  assert((await slots()).every(Boolean));return before;
}
async function suite(){
  guard('0.14','0.15');
  await launch();await dismissTutorial();
  if(!mode){
    const before=await prepare();
    if(!next)return;
    await replaceFixture(before);
  }
  await native();
}
if(require.main===module)runFixture(suite);
module.exports={native,docTap,userFiles,saves,prefs,hash,shell,adb,buttons,tree,center,findDoc};

