'use strict';
const A=require('node:assert/strict');
const {create}=require('../house41-create.cjs');
// Consume only the current public view and the visible creator/actions.
// A candidate is always selected via its rendered control, never by dispatch.
function inspect(){
 const v=fixture.view;
 if(!v)return null;
 return {actor:v.actor,place:v.place,level:v.sheet.level,ally:v.companion?.sheet?.level,
   revision:v.revision,stamp:v.stamp,pending:!!v.pending,combat:!!v.encounter,outcome:v.outcome,
   floor:v.frame?.floorId,dark:!!v.dark,grouped:v.grouped,verb:v.actions.map(a=>a.verb),
   actions:v.actions.map((a,i)=>({i,id:a.id,verb:a.verb,label:a.label,roller:!!a.rollers,site:a.atSite,
    passage:!!a.passageKey,exterior:!!a.exterior,inventory:v.inventoryActions?.includes(a.id)})),
   moves:v.combat?.targets,stats:[v.sheet,v.companion?.sheet],roll:v.rollPrompt?.choice,
   seen:fixture.seen,saves:fixture.saves?.length,ops:fixture.ops.length,
   time:performance.now(),taps:fixture.inputs.length,at:fixture.inputs.at(-1)?.at,response:fixture.replies.at(-1).t};
}
function approachStep(s,v,next){
 return /^B(?:19[13579]|20[13])$/.test(s.checkpoint)&&s.verb==='confirm'&&
     v.actions.some(a=>a.verb==='confirm'&&a.label.startsWith('Confirm · Step '))&&
     !next.pending&&!next.combat&&next.actor===v.actor&&next.place===v.place;
}
function recordStep(r,e){
 const n=(r.steps??0)+1;A(n<100,'unexpected movement loop');r.steps=n;
 const before=r.events.at(-1);A(before.pending&&before.verb==='go');
 before.checkpoint+='-approach-'+n;
 r.events.push({...e,checkpoint:e.checkpoint+'-approach-'+n});
}
function returnTurn(step,last,v){
 return step.checkpoint==='B186'&&last.checkpoint==='B187'&&v.actor==='ally'&&
  !v.combat&&!v.pending&&v.actions.some(a=>a.verb==='go'&&a.exterior&&a.site);
}
function match(c,v){
 let list=v.actions.filter(a=>a.verb===c.verb&&a.label===c.label);
 if((c.verb==='group'&&v.actions.some(a=>['follow','stay'].includes(a.verb)))||!list.length&&['follow','stay'].includes(c.verb)){
   const split=c.label.endsWith('separately');
   list=v.actions.filter(a=>a.verb===(split?'stay':'follow'));
 }
 if(!list.length&&['confirm','switch','cancel','advance'].includes(c.verb))list=v.actions.filter(a=>a.verb===c.verb);
 if(!list.length&&c.verb==='go')list=v.actions.filter(a=>a.verb===c.verb&&a.label.split(' · ').at(-1)===c.label.split(' · ').at(-1));
 if(!list.length&&c.verb==='tactic'){
   const key=c.label.split(' · ')[0].toLowerCase();
   list=v.actions.filter(a=>a.verb===c.verb&&a.label.split(' · ')[0].toLowerCase()===key);
 }
 A(list.length===c.count&&list[c.index]&&v.actor===c.actor,'offer '+c.checkpoint);
 return list[c.index];
}
function reduced(c,v){
 const {actor,level,ally,revision,stamp,pending,combat,dark,grouped}=v;
 return {actor,level,ally,revision,stamp,pending,combat,dark,grouped,done:!!v.outcome,
   health:v.stats.map(s=>s?.hp??null),slots:v.stats[0].slots?.[0]??null,
   wind:v.stats[0].counters?.find(k=>k.id==='second-wind')?.left??null,
   sheet:c.digest(v.stats),room:c.digest(v.place),floor:c.digest(v.floor??null),offers:c.digest(v.actions)};
}
function mapPoint(id){
 const f=fixture.view?.frame,b=document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
 const pins=f?.portals?.filter(p=>p.choice===id)??[],pin=pins[0];
 const point=f?.orbit?.points[pin?.point],offset=f?.floor?.offset??[];
 if(!b||!roomJourney.lens()||!point||pins.length!==1)return {pins,board:!!b,orbit:!!f?.orbit,
   action:fixture.view.actions.find(a=>a.id===id),portals:f?.portals?.map(p=>[p.label,p.choice.slice(-4)]),
   path:f?.floor?.passages?.find(p=>p.id===id),cross:f?.floor?.crossings?.find(p=>p.id===id),
   effects:f?.floor?.effects?.includes(id),offset,fields:Object.keys(f??{})};
 const [x,y]=roomJourney.project(point.map((v,i)=>v+(offset[i]||0)));
 const hit=document.elementFromPoint(x,y),r=b.getBoundingClientRect();
 return {x,y,clear:hit===b,cover:hit?.className,rect:[r.x,r.y,r.width,r.height],pin};
}
async function drag(c,dx,dy,ratio=1,single=false){
 const {cdp}=c.device,w=c.width;
 const span=single?[0]:[-1,1];
 const points=t=>span.map((sg,i)=>({x:Math.round(.41*w+dx*t+sg*(1+(ratio-1)*t)*42),y:Math.round(185+dy*t),id:i+1}));
 const send=(type,t)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:t===null?[]:points(t)});
 await send('touchStart',0);
 for(let j=1;j<=4;j++)await send('touchMove',j/4);
 await send('touchEnd',null);
 await c.page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function touchMap(c,a){
 let dot=await c.page.evaluate(mapPoint,a.id);
 for(let j=0;!dot.clear&&dot.rect&&j<6;j++){
  const clip=(n,v)=>Math.max(-v,Math.min(v,n)),before=await c.page.evaluate(()=>fixture.view.stamp);
  await drag(c,clip(.42*c.width-dot.x,78),clip(180-dot.y,122));
  A.equal(await c.page.evaluate(()=>fixture.view.stamp),before);
  dot=await c.page.evaluate(mapPoint,a.id);
  c.report.pans=(c.report.pans||0)+1;
 }
 c.save(c.file('point.json'),dot);
 if(dot.clear&&!await c.page.evaluate(()=>fixture.view.dark))return c.device.touch(dot.x,dot.y);
 // Unpinned exits are live controls on the active floor's expanded map.
 await c.tap('.cm-trigger:visible');
 const list=c.page.locator('button.cm-route:visible');
 await list.first().waitFor();
 const names=await list.evaluateAll(btns=>btns.map(b=>b.title)),i=names.indexOf(a.label);
 c.save(c.file('routes.json'),{names,a,chart:await c.page.evaluate(()=>fixture.view.chart)});
 A(i>=0&&names.lastIndexOf(a.label)===i,'ambiguous map exit');
 if(!c.report.mapRoutes)await c.shot('floor-map');
 c.report.mapRoutes=(c.report.mapRoutes||0)+1;
 await c.tap(list.nth(i));
}
async function select(c,v,a){
 const {page:p,tap}=c;
 const visible=sel=>p.locator(sel).first().isVisible();
 const press=async sel=>{const node=p.locator(sel).first();await node.waitFor();await tap(node)};
 const id='#session-action-'+a.i,row='.oh-panel [data-offer="'+a.i+'"]';
 if(await visible('.roll-prompt .ar-main')&&a.verb==='confirm')await press('.roll-prompt .ar-main');
 else if(a.verb==='cancel'&&await visible('.roll-prompt'))await tap(p.getByRole('button',{name:'Cancel',exact:true}).and(p.locator('.roll-prompt button')));
 else if(v.combat){
   if(await visible('.ch-close')&&!await visible(id))await press('.ch-close');
   if(/^end turn$/i.test(a.label)&&await visible('.ch-end'))await press('.ch-end');
   else{
    if(!await visible(id))await press('.ch-main');
    if(await visible(id))await press(id);
    else {
     const group=p.locator('.ch-pick:visible').filter({hasText:new RegExp('^'+a.label.split(' · ').slice(0,a.label.startsWith('Attack · ')?2:1).join(' · ').replace(/[^a-z0-9 ]/gi,'.'),'i')});
     A.equal(await group.count(),1,'combat group');await tap(group);
     if(await visible('.ch-specific')){
      const labels=await p.locator('.ch-specific button').allTextContents();
      const indexes=labels.flatMap((s,i)=>a.label.includes(s)?[i]:[]);
      A.equal(indexes.length,1,'combat variant');await tap(p.locator('.ch-specific button').nth(indexes[0]));
     }
     if(await visible('.ch-recipient')){
      if(a.label.startsWith('Magic Missile')&&!c.report.aimCheck){
       const bad=p.locator('.ct-card[data-unit="'+v.actor+'"]:not(.ch-legal):visible');
       A.equal(await bad.count(),1,'need a visibly invalid recipient');
       await require('./house-ui.cjs').hud(c,'aim');await c.shot('spell-aim');await tap(bad);await p.waitForTimeout(150);
       const same=await p.evaluate(()=>[fixture.ops.length,fixture.view.stamp]);
       A.deepEqual(same,[v.ops,v.stamp]);A(await visible('.ch-recipient'));
       await press('.ch-cancel');await p.locator('.ch-recipient').waitFor({state:'hidden'});
       A.deepEqual(await p.evaluate(()=>[fixture.ops.length,fixture.view.stamp]),same);
       c.report.aimCheck={stamp:v.stamp,selfRefused:true,back:true};
       return select(c,v,a);
      }
      const hit=p.locator('.ch-recipient:visible'),names=await hit.evaluateAll(bs=>bs.map(b=>b.title));
      const i=names.indexOf(a.label);
      A(i>=0&&names.lastIndexOf(a.label)===i,'ambiguous target');await tap(hit.nth(i));
     }
    }
   }
 }else if(await visible(id))await press(id);
 else if(await visible(row))await press(row);
 else if(a.verb==='go'&&!v.dark&&!a.passage&&!a.exterior)await touchMap(c,a);
 else{
   if(await visible('.oh-panel [data-oh=close]'))await press('.oh-panel [data-oh=close]');
   const order=['switch','group','follow','stay'].includes(a.verb);
   const key=order?'party':a.verb==='ability'?(/^Rest/.test(a.label)?'rest':'powers'):a.inventory&&!v.dark?'bag':'all';
   await press('[data-oh='+key+']:visible');
   if(await visible(row))await press(row);
   else if(await visible(id))await press(id);
   else if(await visible('.oh-panel'))throw Error('missing '+key+' row '+a.i);
 }
 if(a.roller)await press('#session-roller-current');
 if(a.verb==='advance'){
  await press('#session-growth-review');await p.locator('#session-growth-confirm').waitFor();
  await c.shot('level-review');await press('#session-growth-confirm');
 }
}
async function settled(c,start){
 const p=c.page;
 await p.waitForFunction(n=>fixture.errors.length||CampaignApp.screen==='sessionRetry'||fixture.view?.revision>n||
   document.querySelector('#session-roller-current')||document.querySelector('.oh-panel'),start.revision,{timeout:6500});
 if(await p.isVisible('#session-roller-current'))await c.tap('#session-roller-current');
 await c.ready(start.revision);
 await p.waitForFunction(()=>!document.querySelector('.oh-walking,.rv-stop:not([hidden]):enabled')&&
   (performance.now()-fixture.replies.at(-1).t>95),null,{timeout:12000});
 return p.evaluate(inspect);
}
async function reopen(c,v){
 if(c.page)await c.page.waitForFunction(id=>!DMConnect.local.writing(id),c.plan.play);
 await c.launch(false,c.online);
 await c.page.waitForSelector('#session-resume-0');await c.tap('#session-resume-0');await c.ready();
 const current=await c.page.evaluate(inspect);
 if(v)A.deepEqual(reduced(c,current),reduced(c,v));
 c.report.reopens.push(reduced(c,current));c.saveRun();
 return current;
}
// Initiative and downed characters legitimately vary as the route evolves.
// Only use buttons from this turn. Rejoin the script after the actual victory.
async function battle(c,v){
 const {report}=c;
 let n=report.roundInputs||0;
 while(v.combat){
   A(++n<=92,'battle did not resolve');
   const tactic=label=>v.actions.find(a=>a.verb==='tactic'&&a.label.startsWith(label));
   const a=v.pending?v.actions.find(a=>a.verb==='confirm'):
     tactic('Decline reaction')||tactic('Magic Missile')||
     tactic('Attack · Longsword')||tactic('Attack · Quarterstaff')||
     tactic('Second Wind')||tactic('End Turn');
   const checkpoint=c.name+'-turn-'+n;
   c.save(c.file('next.json'),{s:{...a,checkpoint},v});A(a,'no legal expected tactical option');
   const start=await c.page.evaluate(()=>({time:performance.now(),taps:fixture.inputs.length}));
   await select(c,v,a);
   const next=await settled(c,v);
   A(next.revision>v.revision,'no tactical progress');
   const move=a.verb==='confirm'?'commit':a.label.split(' · ')[0];
   const key=(a.verb==='confirm'?v.actions.find(t=>t.verb==='confirm'):a)?.label;
   const ev={checkpoint,verb:a.verb,by:v.actor,prior:v.revision,move,quoted:move==='commit'?key.split(' · ')[1]:move,
     input:next.taps-start.taps,replyMs:Math.round(next.response-start.time),ms:Math.round(next.time-start.time),...reduced(c,next)};
   if(!report.events.some(t=>t.move===move)||!next.combat||ev.quoted==='Second Wind'||/Magic Missile/.test(key)&&!report.spellResult){
     await c.shot(checkpoint);
     if(a.verb==='confirm'&&/Magic Missile/.test(key))report.spellResult=checkpoint;
   }
   report.events.push(ev);report.roundInputs=n;v=next;c.saveRun();
   // Check actual no-spend cancellation as well as cancelling the aim UI.
   if(c.name==='B'&&next.pending&&['Magic Missile','Second Wind'].includes(move)&&
      !report.cancellations?.includes(move)){
     const cancel=v.actions.filter(a=>a.verb==='cancel');A.equal(cancel.length,1);
     const start=await c.page.evaluate(()=>({time:performance.now(),taps:fixture.inputs.length}));
     await select(c,v,cancel[0]);
     const cancelled=await settled(c,v);
     A(!cancelled.pending&&cancelled.actor===v.actor&&cancelled.combat);
     A.deepEqual(cancelled.stats,v.stats);
     A(cancelled.actions.some(z=>z.label===a.label));
     report.events.push({checkpoint:checkpoint+'-cancel',verb:'cancel',by:v.actor,prior:v.revision,quoted:move,
      input:cancelled.taps-start.taps,ms:Math.round(cancelled.time-start.time),...reduced(c,cancelled)});
     (report.cancellations??=[]).push(move);v=cancelled;c.saveRun();
   }
 }
 return v;
}
async function run(c,resume){
 const {plan,report,name}=c;
 // Inspect both viewpoints at four distinct early landings, including the stairs.
 const steps=plan.commands.filter(a=>a.auto!=='routine').flatMap(s=>{
  if(!['011','013','015','017'].includes(s.checkpoint.slice(1)))return [s];
  return [s,...['ally','hero'].map((actor,j)=>({checkpoint:s.checkpoint+'v'+j,actor:j?'ally':'hero',
    verb:'switch',count:1,index:0,viewpoint:true,expected:{...s.expected,actor}}))];
 });
 let v;
 if(resume){
   v=await reopen(c);
   if(v.outcome&&c.mode==='practice'){await require('./house-oracle.cjs').proof(c,v,'discovery');throw Error('diagnostic terminal')}
   const count=report.cursor??0;
   if(c.mode!=='practice'&&v.stamp!==(report.events.at(-1)?.stamp??report.initial.stamp)){
     const prev=require(c.file('next.json')),m=require(c.file('mismatch.json'));
     A.equal(prev.s.checkpoint,steps[count].checkpoint);
     A.deepEqual(reduced(c,v),reduced(c,m.next));A.equal(m.ev.prior,report.events.at(-1).revision);
     A(approachStep(prev.s,prev.v,v));recordStep(report,m.ev);
     report.cursor=count-1;c.saveRun();
   }
   if(c.mode==='practice'&&steps[count]?.checkpoint.endsWith('210')&&v.place!==steps[count].expected.place){
    report.newLanding=c.digest(v.place);report.cursor=count+2;
   }
   if(!report.newLanding&&!v.combat&&v.revision>(report.events.at(-1)?.revision??0)&&c.mode==='practice'){
    const i=steps.findIndex((a,i)=>i>=count&&a.expected.place===v.place&&a.expected.actor===v.actor&&a.expected.pending===v.pending);
    A(i>=0);report.cursor=i+1;
   }
 }
 else{
  await c.launch(true,true);
  if(!c.online)await c.launch(false,false);
  const {page,tap}=c;A(c.worker,'no page worker');
  await create(page,plan.draft,tap);
  await c.ready();await c.shot('start');
  const e=await page.evaluate(()=>({draft:fixture.ops[0].request.draft,seen:fixture.seen,play:fixture.ops[0].request.play}));
  A.equal(e.seen,1);A.equal(e.play,plan.play);A.deepEqual(e.draft,plan.draft);
  A.equal(await c.worker.evaluate(()=>testEntropy.count),1);
  v=await page.evaluate(inspect);await c.measure('map');report.initial=reduced(c,v);c.saveRun();
 }
 if(!report.initial)report.initial=reduced(c,v);
 for(let i=report.cursor??0;i<steps.length;){
  const s=steps[i],after=steps[i+1];report.at=s.checkpoint;
  if(v.combat&&i<80||c.mode==='practice'&&report.roundInputs&&i<70){
   await c.measure('battle');v=await battle(c,v);
   const exit=steps.findIndex((x,j)=>j>=i&&x.checkpoint.endsWith('078'));
   A(exit>=i&&v.place===steps[exit].expected.place&&!v.pending&&!v.outcome,'encounter result');
   report.cursor=i=exit+1;c.saveRun();continue;
  }
  if(!v.pending&&await c.page.evaluate(()=>CampaignApp.screen==='sessionJournal')){
    await c.tap('#areaBack');await c.page.waitForFunction(()=>CampaignApp.screen==='sessionPlay');
  }
  if(c.mode==='extras'){
   v=await require('./house-explore.cjs').before(c,s,v);
   if(report.finished)return;
  }
  if(s.checkpoint.endsWith('079')&&v.dark){
   const decision=v.pending?v.actions.find(a=>a.verb==='confirm'):
     (!report.rested&&v.actions.find(a=>a.verb==='ability'&&a.label.startsWith('Rest · Long rest')))||
     v.actions.find(a=>a.verb==='use'&&a.label===plan.commands.find(z=>z.verb==='use').label);
   const checkpoint=name+'-rest-'+(report.recovery||0);
   c.save(c.file('next.json'),{s:{...decision,checkpoint},v});
   A(decision&&(report.recovery||0)<5,'need offered recovery');
   const start=await c.page.evaluate(()=>({time:performance.now(),taps:fixture.inputs.length}));
   await select(c,v,decision);
   const nv=await settled(c,v);if(decision.verb==='ability')report.rested=true;
   report.events.push({checkpoint,verb:decision.verb,by:v.actor,prior:v.revision,
      input:nv.taps-start.taps,ms:Math.round(nv.time-start.time),...reduced(c,nv)});
   report.recovery=(report.recovery||0)+1;v=nv;await c.shot(checkpoint);c.saveRun();continue;
  }
  if(s.checkpoint==='B188'&&v.actor==='ally'){
   const offers=v.actions.filter(a=>v.pending?a.verb==='confirm':a.verb==='go'&&a.site&&a.exterior);
   A.equal(offers.length,1);A((report.exits||0)<3);
   const start=await c.page.evaluate(()=>({time:performance.now(),taps:fixture.inputs.length}));
   await select(c,v,offers[0]);const nv=await settled(c,v);
   const checkpoint='B-exit-'+(report.exits||0);
   report.events.push({checkpoint,verb:offers[0].verb,by:v.actor,prior:v.revision,input:nv.taps-start.taps,
     ms:Math.round(nv.time-start.time),...reduced(c,nv)});
   report.exits=(report.exits||0)+1;v=nv;await c.shot(checkpoint);c.saveRun();continue;
  }
  c.save(c.file('next.json'),{s,v});
  const a=match(s,v);
  if(v.dark&&a.verb==='go'&&!a.exterior){
   const d=await c.page.evaluate(i=>({room:!!document.querySelector('.oh-play'),
     actions:fixture.view.actions.length,seen:fixture.view.dark===true,
     button:fixture.view.actions[i]?.verb==='go'}),a.i);
   A(d.room&&d.seen&&d.button);(report.obscured??=[]).push(s.checkpoint);
   if(report.obscured.length===1)await c.shot('obscured');
  }
  const start=await c.page.evaluate(()=>({time:performance.now(),taps:fixture.inputs.length}));
  await select(c,v,a);
  let next=await settled(c,v);
  if(!s.expected.pending&&next.pending&&s.routine){
   const yes=next.actions.filter(a=>a.verb==='confirm');A.equal(yes.length,1);
   await select(c,next,yes[0]);next=await settled(c,next);
  }
  const auto=s.expected.pending&&!next.pending&&after?.verb==='confirm';
  const last=auto?after:s,want=last.expected;
  // Current House completion places the party on a surveyed threshold.
  // The observer verifies the earned local result. Take no onward journey.
  const walking=approachStep(s,v,next);
  if(!walking&&last.milestone==='terminal'&&next.place!==want.place){
    A(a.passage&&next.actions.some(a=>a.verb==='advance')&&!next.pending);
    report.newLanding=c.digest(next.place);
  }
  const landed=!!report.newLanding&&report.newLanding===c.digest(next.place);
  const ok=want.pending===next.pending&&(want.actor===next.actor||(!v.combat&&next.combat&&['hero','ally'].includes(next.actor)))&&(landed||want.place===next.place)&&want.level===next.level&&
     (landed?!next.outcome:want.complete===!!next.outcome)&&want.encounter===next.combat;
  const ev={checkpoint:s.checkpoint,last:last.checkpoint,verb:s.verb,by:v.actor,prior:v.revision,
    input:next.taps-start.taps,replyMs:Math.round(next.response-start.time),ms:Math.round(next.time-start.time),...reduced(c,next)};
  if(walking){recordStep(report,ev);v=next;report.cursor=--i;c.saveRun();continue}
  if(!ok&&!returnTurn(s,last,next)){c.save(c.file('mismatch.json'),{s,last,next,ev});throw Error('checkpoint '+s.checkpoint)}
  if(v.place!==next.place||v.combat!==next.combat||last.milestone||s.advance||s.viewpoint||!report.events.some(e=>e.verb===s.verb))
    await c.shot(s.checkpoint);
  if(next.combat&&!v.combat)await require('./house-ui.cjs').hud(c,'turn');
  report.events.push(ev);v=next;i+=auto?2:1;report.cursor=i;c.saveRun();
  if(i%10<2)console.log('step',i,v.revision);
  if(c.mode==='linked'&&s.checkpoint==='B018'){
   const {synced,link}=require('./house-oracle.cjs');
   A(v.pending);await synced(c,[plan.play]);A.equal(c.host.handle({op:'resume',play:plan.play,width:c.width},true,2).stamp,v.stamp);
   await link(c,false);c.online=false;
   A(!await c.page.evaluate(p=>DMConnect.canAsk(p),plan.play));
   report.outage={from:v.revision,requests:report.stats.requests};
  }
  if(c.mode==='linked'&&s.checkpoint==='B099'){
   const {synced,link}=require('./house-oracle.cjs');
   A.equal(report.outage.requests,report.stats.requests);A(v.level===2&&v.ally===2);
   await link(c,true);c.online=true;
   await synced(c,[plan.play]);A.equal(c.host.handle({op:'resume',play:plan.play,width:c.width},true,2).stamp,v.stamp);
   report.outage.to=v.revision;
  }
  if(name==='B'&&(['pending','decision','resolved'].includes(last.milestone)||s.advance&&v.level===2))
    v=await reopen(c,v);
 }
 A(v.level===3&&v.ally===3&&!v.pending&&!v.combat&&
   (report.newLanding===c.digest(v.place)||v.outcome&&!v.actions.length));
 await c.shot('ending');await reopen(c,v);
 if(c.mode!=='practice')await require('./house-oracle.cjs').finish(c,v);
 else await require('./house-oracle.cjs').proof(c,v,'discovery');
 report.finished=true;
}
module.exports={run,select,settled,inspect,match,reduced,reopen,drag};
