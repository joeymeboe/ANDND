'use strict';
// Use the released client and an isolated registered desktop session. Only
// the transport is supplied by the test. Chromium has no network access.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {journey,register}=require('./map63-interiors-play.cjs');
const {install}=require('./room-journey.cjs');
const {chromium}=require('playwright');
const {generation}=require('../campaign/offline/pack/read.cjs');
const {zeroTier}=require('../campaign/reply-limits.cjs');
const sha=value=>createHash('sha256').update(value).digest('hex');
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const dir=path.join(__dirname,'../private/windfall/map63');
const released=execFileSync('unzip',['-p',path.join(__dirname,'../ANDND-0.170.apk'),'assets/ANDND-Play.html'],{maxBuffer:8*1024*1024});
A.equal(sha(released),'0d2285ff739047d5ae8890f464be04b2d9ae2435dcfb8b2501355eeb79ce7990');

async function sync(directory,raw,dm){
  const {play}=JSON.parse(raw).data;
  const phone=require('../campaign/offline/sync/phone.cjs').open({dm,generation,
    store:{read:()=>raw,write:(id,expected,next)=>{A.equal(id,play);A.equal(expected,raw);raw=next}}});
  const desktop=require('../campaign/offline/sync/desktop.cjs').open({dm,directory,generation});
  try{
    await phone.sync(play,async q=>desktop.handle(q),true);
    A.equal(phone.status(play).state,'synced');
  }finally{desktop.close()}
  return play;
}

async function visit(browser,run,phase,width,session,play,out,exercise,client){
  const page=await browser.newPage({offline:true,serviceWorkers:'block',hasTouch:true,isMobile:true,
    viewport:{width,height:width===320?700:844},deviceScaleFactor:1});
  const errors=[],calls=[];
  try{
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.name));
    await page.route('**/*',r=>r.request().url()===url?
      r.fulfill({contentType:'text/html',body:client}):r.abort());
    await page.addInitScript(install);
    await page.addInitScript(id=>{
      localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([id]));
      window.DMFolder={ready:()=>false};
    },play);
    await page.exposeFunction('localSession',q=>{
      A.equal(q.play,play);A.equal(q.width,width);
      A(['resume','choose'].includes(q.op));
      const view=session.handle(q,true,2,zeroTier);
      calls.push({op:q.op,revision:view.revision});
      return view;
    });
    await page.goto(url);
    await page.evaluate(()=>{
      Object.assign(DMConnect,{playable:()=>true,linked:()=>true,status:()=>'Offline',
        async play(q){
          window.last=await localSession(q);
          roomJourney.received({proof:true,value:last});
          return last;
        }});
    });
    await page.locator('#session-resume-0').tap();
    await page.waitForSelector('#session-room .rv-board:visible');
    await page.waitForFunction(()=>window.last?.frame?.orbit&&roomJourney.lens());
    const photo=async name=>{
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      A.equal(await page.locator('.oh-portrait').count(),2);
      A.deepEqual(errors,[]);
      const key=name+'-'+width;
      const body=await page.screenshot({path:path.join(out,key+'.png')});
      return {name:key,sha256:sha(body)};
    };
    const shots=[await photo(phase)];
    if(exercise){
      await exercise({page,run,phase,width,calls,capture:async name=>shots.push(await photo(name))});
    }else if(phase==='arrival'){
      await page.locator('[data-oh=menu]:visible').tap();
      await page.locator('.oh-panel .rv-overview:visible').tap();
      shots.push(await photo('overview'));
      const x=width*.67,y=page.viewportSize().height*.53;
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x-width*.47,y-76,{steps:8});await page.mouse.up();
      shots.push(await photo('reverse'));
    }else{
      const o=run.env.objects.find(o=>o.action===run.key);
      const xyz=[o.x+o.w/2,o.y+o.h/2,.4];
      const point=await page.evaluate(p=>roomJourney.project(p),xyz);
      A(await page.evaluate(p=>document.elementFromPoint(...p)?.matches('.rv-board'),point));
      await page.touchscreen.tap(...point);
      const choice=page.locator('[data-offer]:visible').filter({hasText:'Inspect the chest'});
      await choice.first().waitFor({state:'visible',timeout:2400});
      shots.push(await photo('target'));
      // The narrow run leaves the stamped offer untouched for the wide tap.
      if(width===390){
        const rev=calls.at(-1).revision;
        await choice.first().tap();
        await page.waitForFunction(r=>last.revision>r,rev);
        A.equal(calls.at(-1).revision,rev+1);
        const confirm=page.getByRole('button',{name:'Confirm · Inspect the chest',exact:true}).filter({visible:true}).first();
        await confirm.waitFor();
        A(await page.evaluate(()=>last.pending&&!last.journal.some(s=>s.includes('blue seal'))));
        shots.push(await photo('confirmation'));
        await confirm.tap();
        await page.waitForFunction(r=>last.revision===r+2&&!last.pending,rev);
        A.deepEqual(calls.map(c=>c.op),['resume','choose','choose']);
        A(await page.evaluate(()=>last.journal.some(s=>s.includes('blue seal'))));
        A(!await page.evaluate(()=>last.actions.some(a=>a.label==='Inspect the chest')));
        shots.push(await photo('inspection'));
      }
    }
    return {width,phase,shots,calls};
  }catch(e){
    await page.screenshot({path:path.join(out,'failure-'+width+'.png')}).catch(()=>{});
    console.error({phase,width,calls,errors});
    throw e;
  }finally{await page.context().close()}
}

async function rehearse(run,phases=['arrival','atTarget'],exercise,prepare){
  const client=prepare?prepare(Buffer.from(released)):released;
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const out=fs.mkdtempSync(path.join(dir,'frames-'));
  const report={...run.result,client:sha(client),observations:[]};
  console.log('Private capture set',path.basename(out));
  const browser=await chromium.launch({executablePath:process.env.CHROME,
    args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    // Interactive cases issue choices at both widths. Start each from
    // its own copy of the earned journal, never the previous run's writes.
    for(const phase of phases)for(const widths of exercise?[[320],[390]]:[[320,390]]){
      const directory=fs.mkdtempSync(path.join(os.tmpdir(),'map63-interiors-'));
      let session;
      try{
        const play=await sync(directory,run[phase],run.dm);
        session=require('../campaign/session-desktop40.cjs').openPlaytest(directory);
        for(const width of widths){
          const result=await visit(browser,run,phase,width,session,play,out,exercise,client);
          report.observations.push(result);console.log(width,phase,'ok');
        }
      }finally{session?.close();fs.rmSync(directory,{recursive:true,force:true})}
    }
    fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  }finally{await browser.close()}
}
module.exports={rehearse};
if(require.main===module)rehearse(journey(register())).catch(e=>{console.error(e.stack?.slice(0,800));process.exitCode=1});
