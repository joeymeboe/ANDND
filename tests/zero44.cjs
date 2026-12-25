// One isolated phone-width trip through the actual TLS server. The browser
// substitutes a loopback transport for Android's pinned native socket.
'use strict';
const fs=require('node:fs'),path=require('node:path'),tls=require('node:tls');
const {execFileSync}=require('node:child_process'),{once}=require('node:events');
const {randomBytes}=require('node:crypto'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {serve}=require('../campaign/session-zero44.cjs');
const {openPlaytest}=require('../campaign/session-desktop40.cjs');
const {assemble}=require('../game/build.cjs');
let stage='prepare';
async function main(){
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.resolve('private/android/zero-test-'));
  const file=n=>path.join(dir,n),address='127.0.0.1';
  const secret=()=>randomBytes(32).toString('hex'),client=secret();
  let browser,session,server;
  try{
    const bin=fs.existsSync('/usr/bin/openssl')?['/usr/bin/openssl']:
      ['/usr/bin/host-spawn','-no-pty','/usr/bin/openssl'];
    execFileSync(bin[0],[...bin.slice(1),'req','-x509','-nodes','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-days','1','-subj','/CN=Fixture','-addext','subjectAltName=IP:'+address,'-keyout',file('key'),'-out',file('cert')],{stdio:'ignore'});
    const cert=fs.readFileSync(file('cert')),key=fs.readFileSync(file('key'));
    const calls=[];
    let latest;
    function restart(){
      session?.close();session=openPlaytest(file('saves'));
    }
    restart();
    server=serve({dir,cert,key,address,peer:address},{handle(q,graphics,orbit){
      assert.equal(graphics,true);
      assert.equal(orbit,true);
      assert(!Object.hasOwn(q,'orbit'));
      assert(!Object.hasOwn(q,'magic'));
      calls.push(q.op);
      return latest=session.handle(q,graphics,orbit);
    }},()=>true);
    server.listen(0,address);
    await once(server,'listening');
    const wire=(id,request,token=client)=>new Promise((resolve,reject)=>{
      const s=tls.connect({host:address,port:server.address().port,ca:cert},()=>{
        s.write(JSON.stringify({id,token,request})+'\n');
      });
      let buf='';
      s.setEncoding('utf8');
      s.on('data',data=>{buf+=data});
      s.on('error',reject);s.on('end',()=>resolve(buf.trim()));
      s.setTimeout(5000,()=>s.destroy(Error('timeout')));
    });
    fs.writeFileSync(file('client.html'),assemble());
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const p=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,offline:true});
    let bad=false,drop=true;
    p.on('pageerror',()=>bad=true);
    p.setDefaultTimeout(10000);
    await p.exposeFunction('fixture',async(id,json)=>{
      const q=JSON.parse(json);
      const out=await wire(id,q);
      if(drop&&q.op==='choose'){
        drop=false;restart();return '';
      }
      return out;
    });
    await p.addInitScript(()=>{
      window.ZeroLink={ready:()=>true,cancel(){},send(id,q){
        fixture(id,q).then(raw=>window.andndZeroReply(id,raw),()=>window.andndZeroReply(id,''));return true
      }};
    });
    const tap=async id=>{stage=id;await p.locator('#session-'+id).tap()};
    const wait=async screen=>{stage=screen;await p.waitForFunction(s=>CampaignApp.screen===s,screen)};
    const linked=async()=>{stage='link';await p.waitForFunction(()=>DMConnect.linked())};
    await p.goto(pathToFileURL(file('client.html')).href);
    await linked();
    const legacy=JSON.parse(await wire(secret().slice(0,32),{op:'hello',version:44}));
    assert.equal(legacy.status,'ready');assert(!('magic' in legacy));assert(!('orbit' in legacy));
    assert.match(await p.locator('#session-connection').innerText(),/connected.*ZeroTier/);
    stage='deny another installation';
    assert.equal(JSON.parse(await wire(secret().slice(0,32),{op:'hello',version:44},secret())).status,'denied');
    await tap('new');await tap('bard');await tap('preview');await tap('start');await wait('sessionPlay');
    assert.equal(latest.revision,0);
    await tap('action-'+latest.actions.findIndex(a=>a.verb==='switch'));
    stage='interrupted move recovery';
    await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay'&&document.body.innerText.toLowerCase().includes('wizard'));
    assert.equal(latest.actor,'ally');assert.equal(latest.revision,1);
    await tap('home');await tap('link');
    assert.equal(await p.evaluate(()=>DMConnect.linked()),false);
    await p.reload();await linked();await tap('resume-0');await wait('sessionPlay');
    assert.deepEqual(calls,['new','choose','resume','resume']);
    assert.equal(latest.revision,1);
    assert.ok(!bad);
    console.log('PASS 0.44 TLS loopback, 320px auto-connect, second token denied, new party, interrupted choice + cold resume once, disconnect, reload and resume.');
  }finally{
    await browser?.close();server?.close();session?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error('HOLD',stage,error.name,error.stack?.match(/zero44.cjs:\d+/g));process.exitCode=1});
