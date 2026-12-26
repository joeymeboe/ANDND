'use strict';
// The native fixture is launched only by tests/downloadable-content-android.sh.
// It runs one shared reader. All desktop, app, TLS and save state is disposable.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const cp=require('node:child_process'),crypto=require('node:crypto');
const delay=require('node:timers/promises').setTimeout;
const hash=data=>crypto.createHash('sha256').update(data).digest('hex'),token=()=>crypto.randomBytes(16).toString('hex');
const [mode,base,existing,variant]=process.argv.slice(2);
function safeDir(dir,re){
  assert(re.test(dir)&&fs.realpathSync(dir)===dir);
  const st=fs.statSync(dir);
  assert(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077));
}
safeDir(base,/^\/tmp\/andnd-dlc36-[a-zA-Z0-9]{8}$/);
const read=p=>fs.readFileSync(path.join(base,p));
const tree='isolated/zerotier44/disposable/';
const manifest=()=>JSON.parse(read('manifest.json'));
function verify(){
  const {artifacts,inventory}=manifest();
  const delta=path.join(base,'delta.json');
  if(fs.existsSync(delta)){
    const {before,after}=JSON.parse(read('delta.json'));
    assert.equal(before,artifacts['ANDND-Play.html']);
    artifacts['ANDND-Play.html']=after;
  }
  for(const id of ['ANDND-Play.html','house-worker.js'])assert.equal(hash(read('assets/'+id)),artifacts[id]);
  for(const [id,digest] of Object.entries(inventory)){
    assert.match(id,/^(campaign|game)\/[\w/-]+\.(js|cjs|bin|json)$/);
    assert.equal(hash(read(tree+id)),digest);
  }
  return artifacts;
}
function prepare(){
  const write=(id,bytes)=>{
    const file=path.join(base,id);
    fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
    fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
  };
  if(existing){
    const frozen=path.resolve('private/windfall/packs36/frozen');
    assert.equal(path.resolve(existing),frozen);
    safeDir(frozen,/\/private\/windfall\/packs36\/frozen$/);
    const copy=id=>{
      const p=path.resolve(existing,id);
      assert.equal(fs.realpathSync(p),p);
      write(id,fs.readFileSync(p));
    };
    copy('manifest.json');
    assert.equal(hash(read('manifest.json')),'908672ca9cbf6776db0e2af37d2377f18dc6a2586fb21f6d97e7ccdcc9214146',
      'Only the reviewed 0.170 fixture can be reused');
    for(const id of ['ANDND-Play.html','house-worker.js'])copy('assets/'+id);
    for(const id of Object.keys(manifest().inventory)){
      assert.match(id,/^(campaign|game)\/[\w/-]+\.(js|cjs|bin|json)$/);
      copy(tree+id);
    }
  }else{
    const {html,worker,desktop,receipt}=require('../campaign/offline/release/candidate.cjs').assemble();
    write('manifest.json',JSON.stringify(receipt));write('assets/ANDND-Play.html',html);write('assets/house-worker.js',worker);
    for(const [id,data] of desktop)write(tree+id,data);
  }
  const {artifacts}=manifest();
  const version=existing?'0.170':fs.readFileSync('android/AndroidManifest.xml','utf8').match(/versionName="([0-9.]+)"/)[1];
  const file='ANDND-'+version+'.apk';
  for(const id of ['ANDND-Play.html','house-worker.js']){
    const actual=cp.execFileSync('unzip',['-p',file,'assets/'+id],{maxBuffer:24*1024*1024});
    assert.equal(hash(actual),artifacts[id],id+' differs from reviewed package');
  }
  verify();
  write('reference.json',JSON.stringify({version,apk:hash(fs.readFileSync(file))}));
  console.log('PASS exact client and worker from '+version);
  if(variant){
    assert.equal(variant,'--strict-indexed');
    const root='private/windfall/packs36/storage2',id='assets/ANDND-Play.html';
    let html=read(id).toString('utf8');
    const before=hash(html),sources={};
    for(const source of ['game/content-packs/install.js','game/content-packs/panel.js','game/house-reports.js']){
      const old=fs.readFileSync(path.join(root,'base',source),'utf8');
      const patched=fs.readFileSync(path.resolve(source),'utf8');
      assert.equal(html.split(old).length,2);
      const after=html.replace(old,()=>patched);
      assert.notEqual(after,html);
      assert.equal(after.replace(patched,()=>old),html);
      sources[source]={original:hash(old),revision:hash(patched)};
      html=after;
    }
    assert.equal(hash(html),'1f2a8e1d99e10fa3d1b1bb9767e14f5934f22f1e24d8da06e0a892a5fd61158b',
      'The three modules must reproduce the reviewed IndexedDB client');
    write('delta.json',JSON.stringify({sources,before,after:hash(html)}));
    fs.writeFileSync(path.join(base,id),html);
    verify();
    console.log('Testing the isolated installer revision');
  }
}
const pkg='io.joey.andndtest.packs36',serial='emulator-5636';
const adb=(...args)=>cp.execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-P','5136','-s',serial,...args],
  {timeout:18000,maxBuffer:24*1024*1024});
