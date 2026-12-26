'use strict';
// Disposable app-assets WebView only. The preparation bridge serves the
// verified content pack. ROOM_PAIRED also acknowledges the local outbox
// in a disposable desktop journal. It cannot choose on the player's behalf.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const {route}=require('./house41-routes.cjs'),{create}=require('./house41-create.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'private/death-house-offline/r2/worker');
const workerFile=path.join(dir,'fixture-worker.js');
const sha=v=>createHash('sha256').update(v).digest('hex');
const check=(ok,label='Fixture mismatch')=>{if(!ok)throw Error(label)};
function fixtureWorker(){
  const a=route('A'),b=route('B');
  check(a.play===b.play&&a.seed===b.seed&&Number.isSafeInteger(a.seed)&&/^[0-9a-f]{32}$/.test(a.play));
  let source=require('../campaign/offline/build-worker.cjs').build();
  function edit(k,s){check(source.split(k).length===2,'Worker interface changed at '+k);source=source.replace(k,()=>s)}
  // Use the shims' one-shot seed seam. The normal generator still supplies
  // operation IDs. Match #41's mapping of one disposable random bookmark
  // to the reference play, because the reader binds both to its dice.
  edit('function shims(hash,seed){','function shims(hash,seed){ seed??='+a.seed+';');
  // This adapter maps exactly one disposable bookmark. Its internal
  // reference ID must never appear as a second bookmark in the UI.
  edit('const result=await dispatch(data);',
    "const result=await dispatch(data);if(data.op==='load')result.value=[];");
  edit('const {id,play}=data;',`const {id}=data,play=${JSON.stringify(a.play)};`);
  edit('const {play,op}=m;',`const {op}=m, play=${JSON.stringify(a.play)};
    check(token(m.play));
    if(op==='play'){
      check(m.command.play===m.play);
      m.command={...m.command,play};
    }`);
  // Observe a digest of the sealed, committed checkpoint only. Neither the
  // saved body nor a hidden reader field is passed to the test page.
  edit('return value===undefined?{status}:{status,value};',
    "return value===undefined?{status}:{status,value,...(op==='play'?{proof:JSON.parse(after).data.local.digest}:{})};");
  if(process.env.ROOM_TRACE){
    edit('let active=null,serial=0,','let miss=0;let active=null,serial=0,');
    edit('if(child===lane.child)retire(lane);','if(child===lane.child){miss=-1;retire(lane)}');
    edit('if(child!==lane.child||data.serial','miss=data.rows.length;if(child!==lane.child||data.serial');
    edit('if(hit)return hit.value;','globalThis.roomHit=!!hit;if(hit)return hit.value;');
    edit('if(action)await join(action);','const joinStart=performance.now();if(action)await join(action);');
    edit('const {a,b}=await journal(play),before=select(play,a,b);',
      'const t0=performance.now(),{a,b}=await journal(play),before=select(play,a,b),t1=performance.now();');
    edit('const status=phone.status(play),after=working.text;',
      'const status=phone.status(play),after=working.text,t2=performance.now();');
    edit('proof:JSON.parse(after).data.local.digest',
      'timing:[t1-t0,t2-t1,performance.now()-t2,Number(!!globalThis.roomHit),miss,active?.rows.length??0,t0-joinStart],proof:JSON.parse(after).data.local.digest');
  }
  new Function(source);
  return source;
}
function writeWorker(){
  fs.mkdirSync(dir,{mode:0o700,recursive:true});
  check(fs.realpathSync(dir)===dir&&!(fs.statSync(dir).mode&0o077));
  const tmp=workerFile+'.'+process.pid;
  fs.writeFileSync(tmp,fixtureWorker(),{flag:'wx',mode:0o600});
  fs.renameSync(tmp,workerFile);
  console.log(workerFile);
}
// Observe only decisions already projected for this page. This listener
// never calls a reader, posts a message to it or changes an offer.
function bridge(prepare){
  window.fixture={failed:false,hosted:0,feedback:[],clips:0};
  const Native=window.Worker;
  // Playwright serializes each bridge alone. tests/automation-journey.cjs
  // exercises the same worker protocol against both installed listeners.
  function classify(d){
    if(!d||typeof d!=='object'||Array.isArray(d))return 'fault';
    const {status:s}=d;
    if(s!==undefined&&(!s||typeof s!=='object'||Array.isArray(s)||s.saveError!=null))return 'fault';
    if('saveState' in d){
      return Object.keys(d).length===3&&d.saveState===true&&typeof d.play==='string'&&
        d.play.trim()&&typeof s?.saving==='boolean'?'save':'fault';
    }
    if(!Number.isSafeInteger(d.id)||d.id<1)return 'fault';
    if('resumeStage' in d){
      const a=d.resumeStage;
      return Object.keys(d).length===2&&Array.isArray(a)&&a.length===5&&
        Array.from(a).every(Number.isFinite)?'progress':'fault';
    }
    if('retry' in d){
      return d.retry===true&&(d.reason===undefined||typeof d.reason==='string')&&
        Object.keys(d).every(k=>['id','retry','reason'].includes(k))?'retry':'fault';
    }
    if(d.ok!==true||'error' in d||'reason' in d||'saveError' in d)return 'fault';
    if(d.proof&&(!s||!d.value||typeof d.value!=='object'||Array.isArray(d.value)))return 'fault';
    return 'reply';
  }
  window.Worker=class extends Native{
    postMessage(m,...args){
      if(m.op==='play'&&window.doorTrace)doorTrace.push({kind:'send',op:m.command.op,t:performance.now()});
      window.roomJourney?.sent(m);
      return super.postMessage(m,...args);
    }
    constructor(...args){
      super(...args);
      this.addEventListener('error',()=>{fixture.failed=true});
      this.addEventListener('messageerror',()=>{fixture.failed=true});
      if(args[1]?.name==='andnd-room-clips-1'){
        this.addEventListener('message',({data})=>{if(Array.isArray(data)&&data.length)fixture.clips++});
        return;
      }
      this.addEventListener('message',({data:d})=>{
        const kind=classify(d);
        if(kind==='fault')fixture.failed=true;
        if(kind!=='reply')return;
        window.roomJourney?.received(d);
        if(!d.proof)return;
        const v=d.value;
        if(d.timing&&window.doorTrace)doorTrace.push({kind:'reply',t:performance.now(),parts:d.timing,baked:!!d.baked});
        const received=performance.now();
        // A batched walk returns the public lineage with its
        // final receipt. Earlier decisions share its observed arrival.
        for(const row of v.trail??[])fixture.feedback[row.revision]=received;
        fixture.feedback[v.revision]=received;
        fixture.view={revision:v.revision,actor:v.actor,place:v.place,actions:v.actions,
          frame:!!v.frame,orbit:!!v.frame?.orbit,floor:!!v.frame?.floor,walk:!!v.frame?.walk,
          pending:v.pending,encounter:v.encounter,level:v.sheet?.level,complete:!!v.outcome,
          speed:v.sheet?.speed,fast:v.rulePreferences?.values?.fastRun===true,vector:v.frame?.vector,
          preferenceWrites:v.rulePreferences?.revision??0,
          portals:v.frame?.portals?.map(row=>row.choice)??[],proof:d.proof,
          pendingCount:d.status.pending};
      });
    }
  };
  window.ZeroLink={ready:()=>true,cancel(){},send(id,raw){
    const op=JSON.parse(raw).op;
    if(!prepare){
      if(op!=='hello'){fixture.hosted++;fixture.failed=true}
      return false;
    }
    if(!['hello','house-read'].includes(op)&&!(prepare==='paired'&&op==='sync')){fixture.failed=true;return false}
    window.testPack(id,raw).then(reply=>{
      if(fixture.holdFirst&&op==='sync'&&JSON.parse(raw).kind==='put'&&!fixture.held){
        fixture.held=true;
        fixture.deliver=()=>window.andndZeroReply(id,reply);
      }else window.andndZeroReply(id,reply);
    },()=>{fixture.failed=true});
    return true;
  }};
}
// Instrument only the isolated fixture. Capture actual presentation and
// frame gaps separately from driver waits, deliberate approach and storage.
function traceRooms(){
  window.doorTrace=[];
  document.addEventListener('click',()=>doorTrace.push({kind:'tap',t:performance.now()}),true);
  const gl=WebGLRenderingContext.prototype,scalar=gl.uniform3f;
  gl.uniform3f=function(k,r,g,b){
    if(r===.54&&g===.60&&b===.68)doorTrace.push({kind:'dim',t:performance.now()});
    return scalar.call(this,k,r,g,b);
  };
  const draw=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(source,...rest){
    const r=draw.call(this,source,...rest);
    if(this.canvas.matches('.rv-board')&&source instanceof HTMLCanvasElement&&!source.matches('.rv-board')){
      const t=performance.now(),trace=doorTrace;
      trace.push({kind:'blit',t});
      const board=this.canvas;
      queueMicrotask(()=>{
        if(board.isConnected&&board.closest('.rv-room:not([hidden])')&&
           document.querySelector('.rv-actions button:not([disabled]),[id^="session-action-"]:not([hidden]):not([disabled])'))
          trace.push({kind:'usable',t:performance.now()});
      });
    }
    return r;
  };
  const decode=Image.prototype.decode;
  Image.prototype.decode=async function(){
    const t=performance.now();await decode.call(this);
    doorTrace.push({kind:'decoded',t:performance.now(),start:t});
  };
  (function frame(){
    doorTrace.push({kind:'frame',t:performance.now(),
      board:!!document.querySelector('.rv-room:not([hidden]) .rv-board')});
    requestAnimationFrame(frame);
  })();
}
function setup(pack,stats,peer){
  const api=require('../campaign/offline/pack/index.cjs'),m=pack.manifest;
  return (id,raw)=>{
    const q=JSON.parse(raw);
    if(q.op==='sync'&&peer){
      const sync=peer.handle(q);
      if(sync.state==='ack')stats.acks++;
      return JSON.stringify({id,status:'sync',sync});
    }
    if(q.op==='hello'){
      check(q.sync===2);
      return JSON.stringify({id,status:'ready',sync:2,manifest:m,rules:1,ruleEffects:1,routine:1,rolls:1,
        magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,stride:1});
    }
    check(q.op==='house-read'&&q.v===2&&q.generation===m.generation&&Number.isInteger(q.offset)&&
      q.offset>=0&&q.offset<m.size&&Number.isInteger(q.count)&&q.count>0&&q.count<=16);
    const chunks=[];
    for(let at=q.offset;at<m.size&&chunks.length<q.count;at+=m.chunkSize)chunks.push(api.chunk(pack,m.generation,at));
    stats.batches++;stats.chunks+=chunks.length;
    return JSON.stringify({id,status:'house',chunks});
  };
}
async function run(name,android,key){
  const {draft,commands}=route(name);
  const width=name==='A'&&process.env.ROOM_WIDTH!=='390'?320:390;
  const tag=name+'-'+(android?'android':'browser')+'-'+key;
  const where=path.join(dir,'runs',tag);
  fs.mkdirSync(where,{recursive:true,mode:0o700});
  check(fs.realpathSync(where)===where&&!(fs.statSync(where).mode&0o077));
  const report=path.join(where,'events.jsonl'),record=path.join(where,'run.json');
  const journey=!!(process.env.ROOM_JOURNEY||process.env.ROOM_JOURNEY_ONLY);
  const worker=journey&&!android&&process.env.ROOM_JOURNEY_BUILD?
    Buffer.from(fixtureWorker()):fs.readFileSync(workerFile);
  let html;
  if(android){
    const apk=path.join(root,'private/death-house-playthrough/r1/1.3/android/fixture.apk');
    const read=file=>require('node:child_process').execFileSync('unzip',['-p',apk,'assets/'+file],{maxBuffer:16*1024*1024});
    check(sha(read('house-worker.js'))===sha(worker),'Wrong worker asset');
    html=read('ANDND-Play.html');
  }else html=process.env.HOUSE41_HTML?fs.readFileSync(process.env.HOUSE41_HTML):Buffer.from(require('../game/build.cjs').assemble());
  const build=sha(html),bundle=sha(worker),api=require('../campaign/offline/pack/index.cjs');
  let device,page,tap,current,phase='preparation',captures=0,resumes=0,seq=0;
  const stats={batches:0,chunks:0},errors=[],visited=new Set(),observed=new Set();
  const paired=!!process.env.ROOM_PAIRED;
  let peer;
  if(paired){
    check(!android&&name==='A'&&(process.env.ROOM_RAPID||journey)&&!fs.existsSync(record));
    const directory=path.join(where,'isolated-peer');
    fs.mkdirSync(directory,{mode:0o700});
    const dm=require('../campaign/dm-house43.cjs').open();
    peer=require('../campaign/offline/sync/desktop.cjs').open({directory,dm,generation:api.generation});
    stats.acks=0;
  }
  const log=row=>fs.appendFileSync(report,JSON.stringify(row)+'\n',{mode:0o600});
  function write(){
    fs.writeFileSync(record,JSON.stringify({key:tag,build,bundle,generation:api.generation,width,android,
      phase,seq,revision:current?.revision,proof:current?.proof,captures,resumes,stats,errors},null,2),{mode:0o600});
  }
  async function capture(id){
    if(current?.walk&&/^\w\d+$/.test(id)){
      const board=page.locator('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
      await board.waitFor({state:'visible',timeout:5000});
      if(name==='A'&&[9,11,13].includes(current.revision))
        check((await board.getAttribute('aria-label'))?.includes('Tap a floor square'),'Walking unavailable');
      // A label below the map may have been tapped from a scrolled position.
      await board.scrollIntoViewIfNeeded();
    }
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    fs.writeFileSync(path.join(where,id+'.png'),await device.screenshot(),{mode:0o600});
    captures++;
  }
  async function start(prepare){
    await device?.close();device=null;
    const url='https://appassets.androidplatform.net/ANDND-Play.html';
    if(android)device=await require('./house41-android.cjs').open({width,reset:prepare});
    else{
      const {chromium}=require('playwright');
      const ctx=await chromium.launchPersistentContext(path.join(where,'browser'),{executablePath:process.env.CHROME||'/tmp/chromium',
        offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?568:844},
        args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
      await ctx.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):
        r.request().url()===new URL('/house-worker.js',url).href?
          r.fulfill({contentType:'text/javascript',body:worker}):r.abort());
      const p=ctx.pages()[0]||await ctx.newPage();
      device={page:p,tap:x=>(typeof x==='string'?p.locator(x):x).tap(),screenshot:()=>p.screenshot(),close:()=>ctx.close()};
    }
    page=device.page;tap=device.tap;
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.name));
    if(prepare||peer)await page.exposeFunction('testPack',setup(api.compile(),stats,peer));
    await page.addInitScript(bridge,paired?'paired':prepare);
    if(journey)await page.addInitScript(require('./room-journey.cjs').install);
    if(process.env.ROOM_TRACE)await page.addInitScript(traceRooms);
    if(android)await page.reload();else await page.goto(url);
    await page.waitForFunction(warm=>fixture.failed||DMConnect.local?.ready&&!DMConnect.local.loading&&
      (warm?DMConnect.linked():!DMConnect.linked()&&DMConnect.phase==='offline'),prepare||paired,{timeout:prepare?120000:60000});
    check(await page.evaluate(()=>!fixture.failed)&&!errors.length,'Load failed');
    if(!android&&prepare&&width===320){await tap('#areaSettings');await tap('#toggle-large');await tap('#areaBack')}
  }
  async function ready(rev,maybeTalk=false){
    await page.waitForFunction(([rev,talk])=>fixture.failed||CampaignApp.screen==='sessionRetry'||
      fixture.view&&CampaignApp.screen==='sessionPlay'&&!document.querySelector('.rv-stop:not([hidden])')&&
      (rev===null||fixture.view.revision===rev||talk&&fixture.view.revision===rev+1),
      [rev,maybeTalk],{timeout:60000});
    const next=await page.evaluate(online=>!fixture.failed&&!fixture.hosted&&DMConnect.linked()===online&&
      CampaignApp.screen==='sessionPlay'&&fixture.view,paired);
    check(!errors.length&&next&&next.proof?.length===64&&(paired?
      next.pendingCount>=0&&next.pendingCount<=next.revision+1:next.pendingCount===next.revision+1+next.preferenceWrites),'Local decision unavailable');
    current=next;
  }
  async function reopen(){
    const before=current;
    await start(false);
    check(await page.locator('[id^="session-resume-"]').count()===1,'Unexpected bookmark count');
    await tap('#session-resume-0');await ready(before?.revision??null);
    if(before)check(before.proof===current.proof&&eq(before.actions,current.actions)&&
      (paired||before.pendingCount===current.pendingCount)&&before.actor===current.actor,'Reopen mismatch');
    resumes++;log({resume:true,rev:current.revision,actor:current.actor,proof:current.proof,width});
  }
  async function select(c){
    const v=current,matches=v.actions.filter(a=>a.verb===c.verb&&a.label===c.label);
    check(v.actor===c.actor&&matches.length===c.count,'Visible offer mismatch');
    const a=matches[c.index],i=v.actions.indexOf(a);
    let node=page.locator('#session-action-'+i);
    if(await node.count()&&await node.evaluate(n=>n.hidden)){
      if(c.verb==='confirm'&&await page.locator('.roll-prompt .ar-main').isVisible())node=page.locator('.roll-prompt .ar-main');
      else{
        const at=v.portals.indexOf(a.id);
        check(at>=0,'Missing action label');
        node=page.locator('.rv-actions button').nth(at);
      }
    }else{
      const parent=node.locator('xpath=ancestor::details[not(@open)]/summary');
      if(await parent.count())await tap(parent.first());
    }
    await tap(node);
    if(c.roller)await tap('#session-roller-current');
    if(c.advance){
      await tap('#session-growth-review');await page.locator('#session-growth-confirm').waitFor();
      await capture(c.checkpoint+'-review');await tap('#session-growth-confirm');
    }
  }
  // Alternate the real room controls without screenshots, dwell or a cache-
  // readiness condition between taps. Observe a new interactive frame only.
  async function rapid(){
    check(name==='A'&&process.env.ROOM_TRACE&&current.place==='Library');
    const results=[];
    await page.evaluate(()=>window.doorTrace=[]);
    for(let i=0;i<6;i++){
      const dest=i%2?'Library':'Upper hall';
      const exits=current.actions.filter(a=>a.verb==='go'&&a.label.endsWith('· '+dest));
      check(exits.length===1,'Ambiguous reversal');
      const rev=current.revision;
      await select({actor:current.actor,verb:'go',label:exits[0].label,count:1,index:0});
      await ready(rev+2);
      check(current.place===dest&&current.orbit&&current.floor&&!current.pending,'Wrong landing');
      results.push(current.proof);
    }
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const trace=await page.evaluate(()=>window.doorTrace);
    const clips=await page.evaluate(()=>fixture.clips);
    check(clips>0,'No off-thread scenery received');
    stats.clips=clips;
    fs.writeFileSync(path.join(where,'rapid.json'),JSON.stringify({trace,results}),{mode:0o600});
    const taps=trace.filter(r=>r.kind==='tap');
    check(taps.length===6,'Wrong number of taps');
    const measured=taps.map(({t},i)=>{
      const part=trace.filter(r=>r.t>=t&&r.t<(taps[i+1]?.t??Infinity));
      const calls=part.filter(r=>r.kind==='send'),answers=part.filter(r=>r.kind==='reply');
      check(calls.length===answers.length&&calls.length===1&&calls[0].op==='walk',
        'Expected exactly one route');
      const drawn=part.find(r=>r.kind==='blit'&&r.t>=answers.at(-1).t);
      check(drawn&&part.some(r=>r.kind==='dim')&&part.every(r=>r.kind!=='frame'||r.board),'Missing scene');
      const frames=trace.filter(r=>r.kind==='frame');
      const usable=part.find(r=>r.kind==='usable'&&r.t>=drawn.t);
      check(usable,'Missing interactive destination');
      const first=Math.max(0,frames.findLastIndex(r=>r.t<=t)),after=frames.findIndex(r=>r.t>=usable.t);
      check(after>first,'Missing frame measurements');
      const gaps=frames.slice(first+1,after+1).map((f,j)=>f.t-frames[first+j].t);
      const ms=n=>Math.round(n*10)/10;
      return {tapToDraw:ms(drawn.t-t),tapToUsable:ms(usable.t-t),afterThreshold:ms(drawn.t-calls[0].t),
        frameGap:gaps.length?ms(Math.max(...gaps)):null,worker:answers.map(r=>ms(r.parts[1])),
        hits:answers.reduce((n,r)=>n+r.parts[3],0),join:ms(answers[0].parts[6])};
    });
    fs.writeFileSync(path.join(where,'reversals.json'),JSON.stringify(measured,null,2)+'\n',{mode:0o600});
    console.log('Reversals',JSON.stringify(measured));
  }
  async function walkJourney(){
    check(name==='A'&&['Library','Upper hall'].includes(current.place)&&current.walk,'Need an active Library route');
    phase='journey';
    // With the grouped party standing at the Library entrance the reader
    // offers no floor destinations. Use its ordinary return to the hall.
    if(current.place==='Library'){
      const exits=current.actions.filter(a=>a.verb==='go'&&a.label.endsWith('· Upper hall'));
      check(exits.length===1,'Missing hall approach');
      const rev=current.revision;
      await select({actor:current.actor,verb:'go',label:exits[0].label,count:1,index:0});
      await ready(rev+2);
      check(current.place==='Upper hall'&&current.walk,'Wrong approach landing');
    }
    const result=await require('./room-journey.cjs').run({page,device,where});
    await ready(result.finish);
    check(current.place===result.place&&!current.pending&&current.floor&&current.walk,'Incorrect journey landing');
    stats.journey=result.summary;
    console.log('Journey',JSON.stringify(result.summary));
  }
  // Append to the disposable Android journey after sealing the paired
  // comparison. No extra gameplay just to build a walking fixture.
  async function pace(){
    check(android&&!paired&&current.walk&&Number.isFinite(current.speed),'Need a walking actor');
    const {speed,revision}=current;
    const field=page.locator('#session-rules-value-fastRun');
    const changes=[['1','2'],['2','3'],['3',null]];
    for(const [from,to] of changes.slice(current.fast?1:0)){
      await tap('#session-optional-rules');
      await field.waitFor();
      check(await field.inputValue()===from,'Wrong exploration rate');
      if(!to){await device.back();break}
      await field.selectOption(to);
      await tap('#session-rules-apply');await ready(revision);
      check(current.fast&&current.preferenceWrites===1&&current.speed===speed,'Pace changed character sheet');
    }
    await ready(revision);
    await page.locator('.rv-board').waitFor({state:'visible'});
    const step=current.actions.find(a=>a.verb==='step');
    check(step,'No offered single step');
    await select({actor:current.actor,verb:'step',label:step.label,count:1,index:0});
    await ready(revision+1);
    check(current.speed===speed&&current.vector===1&&current.walk,'Missing final walk or changed movement');
    console.log('PASS 1x → 2x → 3x, re-opened settings, unchanged speed, one rule write and one vector step');
  }
  async function coldReturn(){
    const expected=current?.revision;
    await reopen();
    if(expected===undefined&&current.place==='Upper hall'){
      // Reuse the prior disposable return during a scoped build repair.
      const exits=current.actions.filter(a=>a.verb==='go'&&/library/i.test(a.label));
      check(exits.length===1,'Missing fixture return');
      const rev=current.revision;
      await select({actor:current.actor,verb:'go',label:exits[0].label,count:1,index:0});
      await ready(rev+2);
      await reopen();
    }
    check(current.place==='Library','Wrong fixture');
    const rev=current.revision;
    await page.waitForFunction(()=>doorTrace.some(x=>x.kind==='dim'));
    await capture('restored');
    const exits=current.actions.filter(a=>a.verb==='go'&&/upper hall/i.test(a.label));
    check(exits.length===1,'No unambiguous return');
    await page.evaluate(()=>window.doorTrace=[]);
    await select({actor:current.actor,verb:'go',label:exits[0].label,count:1,index:0});
    await ready(rev+2);
    check(current.place==='Upper hall'&&current.floor&&current.orbit,'Return missing');
    await capture('returned');
    const trace=await page.evaluate(()=>window.doorTrace);
    fs.writeFileSync(path.join(where,'return-trace.json'),JSON.stringify(trace),{mode:0o600});
    check(trace.some(r=>r.kind==='dim'),'Missing remembered scene');
    console.log('PASS cold restore, personal dim layer, reverse and pending count');
  }
  try{
    if(process.env.ROOM_JOURNEY_ONLY){
      check(android&&!paired&&name==='A'&&!fs.existsSync(record));
      await reopen();await walkJourney();write();return;
    }
    if(process.env.ROOM_PACE_ONLY){
      check(android&&!paired&&name==='A'&&!fs.existsSync(record));
      await reopen();await pace();write();return;
    }
    if(process.env.ROOM_COLD_ONLY){
      check(android&&process.env.ROOM_TRACE&&name==='A'&&!fs.existsSync(record));
      await coldReturn();write();return;
    }
    if(fs.existsSync(record)){
      const prev=JSON.parse(fs.readFileSync(record));
      check(prev.build===build&&prev.bundle===bundle&&prev.phase!=='done'&&prev.revision!==undefined,'Previous run unavailable');
      ({captures,resumes}=prev);Object.assign(stats,prev.stats);
      await reopen();
      check(prev.revision<=current.revision&&(prev.revision!==current.revision||prev.proof===current.proof));
      if(journey&&prev.phase==='journey'&&!paired){await walkJourney();write();return}
      seq=commands.findIndex(c=>c.expected.revision>current.revision);
      if(seq<0)seq=commands.length;
    }else{
      await start(true);check(stats.chunks>=Math.ceil(api.size/api.chunkSize));
      await capture('prepared');phase='start';
      await start(false);await create(page,draft,tap);await ready(0);
      if(paired){
        // Delay one real acknowledgment before any movement. Release it
        // only after all six reversals. Never delay a tap for preparation.
        await page.evaluate(()=>{fixture.holdFirst=true;DMConnect.local.flush()});
        await page.waitForFunction(()=>fixture.failed||fixture.held);
        check(stats.acks===1,'Expected one outstanding acknowledgment');
      }
      await capture('start');write();
    }
    for(;seq<commands.length;seq++){
      const c=commands[seq],following=commands[seq+1];
      phase=c.checkpoint;
      if(c.auto&&current.revision===c.expected.revision)continue;
      const cross=following?.auto==='passage',talk=c.verb==='talk'&&following?.verb==='confirm';
      if(cross&&process.env.ROOM_DWELL&&current.revision>7)
        await new Promise(resolve=>setTimeout(resolve,Number(process.env.ROOM_DWELL)));
      const actor=current.actor,started=await page.evaluate(()=>performance.now());
      if(process.env.ROOM_TRACE)await page.evaluate(()=>window.doorTrace=[]);
      await select(c);
      await ready((cross||talk?following:c).expected.revision);
      const [elapsed,first]=await page.evaluate(([start,revision])=>
        [performance.now()-start,fixture.feedback[revision]-start].map(Math.round),[started,c.expected.revision]);
      check(first>=0&&first<=elapsed,'Missing decision timing');
      const autoTalk=talk&&current.revision===following.expected.revision;
      const end=cross||autoTalk?following:c,e=end.expected;
      if(name==='A'&&[9,11].includes(e.revision)){
        check(current.orbit&&current.walk&&current.floor,'Missing connected room at '+e.revision);
        await page.waitForSelector('#session-room .rv-room:not([hidden]) canvas',{state:'visible',timeout:5000});
      }
      check(current.actor===e.actor&&current.pending===e.pending&&current.place===e.place&&
        current.level===e.level&&current.complete===e.complete&&current.encounter===e.encounter,'Checkpoint mismatch');
      const newPlace=!visited.has(current.place);visited.add(current.place);
      const visual=current.encounter?'battle':c.advance?'level':c.roll?'roll':c.verb;
      const shot=newPlace||end.milestone||e.complete||!observed.has(visual);
      if(shot){await capture(c.checkpoint);observed.add(visual)}
      if(process.env.ROOM_TRACE&&cross){
        const trace=await page.evaluate(()=>window.doorTrace);
        fs.writeFileSync(path.join(where,c.checkpoint+'-trace.json'),JSON.stringify(trace),{mode:0o600});
      }
      log({checkpoint:c.checkpoint,rev:e.revision,width,actor,verb:c.verb,elapsed,first,shot:!!shot,
        frame:current.frame,floor:current.floor,orbit:current.orbit,walk:current.walk,
        place:sha(current.place),battle:current.encounter,level:current.level,pending:current.pending,ended:e.complete,
        passage:cross,dialogue:autoTalk,proof:current.proof,pendingCount:current.pendingCount});
      if(seq%10===0||e.complete){write();console.log('Step',phase,e.revision,'captures',captures)}
      if(name==='B'&&(end.milestone==='pending'||end.milestone==='decision'||c.advance&&current.level===2))await reopen();
      if(autoTalk)seq++;
      const limit=process.env.HOUSE42_LIMIT||(journey?17:null);
      if(limit&&e.revision>=Number(limit)){
        write();
        if(journey)await walkJourney();
        if(process.env.ROOM_RAPID)await rapid();
        if(paired){
          check(stats.acks===1&&current.pendingCount===current.revision+1,'Gameplay waited for sync');
          stats.pendingWhileHeld=current.pendingCount;
          await page.evaluate(()=>fixture.deliver());
        }
        if(paired)await page.waitForFunction(()=>DMConnect.local.dm(JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1'))[0]));
        if(journey&&process.env.ROOM_PARTIAL){
          await reopen();
          check(current.revision===stats.journey.partial.revision&&current.walk,'Partial recovery mismatch');
          console.log('PASS reopened reached prefix');
        }else if(process.env.ROOM_RETURN&&name==='A'){
          await coldReturn();
        }
        if(paired){
          await page.waitForFunction(()=>DMConnect.local.dm(JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1'))[0]));
          check(stats.acks>=current.revision+1,'Desktop is missing decisions');
        }
        write();
        if(process.env.ROOM_PACE)await pace();
        return;
      }
    }
    check(current.complete&&!current.actions.length,'Conclusion missing');
    await reopen();check(current.complete,'Conclusion lost');phase='done';write();
    console.log('PASS',tag,'commits',current.revision,'reopens',resumes,'captures',captures);
  }catch(e){
    write();if(device)await capture('blocked-'+phase).catch(()=>{});
    fs.writeFileSync(path.join(where,'blocked.txt'),String(e.stack).slice(0,2400),{mode:0o600});
    throw e;
  }finally{await device?.close();peer?.close()}
}
module.exports={fixtureWorker,run,setup,bridge};
if(require.main===module){
 const [name,mode,key]=process.argv.slice(2);
 if(name==='--worker')writeWorker();
 else{
   check(['A','B'].includes(name)&&['android','browser'].includes(mode)&&/^[a-z0-9]+$/.test(key),'Use A or B, android or browser, unique run key');
   run(name,mode==='android',key).catch(e=>{
     console.error('HOLD',e.name,e.stack?.match(/house42-play.cjs:\d+/g)?.slice(0,4));process.exitCode=1;
   });
 }
}
