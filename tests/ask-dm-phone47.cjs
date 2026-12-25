// One public synthetic campaign, one local TLS listener, no Android device,
// login, real credential, network provider, private file or installed app.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),tls=require('node:tls');
const {execFileSync}=require('node:child_process'),{once}=require('node:events');
const {randomBytes}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {serve}=require('../campaign/session-zero44.cjs');
const {create}=require('../campaign/ask-dm47.cjs');
const {assemble}=require('../game/build.cjs');
const app=require('../campaign/chatgpt47.cjs'),{storage,random}=require('../campaign/chatgpt-store47.cjs');
const evidence=path.resolve(__dirname,'../evidence/production/typed50');
const snap=process.argv.includes('--screens'),cancelOnly=process.argv.includes('--cancel');
const token=()=>randomBytes(32).toString('hex'),short=()=>token().slice(0,32);
let stage='initialization';
function certificate(dir,address){
  const bin=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:
    ['/run/host/usr/lib64/ld-linux-x86-64.so.2','--library-path','/run/host/usr/lib64','/run/host/usr/bin/openssl'];
  const out=n=>path.join(dir,n);
  execFileSync(bin[0],[...bin.slice(1),'req','-x509','-nodes','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
    '-days','1','-subj','/CN=Fixture','-addext','subjectAltName=IP:'+address,'-keyout',out('key'),'-out',out('cert')],{stdio:'ignore'});
  return {cert:fs.readFileSync(out('cert')),key:fs.readFileSync(out('key'))};
}
async function main(){
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-dm-phone-')),address='127.0.0.1',client=token();
  let browser,server,dm;
  try{
    const c={...certificate(dir,address),dir,address,peer:address};
    const play=short(),stamp=token(),label='Light · Action · 1 hour';
    const view={name:'Ada',role:'wizard',sheet:{creator:2,level:1},stamp,actor:'ally',revision:6,
      place:'The pier',text:'A lantern hangs beside the door.',journal:[],together:true,grouped:false,
      facts:['A single brass token lies in plain sight on the pier.','PRIVATE-FIXTURE'],
      actions:[{id:'local-light',verb:'ability',label},{id:'local-door',verb:'inspect',label:'Open the door'}]};
    const save={view,inventory:['PRIVATE-PACK'],rolls:[4,5]},before=JSON.stringify(save);
    let active=view,previews=0;
    const session={handle(q){
      assert.equal(q.play,play);
      if(q.op==='resume')return structuredClone(active);
      assert.equal(q.op,'choose');assert.equal(q.stamp,stamp);assert.equal(q.choice,view.actions[0].id);
      previews++;
      return {...view,pending:true,revision:7,stamp:token(),actions:[
        {id:'confirm',verb:'confirm',label:'Confirm · '+label},{id:'cancel',verb:'cancel',label:'Cancel'}]};
    }};
    const store=storage(dir);
    const profile={mode:'ready',client:'offline_fixture',slot:random(),subject:token()};

    const mode=value=>{profile.mode=value;registration.binding=random();store.save(registration)};
    const settings={...profile,scope:'chatgpt.tokens.use.direct',access:'fixture',refresh:'fixture',expires:Date.now()+300000};
    const vault={async get(){return settings}};
    const packets=[],reviews=[],counts={};
    let ack=0,duration=0,drop=!cancelOnly,hold=cancelOnly,bad=false,answer={kind:'action',indices:[0]};
    const adapter=app.open({root:dir,vault,fetcher:async(url,options)=>{
      const body=JSON.parse(options.body);
      assert(url.endsWith('/responses'));assert.equal(body.store,false);
      const packet=JSON.parse(body.input[0].content);
      packets.push(packet);
      const start=performance.now();
      if(!cancelOnly&&packets.length===1){await delay(8200);duration=Math.round(performance.now()-start)}
      if(hold)await new Promise(resolve=>options.signal.addEventListener('abort',resolve,{once:true}));
      options.signal.throwIfAborted();
      assert(body.text.format.strict);
      const text=JSON.stringify({answer});
      const response={status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]};
      return new Response('data: '+JSON.stringify({type:'response.completed',response})+'\n\n',
        {headers:{'content-type':'text/event-stream'}});
    }});
    dm=create(session,adapter);
    async function start(d){
      if(server){server.close();await once(server,'close')}
      server=serve(c,session,()=>true,d);
      server.listen(0,address);await once(server,'listening');
    }
    async function wire(request,id=short(),auth=client){
      const socket=tls.connect({host:address,port:server.address().port,ca:c.cert});
      socket.setTimeout(8000,()=>socket.destroy(Error('timeout')));
      await once(socket,'secureConnect');
      socket.write(JSON.stringify({id,request,token:auth})+'\n');
      const buf=[];for await(const b of socket)buf.push(b);
      const reply=JSON.parse(Buffer.concat(buf));
      assert.equal(reply.id,id);return reply;
    }
    stage='compatibility';
    await start(dm);
    const hello={op:'hello',version:44};
    assert.deepEqual(Object.keys(await wire(hello)).sort(),['id','status']);
    assert.equal((await wire({...hello,dm:47})).dm,undefined);
    const first=await wire({...hello,dm:48});
    assert.equal(first.dm,48);assert.equal(first.plan,'signed-out');
    const registration=store.initialize();registration.profiles=[profile];registration.selected=0;
    mode('ready');
    assert.equal((await wire({...hello,dm:47})).dm,47);
    assert.equal((await wire({...hello,dm:48})).plan,'ready');
    assert.equal((await wire({op:'dm-send'},short(),token())).status,'denied');
    assert.equal((await wire({op:'dm-other'})).status,'unavailable');
    const html=path.join(dir,'ANDND-Play.html');
    fs.writeFileSync(html,assemble());
    execFileSync(process.execPath,[require.resolve('./quest-bundle.cjs')],{cwd:dir});
    stage='browser';
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--disable-background-networking','--no-first-run','--disable-sync']});
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true});
    p.on('pageerror',()=>bad=true);
    p.setDefaultTimeout(13500);
    const bookmarks='andnd.campaign.bookmarks.1';
    await p.exposeFunction('bridge47',async(id,json)=>{
      const q=JSON.parse(json),start=performance.now();
      counts[q.op]=(counts[q.op]||0)+1;
      if(q.op==='dm-review')reviews.push(q);
      else if(Object.hasOwn(q,'question')||Object.hasOwn(q,'typed'))bad=true;
      const response=await wire(q,id);
      if(cancelOnly&&q.op==='dm-cancel')return '';
      if(q.op==='dm-send'&&drop){
        assert.equal(response.dm?.state,'pending');
        drop=false;ack=Math.ceil(performance.now()-start);return '';
      }
      return JSON.stringify(response);
    });
    await p.addInitScript(({bookmarks,play})=>{
      if(!localStorage.getItem(bookmarks))localStorage.setItem(bookmarks,JSON.stringify([play]));
      window.localAndroid=true;
      window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
        bridge47(id,json).then(r=>window.andndZeroReply(id,r),()=>window.andndZeroReply(id,''));return true;
      }};
    },{bookmarks,play});
    const tap=async name=>{stage=name;await p.locator('#session-'+name).tap()};
    const wait=async screen=>{stage=screen;await p.waitForFunction(s=>CampaignApp.screen==='session'+s,screen)};
    const back=async()=>{stage='back';await p.locator('#areaBack').tap()};
    const has=async txt=>assert((await p.locator('main').innerText()).includes(txt),stage);
    const screenshot=async name=>{
      assert(await p.locator('main').evaluate(m=>m.scrollWidth<=m.clientWidth));
      if(snap)await p.screenshot({path:path.join(evidence,'phone-'+name+'.png')});
    };
    const resume=async()=>{
      stage='connection';await p.waitForFunction(()=>DMConnect.linked());
      await tap('resume-0');await wait('Play');
    };
    const question='Should I cast Light before trying the door?',preset='What should I do next?';
    const box=p.locator('textarea#session-dm-text'),send=p.locator('#session-dm-send');
    const ask=async(text=question)=>{
      await tap('dm-open');await wait('DMEdit');
      await box.fill(text);assert(await send.isEnabled());
    };
    const noDraft=async()=>{
      const saved=await p.evaluate(()=>JSON.stringify(localStorage));
      assert(!saved.includes(question)&&!saved.includes(preset),'Draft leaked to phone storage');
    };
    await p.goto(pathToFileURL(html).href);await resume();
    if(cancelOnly){
      await tap('dm-open');await wait('DMEdit');await screenshot('edit');
      await back();await ask();await screenshot('typed');await tap('dm-send');await wait('DMWait');
      await tap('dm-cancel');await wait('DMNotice');await has('did not confirm cancellation');await has('Plan usage is unknown');
      await p.reload();await resume();await tap('dm-open');await wait('DMEdit');
      assert(!counts['dm-status']);assert.equal(packets.length,1);assert.equal(counts['dm-cancel'],1);
      assert.equal(counts['dm-send'],1);assert(!previews);assert.equal(before,JSON.stringify(save));
      mode('identity');await box.fill(question);await tap('dm-send');await wait('DMNotice');await has('Nothing was sent');
      await screenshot('denied');await tap('dm-edit');await wait('DMEdit');await back();
      await wait('Play');assert(!bad);
      console.log('PASS lost cancellation acknowledgment, reopening, denied plan status. No recovered reply, second send or choice.');
      return;
    }
    await tap('dm-open');await wait('DMEdit');await screenshot('edit');
    assert(await send.isDisabled());
    await box.fill('   ');assert(await send.isDisabled());
    await box.fill(question);assert(await send.isEnabled());await noDraft();
    for(let i=0;i<4;i++){
      await tap('dm-quick-'+i);await wait('DMLocal');
      assert.equal(await send.count(),0);
      if(i===1)await screenshot('preset');
      await back();await wait('DMEdit');
      assert.equal(await box.inputValue(),question);
    }
    await back();await wait('Play');
    assert.equal(packets.length,0);assert.equal(reviews.length,0);
    assert(!Object.keys(counts).some(op=>op.startsWith('dm-'))&&!counts.choose);
    assert.equal(JSON.stringify(save),before);
    await ask('  '+question+'  ');await screenshot('typed');
    assert.equal(reviews.length,0);
    await tap('dm-send');await wait('DMNotice');await has('couldn’t confirm submission');
    assert(!drop&&ack<8000);
    assert.deepEqual(reviews,[{op:'dm-review',play,actor:view.actor,stamp,typed:true,question}]);
    await noDraft();
    const recovery=await p.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('andnd.ask.47.'))?.[1]);
    assert.deepEqual(Object.keys(JSON.parse(recovery)).sort(),['actor','operation','review','stamp']);
    assert(!recovery.includes('Ada'));
    await p.reload();await resume();
    assert.equal(counts['dm-send'],1);
    await tap('dm-open');await wait('DMWait');
    stage='foreground polling';
    await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))});
    const reads=counts['dm-status'];await delay(1200);
    assert.equal(reads,counts['dm-status']);
    await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
    await tap('dm-check');await wait('DMReply');await has(label);await screenshot('reply');
    assert(duration>8000);assert.equal(counts['dm-send'],1);assert.equal(packets.length,1);
    assert.deepEqual(packets[0],{question,
      facts:['A door is within reach.','A brass token is visible on the pier.','Your companion is here.'],
      actions:[label,'Open the door']});
    await tap('dm-action');await wait('DMAction');await has('ADA');await has(label);
    await back();await wait('DMReply');await tap('dm-action');await tap('dm-decline');await wait('Play');
    assert.equal(previews,0);assert(!counts.choose);assert.equal(JSON.stringify(save),before);
    mode('identity');
    await ask();await tap('dm-send');await wait('DMNotice');await has('Sign in again');await has('Nothing was sent');
    await screenshot('denied');await tap('dm-leave');await wait('Play');assert.equal(packets.length,1);
    assert.equal(counts['dm-send'],1);
    console.log('Interrupted trip and denied grant',JSON.stringify({ackMs:ack,replyMs:duration,generations:packets.length,counts}));
    // A stale result cannot enter the normal editor or issue a choose.
    mode('ready');await ask(preset);await tap('dm-send');await wait('DMReply');
    assert.equal(packets.length,2);assert.equal(packets[1].question,preset);
    assert.equal(counts['dm-send'],2);assert.equal(reviews.at(-1).typed,true);await noDraft();
    await tap('dm-action');active={...view,stamp:token(),actor:'hero'};
    await tap('dm-choose');await wait('DMNotice');await has('has changed');
    assert.equal(previews,0);assert(!counts.choose);active=view;await tap('dm-reload');await wait('Play');
    // A pending operation is fenced if desktop authorization is disabled.
    hold=true;
    await ask();await tap('dm-send');await wait('DMWait');
    assert.equal(packets.length,3);mode('signed-out');
    await wait('DMNotice');await has('signed out');await has('plan usage is unknown');
    await tap('dm-leave');await wait('Play');
    assert.equal(previews,0);assert.equal(JSON.stringify(save),before);
    assert.equal((await wire({op:'update',installed:46})).status,'current');
    await tap('home');await wait('Home');assert(await p.locator('#areaUpdate').isVisible());
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),bookmarks),JSON.stringify([play]));
    console.log('Stale suggestion and disablement',JSON.stringify({generations:packets.length,counts,unchanged:before===JSON.stringify(save)}));
    // A separate disposable play for identical normal and suggested confirmations.
    hold=false;mode('ready');
    const other=short();
    const original=session.handle.bind(session);
    session.handle=q=>original({...q,play:q.play===other?play:q.play});
    await p.evaluate(({bookmarks,other})=>localStorage.setItem(bookmarks,JSON.stringify([other])),{bookmarks,other});
    await p.setViewportSize({width:320,height:640});await p.reload();await resume();
    await ask();await tap('dm-send');await wait('DMReply');await tap('dm-action');
    await screenshot('action');await tap('dm-choose');await wait('Play');
    const confirmation=await p.locator('main').innerText();assert(confirmation.includes('Confirm · '+label));
    assert(confirmation.includes('ADA'));assert.equal(previews,1);
    assert.equal(await p.locator('#session-dm-open').count(),0);
    await p.reload();await resume();await p.locator('.cp-powers summary').tap();await tap('action-0');await wait('Play');
    assert.equal(await p.locator('main').innerText(),confirmation);assert.equal(previews,2);
    await p.reload();await resume();hold=true;
    await ask();await tap('dm-send');await wait('DMWait');await tap('dm-cancel');await wait('DMNotice');
    await has('cancelled');await has('plan usage is unknown');await tap('dm-leave');await wait('Play');
    assert.equal(counts['dm-cancel'],1);assert.equal(previews,2);
    // Separate synthetic play. Exercise the same rejected-answer path as a
    // live typed submission, then edit, clarify and show grounded facts.
    const third=short(),detail='Which small object is visible on the pier?';
    session.handle=q=>original({...q,play:q.play===third?play:q.play});
    await p.evaluate(({bookmarks,third})=>localStorage.setItem(bookmarks,JSON.stringify([third])),{bookmarks,third});
    await p.setViewportSize({width:390,height:844});await p.reload();await resume();
    hold=false;answer={kind:'facts',indices:[300]};
    await ask(detail);await tap('dm-send');await wait('DMNotice');
    await has('visible facts');await has('attempt 1 for this campaign');await has('plan usage is unknown');
    assert.equal(store.attempts().rows.at(-1).reason,'invalid');
    await screenshot('unverified');await tap('dm-edit');await wait('DMEdit');
    assert.equal(await box.inputValue(),detail);
    answer={kind:'clarify',indices:[]};
    await tap('dm-send');await wait('DMReply');await has('what’s visible');
    await tap('dm-new');await wait('DMEdit');assert.equal(await box.inputValue(),detail);
    answer={kind:'facts',indices:[1]};
    await tap('dm-send');await wait('DMReply');await has('A brass token is visible on the pier.');
    await screenshot('facts');await tap('dm-new');await wait('DMEdit');
    assert.equal(await box.inputValue(),'');
    const total=packets.length;
    await box.fill(detail);await tap('dm-send');await wait('DMReply');
    await has('A brass token is visible on the pier.');
    assert.equal(packets.length,total+1);await tap('dm-leave');await wait('Play');
    console.log('PASS rejected reference and receipt, draft recovery, clarification, visible detail and uncapped fourth send.');
    await start(null);
    assert.equal((await wire({...hello,dm:47})).dm,undefined);
    assert.equal((await wire({...hello,dm:48})).dm,undefined);
    await p.reload();await resume();assert.equal(await p.locator('#session-dm-open').count(),0);
    assert(!bad);assert.equal(before,JSON.stringify(save));
    console.log('PASS four local presets, typed AI routing including identical preset text, private drafts, isolated TLS, interrupted send, identical pending offers, cancel, older host.');
    console.log(JSON.stringify({generations:packets.length,counts,previews,commits:0,live:0}));
  }finally{
    await browser?.close();server?.close();dm?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error('Offline phone check failed at',stage,e.name,e.code,e.stack?.split('\n').filter(l=>l.trimStart().startsWith('at ')).slice(0,5),e.stack?.split('\n').find(l=>l.includes('ask-dm-phone47.cjs:'))?.trim());process.exitCode=1});