const shell=(...args)=>adb('shell',...args).toString().trim();
const guard=()=>{
  assert.equal(adb('emu','avd','name').toString().split(/\r?\n/)[0],'ANDND_TEST_PACKS36');
  assert.equal(shell('getprop','ro.kernel.qemu'),'1');
  assert.equal(shell('getprop','ro.build.version.sdk'),'35');
  assert.equal(shell('settings','get','global','airplane_mode_on'),'1');
  const path=shell('pm','path',pkg).replace(/^package:/,'');
  assert.match(path,/^\/data\/app\/[a-zA-Z0-9=_.~\/-]+\/base\.apk$/);
  const apk=hash(read('fixture.apk'));assert.equal(hash(adb('exec-out','cat',path)),apk);
  const fields=shell('dumpsys','package',pkg);
  const version=fields.match(/versionName=([\d.]+)/)[1],code=Number(fields.match(/versionCode=(\d+)/)[1]);
  assert.equal(version,JSON.parse(read('reference.json')).version);
  const first=fields.match(/firstInstallTime=([^\n]+)/)[1],last=fields.match(/lastUpdateTime=([^\n]+)/)[1];
  assert.equal(first,last);
  return {apk,version,code,identity:hash([path,first,last].join('\n'))};
};
async function launch(width){
  const {chromium}=require('playwright');
  shell('am','force-stop',pkg);shell('wm','density','320');
  shell('wm','size',width===320?'640x1136':'780x1688');
  shell('am','start','-W','-n',pkg+'/.MainActivity');
  const pid=shell('pidof',pkg);assert.match(pid,/^\d+$/);
  const port=adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid).toString().trim();
  assert.match(port,/^\d+$/);
  let browser;
  const close=async()=>{try{await browser?.close()}finally{adb('forward','--remove','tcp:'+port)}};
  try{
    const endpoint='127.0.0.1:'+port,url='https://appassets.androidplatform.net/ANDND-Play.html';
    for(let n=0;n<100;n++){
      try{
        const req=await fetch('http://'+endpoint+'/json/list',{redirect:'error',signal:AbortSignal.timeout(500)});
        if((await req.json()).some(row=>row.url===url))break;
      }catch{}
      await delay(100);
    }
    browser=await chromium.connectOverCDP('ws://'+endpoint+'/devtools/browser',{noDefaults:true,timeout:12000});
    const ctx=browser.contexts()[0],page=ctx.pages().find(p=>p.url()===url);
    page.setDefaultTimeout(20000);
    await page.waitForFunction(()=>window.ZeroLink?.ready()&&typeof DMConnect!=='undefined');
    const view=await page.evaluate(()=>({width:innerWidth,height:innerHeight,webview:navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1]}));
    assert.equal(view.width,width);
    const cdp=await ctx.newCDPSession(page);
    async function tap(target){
      const loc=typeof target==='string'?page.locator(target):target;
      await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();
      const point=await loc.evaluate(el=>{
        const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
        if(!el.matches(':disabled')&&el.contains(document.elementFromPoint(x,y)))return {x,y};
      });
      assert(point,'Expected enabled visible tap target');
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }
    return {page,tap,view,close};
  }catch(e){await close();throw e}
}
async function run(){
  const installed=guard(),artifacts=verify(),reference=JSON.parse(read('reference.json'));
  const campaign=path.join(base,tree,'campaign'),get=id=>require(path.join(campaign,id+'.cjs'));
  const directory=path.join(base,'history'),peerDir=path.join(base,'peer');
  fs.mkdirSync(peerDir,{mode:0o700});
  const desk=get('content-packs/transfer').open(path.join(base,'packs'));
  const host=get('session-desktop40').openPlaytest(directory);
  const sync=get('offline/transport').open({directory});
  const copies=[],operations=[],images={},fault={count:0};
  let adapter,stage='start',live=true,interrupted=false;
  const packs={handle(peer,q){
    operations.push(q.op);
    if(q.op==='content-read'&&interrupted){interrupted=false;fault.count++;throw Error('Interrupted fixture transfer')}
    return desk.handle(peer,q);
  }};
  const transport={hello:sync.hello,handle(q){
    if(q.op==='house-read')copies.push(q.offset);
    return sync.handle(q);
  }};
  const addr='127.0.0.1';
  const listener=get('session-zero44').serve({dir:peerDir,address:addr,peer:addr,key:read('server.key'),cert:read('server.crt')},
    host,()=>live,null,packs,transport);
  const timeline=[],views=[],play=token(),key='andnd.campaign.bookmarks.1';
  const delta=fs.existsSync(path.join(base,'delta.json'))?JSON.parse(read('delta.json')):null;
  const output=path.join('private/windfall/packs36/current-proof',delta?'indexed-170':'baseline-'+reference.version);
  const record=(what)=>{stage=what;console.log('Checking '+what)};
  async function start(width){
    await adapter?.close();adapter=await launch(width);
    views.push(adapter.view);
    await adapter.page.waitForFunction(()=>DMConnect.local?.ready&&!DMConnect.local.loading,null,{timeout:120000});
    assert.deepEqual(guard(),installed);
    if(live)await adapter.page.waitForFunction(()=>DMConnect.packs);
  }
  const page=()=>adapter.page;
  const tap=target=>adapter.tap(target);
  const cmd=q=>page().evaluate(async args=>{
    const [key,q]=args;
    if(q.op==='new')localStorage.setItem(key,JSON.stringify([q.play]));
    const v=await DMConnect.play({...q,width:390},new AbortController().signal,()=>{});
    return {revision:v.revision,stamp:v.stamp,actor:v.actor,choice:v.actions.find(a=>a.verb==='switch')?.id};
  },[key,{play,...q}]);
  const named=label=>page().getByRole('button',{name:label});
  const visible=label=>page().locator('.pack-status').filter({hasText:label}).waitFor({state:'visible'});
  const receipts=()=>operations.filter(s=>s==='content-receipt').length;
  const inspect=()=>page().evaluate(async()=>{
    const store=ContentPackInstaller(Area,{storage:localStorage});
    await store.ready();
    const set=store.read(),previous=store.previous();
    const raw=JSON.stringify(set?.definitions);
    return {set:set?.digest||null,old:previous?.digest||null,ids:Object.keys(set?.definitions||{}),
      extra:!!raw&&/"(cells|anchor|entry|exit|template|hit|script)"/.test(raw)};
  });
  const screenshot=async id=>{
    await delay(260);
    images[id]=adb('exec-out','screencap','-p');
  };
  try{
    await new Promise((ok,fail)=>listener.once('error',fail).listen(0,addr,ok));
    adb('reverse','tcp:38336','tcp:'+listener.address().port);
    record('native worker installation');await start(390);
    assert(copies.length&&copies[0]===0);
    const K=get('game-runtime').Characters.house43.creator;
    const draft=K.party(K.defaults('fighter'),K.defaults('wizard'));
    record('original campaign');
    const initial=await cmd({op:'new',draft});
    assert(initial.choice&&initial.revision===0);
    const prior=await cmd({op:'choose',stamp:initial.stamp,choice:initial.choice,operation:token()});
    assert.equal(prior.revision,1);assert.notEqual(prior.actor,initial.actor);
    await page().waitForFunction(play=>DMConnect.local.label(play).includes('synced'),play,{timeout:95000});
    const deskHead=()=>host.handle({op:'resume',play,width:390},true,2).stamp;
    assert.equal(deskHead(),prior.stamp);
    assert.equal((await inspect()).set,null);
    const seed=token(),sets=[];
    const frozenFiles=['assets/ANDND-Play.html','assets/house-worker.js',...Object.keys(manifest().inventory).map(id=>tree+id)].map(read);
    const build=require('./overnight-packs-compat-fixture.cjs').build;
    const checkHead=async()=>{
      assert.equal((await cmd({op:'resume'})).stamp,prior.stamp);
      assert.equal(await page().evaluate(k=>localStorage.getItem(k),key),JSON.stringify([play]));
      assert.equal(deskHead(),prior.stamp);
    };
    await tap('#session-content');
    for(const [i,count] of [1,2,4,4].entries()){
      record('sequential set '+(i+1));
      const {bundle,policy,ids}=build(seed,{stage:count,revision:i===3?2:1});
      const before=await inspect();
      const set=desk.approve(bundle,policy);sets.push(set);
      if(i<3)for(const id of Object.values(ids).slice(before.ids.length,count)){
        assert(!before.ids.includes(id)&&frozenFiles.every(b=>!b.includes(id)));
      }
      await tap(named('Check for content'));
      if(i===3)interrupted=true;
      await tap(named(/Download set/));
      if(i===3){
        await named('Retry').waitFor({state:'visible'});
        assert.equal(fault.count,1);assert.deepEqual(await inspect(),before);
        await screenshot('interrupted-390');
      }else{
        await visible('Content installed');
        const state=await inspect();
        assert.equal(state.set,set.digest);assert.equal(state.old,before.set);
        assert.deepEqual(state.ids,set.index.entries.map(e=>e.id));assert(!state.extra);
        if(i===2)await screenshot('installed-390');
      }
      assert.equal(receipts(),Math.min(i+1,3));
      assert.deepEqual(guard(),installed);await checkHead();
      const state=await inspect();
      timeline.push({stage:i+1,set:state.set,previous:state.old,entries:state.ids.length,receipts:receipts(),
        campaign:prior.revision,unchanged:true,interrupted:i===3});
    }
    record('offline cold reopen');
    const count=copies.length,ops=operations.length;
    live=false;
    await start(320);
    await tap('#session-content');await visible('Offline. Browse');
    assert.equal((await inspect()).set,sets[2].digest);
    await tap(page().locator('.pack-list summary').filter({hasText:'Dawn Tender'}));
    await screenshot('offline-320');
    shell('input','keyevent','KEYCODE_BACK');
    await page().waitForSelector('#session-resume-0');
    await tap('#session-resume-0');await page().waitForSelector('.oh-play #session-room .oh-vector .rv-board:visible');
    await tap('[data-oh=menu]:visible');await tap(page().getByText('Save and leave',{exact:true}).filter({visible:true}));
    await page().waitForSelector('#session-resume-0');await checkHead();
    assert.equal(operations.length,ops);
    record('restore earlier set');
    live=true;desk.rollback(sets[3].digest,sets[2].digest);desk.activate(sets[1].digest);
    await page().evaluate(()=>DMConnect.refresh());await page().waitForFunction(()=>DMConnect.packs);
    await tap('#session-content');await tap('.pack-prior > summary');await tap(named('Use previous set'));
    await visible('Previous set restored');
    assert.equal((await inspect()).set,sets[1].digest);
    assert.equal(receipts(),3);
    await checkHead();
    record('forced cold reopen after rollback');await start(390);
    const immediate=await inspect(),priorIndex=sets.findIndex(s=>s.digest===immediate.set);
    assert([1,2].includes(priorIndex),'Expected an intact prior or restored index');
    console.log('Force stop retained complete set '+(priorIndex+1));
    if(priorIndex===2){
      await tap('#session-content');await tap('.pack-prior > summary');await tap(named('Use previous set'));
      await visible('Previous set restored');assert.equal((await inspect()).set,sets[1].digest);
    }
    await checkHead();
    // Background through Android's actual Activity.onPause, then terminate the process.
    record('background before final cold reopen');
    shell('input','keyevent','KEYCODE_HOME');
    await page().waitForFunction(()=>document.hidden,null,{polling:100});
    await start(390);
    const final=await inspect(),lastIndex=sets.findIndex(s=>s.digest===final.set);
    assert([1,2].includes(lastIndex),'Expected an intact prior or restored index');
    assert.equal(copies.length,count);assert.equal(receipts(),3);
    await checkHead();assert.deepEqual(verify(),artifacts);
    const report={reference,installed,artifacts,...(delta?{delta}:{}),hostFiles:Object.keys(manifest().inventory).length,
      views,seed,timeline,rollback:{target:2,afterForceStop:priorIndex+1,afterBackground:lastIndex+1},
      baseDownloads:copies.length,receipts:receipts(),
      reads:operations.filter(op=>op==='content-read').length,offlineBoard:true,checkedSaveRevision:prior.revision,
      nativeTLS:true,installs:1,originalGrantsOnly:true};
    fs.mkdirSync(output,{recursive:true});
    for(const [id,image] of Object.entries(images))fs.writeFileSync(path.join(output,id+'.png'),image);
    fs.writeFileSync(path.join(output,'native.json'),JSON.stringify(report,null,2)+'\n');
    console.log('PASS one installation, three verified downloads, interrupted fourth, offline campaign');
    if(priorIndex!==1||lastIndex!==1){
      console.error('HOLD rollback durability',report.rollback);
      process.exitCode=1;
    }else console.log('PASS rollback and both cold reopens');
  }catch(e){
    const state=await adapter?.page.evaluate(()=>[DMConnect.phase,DMConnect.local?.status(),CampaignApp.screen,
        document.querySelector('#session-room .rv-room')?.className,!!document.querySelector('#session-room [role=alert]'),
        document.querySelector('.pack-status')?.textContent]).catch(()=>null);
    console.error('HOLD',stage,state,'base reads',copies.length,'receipts',receipts(),e.name,e.message.slice(0,140),e.stack.split('\n').filter(l=>l.includes('downloadable-content-shared.cjs')).map(l=>l.split(':').slice(-2).join(':')));
    process.exitCode=1;
  }finally{
    await adapter?.close();
    adb('reverse','--remove','tcp:38336');
    listener.close();await sync.close();host.close();desk.close();
  }
}
if(mode==='prepare')prepare();
else if(mode==='play')run().catch(e=>{console.error(e.name,e.message.slice(0,130));process.exitCode=1});
else throw Error('Use the isolated Android launcher');
