// Real browser quota, delayed in-memory desktop reply and a disposable renderer.
// Load only signed public bytes. No profile, device, service, or actual DM host.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const version='0.30',html=require('./pinned-android-html.cjs')(version);
const [apkHash,gameHash]=require('./production-dm-releases.cjs')[version];
const apkSize=fs.statSync(path.resolve(__dirname,'../ANDND-'+version+'.apk')).size;
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const cap=2*1024*1024;
let phase='launch';
async function profile(browser){
  const errors=[];
  const context=await browser.newContext({offline:true,isMobile:true,hasTouch:true,
    viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});
  context.setDefaultTimeout(16000);
  await context.route('**/*',route=>{
    const request=route.request();
    if(request.url()===url&&request.isNavigationRequest())
      return route.fulfill({status:200,contentType:'text/html',body:html});
    errors.push('outside');return route.abort();
  });
  context.on('page',page=>page.on('pageerror',()=>errors.push('script')));
  return {context,check:()=>assert.deepEqual(errors,[])};
}

async function storage(browser){
  phase='quota preparation';
  const {context,check}=await profile(browser);
  try{
    const p=await context.newPage();
    // Observe the native exception without intercepting or altering any write.
    await p.addInitScript(()=>{
      const original=Storage.prototype.setItem;
      window.refusals=[];
      Storage.prototype.setItem=function(k,v){
        try{return original.call(this,k,v)}
        catch(e){if(k.startsWith('andnd.area.v1.'))refusals.push(e.name);throw e}
      };
    });
    await p.goto(url);
    const budget=await p.evaluate(limit=>{
      const P=AreaPlay,V=AreaStore,area=Area.read(FerryData);
      const slot=id=>({area,play:P.create(area,{play:id.repeat(12),seed:1832,rng:2}),draft:'',board:null});
      const neighbor=slot('01'),active=slot('02');
      const next=action=>P.step(area,active.play,P.request(area,active.play,action));
      const fill={verb:'consult',text:'x'.repeat(300)};
      const change={verb:'switch'};
      const data=play=>V.add(V.add(V.empty(),neighbor),{...active,play});
      const predicted=()=>Area.size(JSON.stringify({version:1,generation:3,previous:'0'.repeat(64),
        payload:data(next(change)),checksum:'0'.repeat(64)}));
      // A nearby replayable second slot supplies the last few UTF-8 bytes.
      for(let n=0;n<2350;n++)active.play=next(fill);
      while(limit-predicted()>1000)active.play=next(fill);
      const pad=limit-predicted();
      if(pad<0||pad>1000)throw Error('Capacity fixture drift');
      neighbor.draft='木'.repeat(Math.floor(pad/3))+'x'.repeat(pad%3);
      const v=V.open();
      if(v.revision||predicted()!==limit)throw Error('Profile not empty or boundary changed');
      v.commit(data(active.play));v.commit({...v.data});
      const rows=[0,1].map(i=>localStorage.getItem(V.key+'.'+i));
      // Preview the exact next generation on a separate two-row memory disk.
      const model=[...rows];
      const m=V.open({read:i=>model[i],write(i,prior,body){model[i]=body;return true}});
      m.send(P.request(area,active.play,change));
      if(m.bytes!==limit||model[1]!==rows[1])throw Error('Wrong replacement');
      const needed=model[0].length-rows[0].length;
      localStorage.setItem('unrelated','preserve');
      // Determine actual remaining origin quota, in this browser's UTF-16
      // code units. Probe only a disposable key. Never fill a host volume.
      function fillTo(n){
        try{localStorage.setItem('reserve','x'.repeat(n));return true}
        catch(e){if(e.name==='QuotaExceededError')return false;throw e}
      }
      let low=0,high=1024*1024;
      while(high<=8*1024*1024&&fillTo(high)){low=high;high*=2}
      if(high>8*1024*1024)throw Error('Unexpectedly large quota');
      while(high-low>1){
        const mid=(low+high)>>1;
        if(fillTo(mid))low=mid;else high=mid;
      }
      const below=low-needed+1;
      if(needed<2||below<3||!fillTo(below))throw Error('Quota boundary unavailable');
      return {needed,below,prior:rows.map(Area.hash),expected:model.map(Area.hash),
        priorBytes:rows.map(Area.size),expectedBytes:model.map(Area.size),
        expectedRevision:m.current.play.revision,expectedPlay:Area.hash(Area.canonical(m.current))};
    },cap);
    const snapshot=()=>p.evaluate(()=>{
      const v=AreaStore.open(),key=AreaStore.key;
      return {generation:v.revision,hashes:[0,1].map(i=>Area.hash(localStorage.getItem(key+'.'+i))),
        remaining:localStorage.getItem('reserve').length,marker:localStorage.getItem('unrelated'),
        recovered:v.recovered};
    });
    phase='quota refusal and recovery screen';
    await p.reload();
    await p.getByText(/Save space is running low/).waitFor();
    await p.tap('#actor-ally');
    await p.locator('#areaReload').waitFor();
    assert.deepEqual(await p.evaluate(()=>window.refusals),['QuotaExceededError']);
    const prior={generation:2,hashes:budget.prior,remaining:budget.below,marker:'preserve',recovered:false};
    assert.deepEqual(await snapshot(),prior);
    phase='recover above reserve';
    await p.evaluate(()=>localStorage.setItem('reserve',localStorage.getItem('reserve').slice(2)));
    await Promise.all([p.waitForEvent('load'),p.tap('#areaReload')]);
    assert.deepEqual(await snapshot(),{...prior,remaining:budget.below-2});
    await p.tap('#actor-ally');
    await p.locator('#actor-ally[aria-pressed=true]').waitFor();
    const final={...prior,generation:3,hashes:budget.expected,remaining:budget.below-2};
    assert.deepEqual(await snapshot(),final);
    assert.equal(budget.expectedBytes[0],cap);
    phase='verified export at capacity';
    await p.tap('#areaMenu');
    const [download]=await Promise.all([p.waitForEvent('download'),p.tap('#areaBackup')]);
    assert.equal(await download.failure(),null);
    const exported=fs.readFileSync(await download.path(),'utf8');
    const bytes=Buffer.byteLength(exported);
    assert(bytes>0&&bytes<=cap);
    assert.equal(JSON.parse(exported).backup,3);
    const restored=await p.evaluate(async body=>{
      const b=await AreaStore.restore(body,undefined,[Area.read(FerryData)]);
      return [b.play.revision,Area.hash(Area.canonical(b))];
    },exported);
    assert.deepEqual(restored,[budget.expectedRevision,budget.expectedPlay]);
    assert.deepEqual(await snapshot(),final);
    check();
    const sum=xs=>xs.reduce((n,x)=>n+x,0);
    console.log('PASS replacement needed',budget.needed,'code units. Native quota refusal at',budget.needed-1,
      'free. Both generations and unrelated marker intact. Reopened and committed once at',budget.needed+1,'free.');
    console.log('PASS UTF-8 generations before',budget.priorBytes.join('/'),'after',budget.expectedBytes.join('/'),
      'pair',sum(budget.expectedBytes),'old pair plus candidate',sum(budget.priorBytes)+cap);
    console.log('PASS downloaded format 3 bytes',bytes,'restored revision',restored[0],'SHA-256',restored[1]);
  }finally{await context.close()}
}

