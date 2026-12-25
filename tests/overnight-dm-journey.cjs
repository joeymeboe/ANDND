'use strict';
// One synthetic pier and a real disposable House reader. Only the scenario
// and answer selection are fixtures. Neither may touch an external service.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {yard}=require('./spell-house-return.cjs'),F=require('./overnight-dm-evidence-pier.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs'),E=require('../campaign/dm-house-events43.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),ask=require('../campaign/ask-dm47.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-pier-')),file=path.join(dir,'phone.html');
const K=C.house43.creator,play='a'.repeat(32),width=320;
const draft=K.party(K.defaults('wizard'),{...K.defaults('fighter'),name:'Gale'});
const receipts=['token','report','depart','return'];
function start(folder){
  let state,v,op=0;
  const base=yard(s=>{
    for(const k of ['hero','ally'])s.members[k].light={kind:'torch',until:600};
    s.observed=0;
  },{
    explore(s,push){
      if(s.observed<4)push('sample',s.observed,'Observe the pier','inspect');
      else push('speak',null,F.talk,'talk');
    },
    perform(s,c,rows){
      if(c.op==='sample'){
        const cause=receipts[s.observed++];
        E.effect(rows,'pier.'+cause,s.actor,[s.actor],'Your observation.',cause==='report'?{material:'brass'}:undefined);
      }else{
        assert.equal(c.op,'speak');
        s.clock+=6;
        E.effect(rows,'pier.talk',s.actor,[s.actor],'You spoke to the ferryman.');
      }
    }
  });
  const reader={...base,view(s){
    state=s;
    return {...base.view(s),place:'Practice pier',people:['Ferryman'],items:['Brass token']};
  }};
  const db=desktop.open(path.join(dir,folder),reader);
  function send(q){
    v=db.handle({play,width,...q});return v;
  }
  const tap=a=>send({op:'choose',stamp:v.stamp,choice:a.id,operation:(++op).toString(16).padStart(32,'0')});
  send({op:'new',draft});
  for(let i=0;i<4;i++){
    tap(v.actions.find(a=>a.label==='Observe the pier'));
    tap(v.actions.find(a=>a.verb==='confirm'));
  }
  return {send,tap,get view(){return v},get state(){return state},close:db.close,
    dmSnapshot(id){assert.equal(id,play);send({op:'resume'});return F.api.snapshot(reader,state)}};
}
function propose(p){
  const at=word=>p.facts.findIndex(x=>x.includes(word));
  if(p.question==='What can I see?')return {kind:'facts',indices:[at('on the pier')]};
  if(p.question==='Why keep it?'){
    const indices=['on the pier','return','accepts'].map(at);
    return {kind:'explain',relation:'reported',indices,text:indices.map(i=>p.facts[i]).join(' ')};
  }
  return {kind:'action',index:0};
}
(async()=>{
 let game,control,chat,browser;
 try{
   game=start('journey');control=start('ordinary');
   const initial=structuredClone(game.view);
   assert.equal(initial.stamp,control.view.stamp);
   control.tap(control.view.actions.find(a=>a.verb==='switch'));
   assert(!F.api.select(control.dmSnapshot(play),'What did the ferryman say?'));
   control.tap(control.view.actions.find(a=>a.verb==='switch'));
   control.close();control=start('comparison');
   control.tap(control.view.actions.find(a=>a.verb==='talk'));
   control.tap(control.view.actions.find(a=>a.verb==='confirm'));
   const packets=[];
   chat=ask.create(game,{status:()=>({state:'ready',binding:'local'}),send({packet,current}){
     assert(current());packets.push(packet);
     return {state:'complete',result:propose(packet),used:true};
   }},{evidence:F.api});
   fs.writeFileSync(file,require('../game/build.cjs').assemble());
   browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking']});
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:640}});
   const errors=[],steps=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(4400);
   await p.exposeFunction('sendFixture',q=>{
     if(q.op==='hello')return {status:'ready',dm:48,reasoning:1,plan:'ready'};
     if(q.op.startsWith('dm-'))return {status:'dm',dm:chat.handle('local',q)};
     if(q.op==='choose')steps.push(q.choice);
     return {status:'ok',view:game.send(q)};
   });
   await p.addInitScript(play=>{
     localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
     window.localAndroid=true;
     window.ZeroLink={ready:()=>true,cancel(){},send(id,raw){
       sendFixture(JSON.parse(raw)).then(out=>window.andndZeroReply(id,JSON.stringify({id,...out})));
       return true;
     }};
   },play);
   const tap=id=>p.locator('#session-'+id).tap();
   const dm=id=>tap('dm-'+id);
   const askFor=async question=>{
     await p.locator('#session-dm-text').fill(question);
     await dm('send');await p.waitForFunction(()=>CampaignApp.screen==='sessionDMReply');
   };
   const enter=async()=>{
     await p.goto(pathToFileURL(file).href);await p.waitForFunction(()=>DMConnect.linked());
     await tap('resume-0');await dm('open');
   };
   await enter();await askFor('What can I see?');
   await dm('follow');await askFor('Why keep it?');
   assert.match(await p.locator('main').innerText(),/return\..*said.*might/);
   await dm('follow');await askFor('Can I ask him?');
   await dm('action');await dm('decline');
   assert.deepEqual(game.view,initial);
   assert.equal(steps.length,0);
   await enter();await askFor('Can I ask the ferryman?');
   await dm('action');await dm('choose');
   await p.getByRole('button',{name:'Confirm · '+F.talk,exact:true}).tap();
   await p.waitForFunction(()=>CampaignApp.screen==='sessionPlay'&&!document.body.innerText.includes('Confirm · Talk'));
   assert.equal(steps.length,2);
   assert.deepEqual(game.view,control.view);
   assert.equal(packets.length,4);assert(!errors.length);
   assert(!JSON.stringify(packets.at(-1)).includes('Why keep it'));
   assert.equal(game.state.play.clock,control.state.play.clock);
   console.log('PASS joined Ask, observation + report + change, second actor withheld, decline, reopen, deliberate confirmation and identical state. Four fake submissions.');
 }finally{await browser?.close();chat?.close();game?.close();control?.close();fs.rmSync(dir,{force:true,recursive:true})}
})().catch(e=>{console.error(String(e.message).slice(0,160),e.stack.split('\n').find(x=>x.includes('overnight-dm-journey.cjs:')));process.exitCode=1});
