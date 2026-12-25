// One disposable encrypted visit through the release page and real launcher
// registry. No remote service, player save, real pairing code or delivery.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{isDeepStrictEqual:same}=require('node:util');
const {chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {DMLink,Characters:C}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const {mailbox}=require('../campaign/dm-desktop.cjs');
const H=C.house43,K=H.creator;
const check=value=>{if(!value)throw Error('Held')};
const refused=fn=>{try{fn()}catch{return true}return false};
let stage='menus';
function choices(){
  for(const cls of Object.keys(K.classes)){
    const d=K.defaults(cls);let a=K.actor(d);
    for(const level of [1,2,3]){
      const plan=level===1?{...K.options(d),picks:d.picks}:H.level(a,level);
      for(const f of plan.fields)check(plan.picks[f.id].every(id=>!f.disabled?.[id]));
      if(level>1){
        const step={level,picks:plan.picks};
        H.checkAdvance(a,step);
        a=C.growth.apply(a,step);
      }
    }
  }
  const w=K.actor(K.defaults('wizard'));
  const bad={level:2,picks:C.growth.options(w,2,{'growth-subclass':['school-of-illusion']}).picks};
  check(refused(()=>H.checkAdvance(w,bad)));
}
async function main(){
  choices();
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-client43-'));
  const mail=path.join(root,'mail'),journal=path.join(root,'save'),html=path.join(root,'client.html');
  let browser,server,host,latest,bad=false;
  const code='21'.repeat(16),key=await DMLink.pairing(code);
  const file=part=>path.join(mail,'ANDND-'+part+'.txt');
  function launch(){
    server?.close();host=desktop.openPlaytest(journal);
    server=desktop.serve({key,box:mailbox(mail),session:{...host,handle:q=>latest=host.handle(q)}});
  }
  try{
    stage='new party restriction';
    fs.mkdirSync(mail,{mode:0o700});launch();
    const draft=C.creator2.party(C.creator2.defaults('bard'),K.defaults('fighter'));
    check(refused(()=>host.handle({op:'new',width:320,play:'1'.repeat(32),draft})));
    fs.writeFileSync(html,assemble());
    stage='open release';
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:320,height:640},isMobile:true,hasTouch:true,offline:true});
    page.setDefaultTimeout(8000);
    page.on('pageerror',()=>bad=true);
    page.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))bad=true});
    await page.exposeFunction('put',async body=>{
      check(body.length<=8192);fs.writeFileSync(file('ask'),body,{mode:0o600});await server.poll();
    });
    await page.exposeFunction('getReply',()=>fs.readFileSync(file('reply'),'utf8'));
    await page.addInitScript(()=>{
      let selected=false;
      window.DMFolder={
        choose(){selected=true;setTimeout(()=>dmFolderPicked('ok'),1);return true},
        ready:()=>selected,forget:()=>{selected=false},
        write(id,body){put(body).then(()=>dmFolderDone(id,'ok',''));return true},
        read(id){getReply().then(body=>dmFolderDone(id,'ok',body));return true}
      };
    });
    const tap=async id=>{stage=id;await page.locator('#session-'+id).tap()};
    const ready=async screen=>{stage=screen;await page.waitForFunction(s=>CampaignApp.screen===s,screen)};
    const link=async()=>{
      await page.locator('.dm-connect input').fill(code);
      await page.locator('.dm-connect .link-gold').tap();
    };
    await page.goto(pathToFileURL(html).href);
    await tap('new');await tap('bard');await tap('tab-spells');
    const sleep=page.locator('#session-pick-class-known-0 option[value="sleep"]');
    check(await sleep.evaluate(o=>o.disabled&&!o.selected&&o.matches(':disabled')));
    check(!await page.locator('select option:checked:disabled').count());
    await tap('preview');await tap('pair');await link();await tap('start');
    await ready('sessionPlay');
    check(latest.sheet.creator===2&&latest.role==='bard'&&latest.revision===0);
    const switchTo=latest.actions.findIndex(a=>a.verb==='switch');check(switchTo>=0);
    await tap('action-'+switchTo);
    await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay'&&document.getElementById('session-journal'));
    check(latest.actor==='ally'&&latest.role==='wizard'&&latest.revision===1);
    const snapshot=latest;
    await tap('home');await ready('sessionHome');launch();
    await page.reload();await tap('resume-0');await link();await ready('sessionPlay');
    check(!bad&&same(snapshot,latest));
    console.log('PASS release · 12 class defaults through 3, disabled options, invalid start and advance refused, encrypted party start, switch and cold resume.');
  }finally{
    await browser?.close();server?.close();fs.rmSync(root,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error('HOLD',stage,e.name,e.stack.match(/phone-release43.cjs:\d+/g)?.slice(0,3));process.exitCode=1});