// Run wholly inside a test page. The app's encrypted bridge reads a delayed
// suggestion, with the other end of the bridge also in this same page.
function fixtureDesktop(code){
  const draw=crypto.getRandomValues.bind(crypto);
  crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):draw(a);
  let paired=false,reply=null,waiting=null;
  const answer=async(id,wire)=>{
    const key=await DMLink.pairing(code);
    const q=await DMLink.open(key,'ask',wire);
    await window.observePacket(q.kind);
    if(q.kind==='review'){
      reply={kind:'reviewed',version:2,id:q.id,challenge:DMLink.token(),status:'ready',
        review:{model:'offline-fixture',mode:q.mode,allowance:{play:1,total:1,input:8192,output:96}}};
    }else if(q.kind==='commit'){
      const engage=q.request.choices.find(x=>/^Engage /.test(x.label));
      if(!engage)throw Error('Fixture option unavailable');
      reply={kind:'result',id:q.id,challenge:q.challenge,value:{status:'suggest',index:engage.index}};
    }else throw Error('Unexpected exchange');
    reply={kind:reply.kind,wire:await DMLink.seal(key,'reply',reply)};
    dmFolderDone(id,'ok','');
  };
  window.DMFolder={
    ready:()=>paired,
    choose(){paired=true;setTimeout(()=>dmFolderPicked('ok'),1);return true},
    forget(){paired=false},
    write(id,wire){answer(id,wire).catch(()=>window.observePacket('invalid'));return true},
    read(id){
      if(reply?.kind==='result'){
        waiting={id,wire:reply.wire};
        paired=false;window.disconnected=true;
      }else queueMicrotask(()=>dmFolderDone(id,'ok',reply.wire));
      return true;
    }
  };
  window.releaseLate=async()=>{
    const {id,wire}=waiting;
    const v=AreaUI.vault,revision=v.revision;
    if(!v.current.board.walk||paired)throw Error('Not disconnected during travel');
    dmFolderDone(id,'ok',wire);
    await new Promise(done=>setTimeout(done,0));
    if(v.revision!==revision||v.current.board.battle||v.current.tacticalDraft||
      document.querySelector('dialog.dm-connect'))throw Error('Unexpected late commit');
    return revision;
  };
}
async function travel(browser){
  phase='board launch';
  const {context,check}=await profile(browser);
  // Same offline board expectations as the measured unbroken journey.
  const hashes=new Map(require('../evidence/production/29/trace27.json').checkpoints
    .filter(x=>['start','walk','inside','return'].includes(x.label)).map(x=>[x.rev,x.sha]));
  assert.deepEqual([...hashes.keys()],[0,2,4,5]);
  const code='5a1f'.repeat(8),packets=[];
  await context.exposeFunction('observePacket',kind=>packets.push(kind));
  await context.addInitScript(fixtureDesktop,code);
  const point=async p=>p.evaluate(()=>{
    const v=AreaUI.vault,b=v.current.board;
    return {generation:v.revision,revision:b.revision,arrivals:b.arrivals,walking:!!b.walk,
      floor:b.floor,sha:Area.hash(Area.canonical(b)),battle:!!b.battle,
      draft:!!v.current.tacticalDraft};
  });
  const verify=async(p,revision)=>{
    await p.waitForFunction(n=>AreaUI.vault.current.board.revision>=n,revision);
    const state=await point(p);
    assert.equal(state.revision,revision);assert.equal(state.sha,hashes.get(revision));
    assert.equal(state.walking,false);assert.equal(state.draft,false);assert.equal(state.battle,false);
    check();return state;
  };
  try{
    const p=await context.newPage();
    const cdp=await context.newCDPSession(p);
    await p.goto(url);
    for(const selector of ['#beginQuest','#pause','#adventures','#beacon'])await p.tap(selector);
    await p.locator('.sq-board canvas').first().waitFor();
    await verify(p,0);
    phase='disconnection during mock response';
    await p.tap('[data-sq=ask]');await p.fill('#sqText','Go challenge the beast');
    await p.tap('[data-dm=desktop]');
    const dialog=p.locator('dialog.dm-connect');
    const button=name=>dialog.getByRole('button',{name,exact:true});
    await dialog.locator('input').fill(code);
    await button('Choose shared folder').tap();
    // The page talks only to fixtureDesktop. The review exercises the actual
    // one-shot path without loading any service, API client or credentials.
    await button('Ask OpenAI once').press('Enter');
    await p.waitForFunction(()=>window.disconnected);
    await button('Cancel request').tap();await p.tap('[data-dm=back]');
    await dialog.waitFor({state:'detached'});
    const ready=await verify(p,0);
    assert.deepEqual(packets,['review','commit']);
    phase='memory pressure during movement';
    await p.locator('.sq-board [data-q="0"][data-r="0"]').first().press('Enter');
    const [generation]=await Promise.all([
      p.evaluate(()=>window.releaseLate()),
      cdp.send('Memory.simulatePressureNotification',{level:'critical'})
    ]);
    assert.equal(generation,ready.generation+1);
    const moved=await verify(p,2);
    assert.equal(moved.generation,ready.generation+2);
    assert.deepEqual(packets,['review','commit']);
    console.log('PASS delayed mock reply released during travel after disconnection. Critical memory notification accepted. Offline walk matched revision 2.');
    phase='renderer loss on approach';
    await p.tap('[data-sq=go-enter]');
    const approach=await point(p);
    assert(approach.walking);assert.equal(approach.revision,3);
    assert.equal(approach.generation,moved.generation+1);
    // Discard the only target of the disposable context while the route is
    // still pending. Check that its renderer exited before creating another
    // target. No OS signal, host PID manipulation or crash dump is needed.
    const monitor=await browser.newBrowserCDPSession();
    const renderers=async()=> (await monitor.send('SystemInfo.getProcessInfo')).processInfo
      .filter(x=>x.type==='renderer').map(x=>x.id);
    const before=await renderers();
    assert(before.length>0);
    await cdp.send('Page.setWebLifecycleState',{state:'frozen'});
    await p.close({runBeforeUnload:false});
    assert.equal(context.pages().length,0);
    for(let i=0;i<40&&(await renderers()).some(id=>before.includes(id));i++)
      await new Promise(done=>setTimeout(done,30));
    assert(!(await renderers()).some(id=>before.includes(id)),'Previous renderer retained');
    phase='reopen interrupted approach';
    const start=performance.now();
    const fresh=await context.newPage();
    await fresh.goto(url);
    await fresh.locator('[data-sq=stop]').waitFor();
    assert.deepEqual(await point(fresh),approach);
    const visible=performance.now()-start;
    const inside=await verify(fresh,4);
    assert.equal(inside.generation,approach.generation+1);assert.equal(inside.floor,'room');
    assert.equal(inside.arrivals,1);
    await fresh.locator('[data-sq=go-leave]').waitFor();
    const recovered=performance.now()-start;
    phase='next offline choice';
    await fresh.tap('[data-sq=go-leave]');
    const back=await verify(fresh,5);
    assert.equal(back.arrivals,2);assert.equal(back.generation,inside.generation+1);
    assert.deepEqual(packets,['review','commit']);
    const persisted=await fresh.evaluate(()=>{
      const v=AreaStore.open();
      AreaStore.inspect(v.current,true);
      return Area.hash(Area.canonical(v.current.board));
    });
    assert.equal(persisted,back.sha);
    console.log('PASS previous renderer exited at revision 3. New page restored same route in',visible.toFixed(1),
      'ms. Reached room once with return choice visible in',recovered.toFixed(1),'ms.');
    console.log('PASS return at revision 5. Two arrivals, one write per transition, no repeated request. Board SHA-256',back.sha);
  }finally{await context.close()}
}

async function run(){
  const parts=process.argv.slice(2);
  assert(parts.every(part=>['--storage','--travel'].includes(part)));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    console.log('Signed',version,'APK bytes',apkSize,'SHA-256',apkHash);
    console.log('Embedded HTML bytes',Buffer.byteLength(html),'SHA-256',gameHash);
    console.log('Chromium',browser.version(),'offline 390x844 touch. Fixture seed 1832.');
    if(!parts.length||parts.includes('--storage'))await storage(browser);
    if(!parts.length||parts.includes('--travel'))await travel(browser);
    console.log('PASS no page errors or external requests.');
  }finally{await browser.close()}
}
run().catch(e=>{
  const frame=e.stack?.split('\n').find(line=>line.includes('production-pressure31.cjs:'));
  console.error('FAIL',phase,e.name,frame?.match(/cjs:(\d+)/)?.[1],e.message?.split('\n')[0].slice(0,100));
  process.exitCode=1;
});
