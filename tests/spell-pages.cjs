'use strict';
// One disposable room. Four rays distributed over two targets in every order.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const {assemble}=require('../game/build.cjs'),{chromium}=require('playwright');
const {connect}=require('../campaign/spell-reader.cjs');
const {open}=require('../campaign/session-journal40.cjs');
const {build}=require('./spell-world/encounter.cjs');
const play='e'.repeat(32),rules='4'.repeat(64);
async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-pages-'));
  let store,reader,browser;
  try{
    const {initial,options,frame}=build('room','ally',3);
    const {encounter,...state}=initial;
    const base=options.candidates()[1].choice;
    const choices=Array.from({length:16},(_,mask)=>{
      const targets=Array.from({length:4},(_,i)=>mask&(1<<i)?'shade':'guardian');
      return {choice:{...base,targets},target:targets.join(', ')};
    });
    function reopen(){
      store?.close();store=open(dir);
      reader=connect({play,rules,state,frame,store,draw:()=>assert.fail('unexpected roll'),
        options:{...options,spellPages:true,candidates:()=>choices}});
    }
    reopen();
    let current=reader.start(),bytes=0;
    const labels=()=>current.actions.filter(a=>a.verb==='ability').map(a=>a.label);
    const first=labels(),errors=[];
    assert.equal(first.length,12);
    const file=path.join(dir,'campaign.html');fs.writeFileSync(file,assemble());
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:320,height:568}});
    p.setDefaultTimeout(5500);
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    await p.exposeFunction('relay',q=>{
      if(q.op==='hello')return {status:'ready'};
      try{
        if(q.op==='resume')current=reader.view();
        else{
          assert.equal(q.op,'choose');
          const {revision,actor}=current;
          const cmd={revision,actor,stamp:q.stamp,id:q.choice,operation:q.operation};
          current=reader.choose(cmd);
          if(revision===0){
            reopen();assert.deepEqual(reader.choose(cmd),current);
            assert.throws(()=>reader.choose({...cmd,operation:'f'.repeat(32)}));
          }
        }
        const view={...current,place:'Test room',name:'Echo',role:'Wizard',encounter:true,
          text:'Choose targets.',journal:[],sheet:{creator:2,level:13,effects:[]}};
        bytes=Math.max(bytes,Buffer.byteLength(JSON.stringify(view)));
        return {status:'ok',view};
      }catch(e){errors.push(e.message);console.error(e);return {status:'denied'}}
    });
    await p.addInitScript(play=>{
      localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
      localStorage.setItem('andnd.display.1',JSON.stringify({large:true,still:true}));
      window.ZeroLink={ready:()=>true,cancel(){},send(id,body){
        window.relay(JSON.parse(body)).then(r=>window.andndZeroReply(id,JSON.stringify({...r,id})));
        return true;
      }};
    },play);
    async function tap(selector){
      await p.locator(selector).tap();
      await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
      assert.deepEqual(errors,[]);
      assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
    }
    await p.goto(pathToFileURL(file).href);
    await p.waitForFunction(()=>DMConnect.linked()).catch(async error=>{
      console.error(await p.evaluate(()=>[document.hidden,typeof ZeroLink,typeof DMConnect,
        typeof DMConnect==='object'&&DMConnect.status?.()]));
      throw error;
    });
    await tap('#session-resume-0');
    await tap('#session-action-12');
    const last=labels();
    assert.equal(new Set([...first,...last]).size,16);
    assert(await p.locator('details.cp-powers').evaluate(d=>d.open));
    await tap('#session-action-3');
    assert.deepEqual(reader.snapshot().state.review.choice.targets,choices.at(-1).choice.targets);
    await tap('#areaBack');
    assert.deepEqual(labels(),last);
    await tap('#session-action-4');
    assert.deepEqual(labels(),first);
    assert.deepEqual(reader.snapshot().state,initial);
    assert(bytes<=192000);
    console.log('PASS 16 ray choices · 12 + 4 · reopen, retry, stale request, last target, Back and Previous · max bytes',bytes);
  }finally{await browser?.close();store?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e);process.exitCode=1});
