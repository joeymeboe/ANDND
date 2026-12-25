// N5. Ordinary House decisions, desktop reader and assembled client.
// Substitute the public square and a deterministic entrance for private scenes.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {assemble}=require('../game/build.cjs');
const {Characters:C,Tactics}=require('../campaign/game-runtime.cjs');
const E=require('../campaign/dm-house-events43.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const doc=require('../campaign/square.json'),K=C.house43.creator;
const play='d'.repeat(32);
const draft=K.party({...K.defaults('cleric'),name:'Robin'},{...K.defaults('cleric'),name:'Aster'});
function load(name,mocks){
  const file=require.resolve('../campaign/'+name+'.cjs'),real=createRequire(file),mod={exports:{}};
  compileFunction(fs.readFileSync(file,'utf8'),['require','module'],{filename:file})(
    id=>Object.hasOwn(mocks,id)?mocks[id]:real(id),mod);
  return mod.exports;
}
function yard(){
  const board=load('dm-house-board43',{
    './house-board-data.cjs':{map:()=>doc}
  }).bind();
  return load('dm-house43',{
    './dm-house-sources43.cjs':{pins:{test:'yard'},sources:()=>({inventory:{entry:'yard',edition:'test'}})},
    './room-geometry43.cjs':{full:'yard',load:()=>({})},
    './dm-house-crossings43.cjs':{...require('../campaign/dm-house-crossings43.cjs'),bind:()=>({notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none'})},
    './dm-house-rooms43.cjs':{...require('../campaign/dm-house-rooms43.cjs'),
      brief:()=>({place:'Yard',people:[],items:[],bag:[],facts:[],journal:[]})},
    './dm-house-subjects43.cjs':{bind:()=>({targets:()=>[]})},
    './dm-house-events43.cjs':{...E,start(x,input){
      const s=E.start(x,{...input,seed:11});
      s.fight={party:['hero','ally'],hp:[37]};
      board.create(s,s.fight);board.advance(s,null,[]);
      return s;
    }},
    './dm-house-incidents43.cjs':{bind:()=>({...board,back:{turn:()=>null},status:()=>'Practice round',
      perform(s,c,rows){
        E.effect(rows,'turn',s.actor,s.fight.party,c.label+'.');
        board.advance(s,c.key,rows);
      }})}
  }).open();
}

async function run(browser,url,dir,width){
  const height=width===320?568:844;
  const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4500);
  let session,state,original,view;
  function reopen(){
    session?.close();
    const dm=yard();
    session=desktop.open(dir,{...dm,view(snapshot){
      state=snapshot.play;
      return original=dm.view(snapshot);
    }});
  }
  function send(q){
    view=session.handle(q);
    const ids=v=>v.actions.map(({id,verb})=>[id,verb]);
    assert.deepEqual(ids(view),ids(original));
    if(state.pending)assert.equal(original.actions[0].label,'Confirm · '+state.pending.label);
    return view;
  }
  function cold(){
    const before=view;
    reopen();
    assert.deepEqual(send({op:'resume',play,width}),before);
  }
  const board=()=>state.fight.board;
  const snapshot=()=>structuredClone([board(),state.sheets,state.dice,state.clock]);
  const button=name=>page.getByRole('button',{name,exact:true});
  async function ready(){
    await page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
    assert.deepEqual(errors,[]);
    assert(await page.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));
  }
  async function tap(name){await button(name).tap();await ready()}
  async function ordinary(name){
    await tap(name);
    assert.deepEqual(view.actions.map(a=>a.label),['Confirm · '+name,'Cancel']);
    await tap('Confirm · '+name);
  }
  const bless='Bless · Both adventurers · Action · Slot 1';
  const shield='Shield of Faith · Aster · Bonus action · Slot 1';
  async function replace(actor,old,name,id){
    const other=actor==='hero'?'ally':'hero',before=snapshot(),unit=()=>board().units[actor];
    assert.equal(view.actor,actor);
    assert.equal(unit().slots[0],1);
    assert.equal(Tactics.replacedFocus(unit(),'end-focus'),null);
    assert.equal(Tactics.replacedFocus(unit(),'healing-word'),null);
    const confirm='Replace '+old+' · Cast '+name,keep='Keep '+old;
    let stale;
    for(const how of ['keep','back','confirm']){
      await tap(name);
      assert.deepEqual(snapshot(),before);
      assert.deepEqual(view.actions.map(a=>a.label),[confirm,keep]);
      await button(confirm).waitFor();
      if(stale)assert.throws(()=>session.handle(stale));
      stale={op:'choose',play,width,choice:view.actions[0].id,stamp:view.stamp,operation:'f'.repeat(32)};
      if(how==='confirm')break;
      if(how==='keep')await tap(keep);
      else{assert(await page.evaluate(()=>window.briarBack()));await ready()}
      assert.equal(view.actor,actor);
      assert.equal(view.pending,false);
      assert.deepEqual(snapshot(),before);
      assert(await button(name).evaluate(el=>el===document.activeElement));
    }
    cold();
    await tap(confirm);
    assert.throws(()=>session.handle(stale));
    cold();
    assert.equal(unit().focus,id);
    assert.equal(unit().slots[0],0);
    assert.equal(state.sheets[actor].slots[0],0);
    assert.equal(board().units[other].focus,before[0].units[other].focus);
    assert.deepEqual(board().units[other].slots,before[0].units[other].slots);
    assert.equal(board().sequence,before[0].sequence+1);
    assert.equal(view.pending,false);
  }
  try{
    reopen();
    send({op:'new',play,width,draft});
    await page.exposeFunction('relay',q=>q.op==='hello'?{status:'ready'}:{status:'ok',view:send(q)});
    await page.addInitScript(({play,large})=>{
      localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
      localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
      window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
        window.relay(JSON.parse(json)).then(r=>window.andndZeroReply(id,JSON.stringify({...r,id})));
        return true;
      }};
    },{play,large:width===320});
    await page.goto(url);
    await page.waitForFunction(()=>DMConnect.linked());
    await page.locator('#session-resume-0').tap();await ready();
    await ordinary(bless);await ordinary('End Turn');
    await ordinary(shield);await ordinary('End Turn');
    await replace('hero','Bless',shield,'shield-of-faith');
    await ordinary('End Turn');
    await replace('ally','Shield of Faith',bless,'bless');
    console.log('PASS',width,height,'both casters, Keep, Back, opener, stale refusal, cold pending and paid replay');
    return original.head;
  }finally{session?.close();await page.close()}
}
(async()=>{
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-focus-')),file=path.join(dir,'client.html');
  let browser;
  try{
    fs.writeFileSync(file,assemble());
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-gpu']});
    const playAt=width=>run(browser,pathToFileURL(file).href,path.join(dir,String(width)),width);
    assert.equal(await playAt(320),await playAt(390));
    console.log('PASS matching replay heads at both widths');
  }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
