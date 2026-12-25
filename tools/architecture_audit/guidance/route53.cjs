'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),A=require('node:assert/strict');
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const pack=require('../../../campaign/adventures/pool-road-preview/pack.json');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function hook(play){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 if(!localStorage.getItem("andnd.appearance.1."+play))localStorage.setItem('andnd.appearance.1.'+play,JSON.stringify({hero:{base:'monk',pick:'wizard'},ally:{base:'monk',pick:'warrior'}}));
 const proto=CanvasRenderingContext2D.prototype;
 const poly=[],cells=[];
 for(const key of ['moveTo','lineTo','fill']){
   const old=proto[key];
   proto[key]=function(...args){
     if(key==='moveTo')poly.length=0;
     if(key!=='fill')poly.push(args);
     else if(/107, 233, 218|6be9da26/.test(this.fillStyle)&&poly.length===4){
       const b=this.canvas.getBoundingClientRect();
       cells.push([b.x+poly.reduce((n,p)=>n+p[0],0)*b.width/(4*this.canvas.width),b.y+poly.reduce((n,p)=>n+p[1],0)*b.height/(4*this.canvas.height)]);
       if(cells.length>1024)cells.shift();
     }
     return old.apply(this,args);
   }
 }
 window.cells=cells;
 const post=Worker.prototype.postMessage,seen=new WeakSet();
 window.stats={ops:[],attachments:0,removals:0,bad:[],snapshots:[]};
 const nodes=new Set();
 new MutationObserver(rows=>{
  for(const row of rows)for(const [key,kind] of [['addedNodes','attachments'],['removedNodes','removals']])for(const n of row[key]){
   if(!n.querySelector)continue;
   const canvas=n.matches?.('.rv-board')?n:n.querySelector('.rv-board');
   if(canvas){stats[kind]++;nodes.add(canvas);stats.canvases=nodes.size}
  }
 }).observe(document,{subtree:true,childList:true});
 Worker.prototype.postMessage=function(m,...args){
   if(m?.command)stats.ops.push([m.command.op,m.command.choice,m.command.operation]);
   if(!seen.has(this)){
     seen.add(this);
     this.addEventListener('message',({data})=>{
       if(data?.ok===false)stats.bad.push(data.reason);
       const v=data?.value;
       if(v?.actions){
         window.last=v;
         stats.snapshots.push([v.place,v.actor,v.revision,v.stamp,v.frame?.floor?.key,v.frame?.actors,v.encounter,v.trail?.length]);
       }
     });
   }
   return post.call(this,m,...args);
 };
}
async function run(kit,browser,width,mode){
 const out='private/architecture-audit/5.3/ui/'+mode+'-'+width+'/';
 fs.mkdirSync(out,{recursive:true});
 const checkpoint=['pairFight','pairWon','fight','combatWard','won','camp','tale','inside','return','portico','e7'].includes(mode);
 const raw=checkpoint?fs.readFileSync('private/architecture-audit/5.3/code/'+(mode==='combatWard'?'combat-ward':mode==='pairFight'?'pair-fight':mode==='pairWon'?'pair-won':mode)+'.json','utf8'):kit.prior();
 const {context,page}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:async ctx=>{await ctx.addInitScript(hook,JSON.parse(raw).data.play)}});
 const events=[],screens=[],errors=[];
 const report={width,mode,html:hash(kit.html),worker:hash(kit.worker),prior:hash(raw),screens,events,errors,complete:false};
 page.on('pageerror',e=>errors.push(e.message.slice(0,180)));
 await page.emulateMedia({reducedMotion:mode==='motion'?'no-preference':'reduce'});
 const info=()=>page.evaluate(()=>{
   const v=window.last;
   return v&&{actor:v.actor,place:v.place,rev:v.revision,actions:v.actions,pending:v.pending,stopped:v.stopped,
     dark:v.dark,peer:v.companion?.point,hp:v.companion?.hp,frame:v.frame?.floor?.key,encounter:v.encounter,combat:v.combat,actors:v.frame?.actors?.map(i=>v.frame.orbit.points[i]),counters:v.sheet.counters,steps:v.trail?.length};
 });
 const save=async()=>{report.stats=await page.evaluate(()=>window.stats);fs.writeFileSync(out+'receipt.json',JSON.stringify(report,null,1))};
 async function snap(name){
   await page.waitForTimeout(130);
   const data=await page.screenshot({path:out+name+'.png'});
   const v=await info();
   screens.push({name,hash:hash(data),actor:v.actor,rev:v.rev,place:v.place,frame:v.frame,hud:await visible('.oh-hud'),dark:v.dark,positions:v.actors,peer:v.peer,otherHP:v.hp,units:v.combat?.units.map(u=>({side:u.side,at:u.point,hp:u.hp})),caps:v.counters});
   await save();
 }
 const click=async selector=>page.locator(selector).first().click({timeout:3000});
 const visible=async selector=>page.locator(selector).first().isVisible();
 async function wait(rev){
   await page.waitForFunction(rev=>window.last?.revision>rev||document.querySelector('#session-retry'),rev,{timeout:60000});
   await page.waitForTimeout(140);
   const v=await info();
   A(v.rev>rev,'missing response');
   if(v.frame&&!await visible('#session-inventory'))await page.waitForSelector('.rv-board',{state:'visible',timeout:2200});
   return v;
 }
 async function act(query,{interrupt=false,photo}={}){
   const v=await info();
   const n=v.actions.findIndex(typeof query==='function'?query:a=>query instanceof RegExp?query.test(a.label):a.verb===query);
   A(n>=0,'Missing '+query+' at '+v.place);
   const a=v.actions[n],direct='#session-action-'+n;
   const begin=Date.now();
   if(a.verb==='confirm'&&await visible('.roll-prompt .ar-main'))await click('.roll-prompt .ar-main');
   else if(await visible(direct))await click(direct);
   else if(/Light a torch/i.test(a.label)){
     if(await visible('[data-oh=bag]')){await click('[data-oh=all]');await click('[data-offer="'+n+'"]')}
     else{await click('#session-journal');await click('#session-inventory summary');await click(direct)}
   }else if(v.combat?.moves.some(m=>m.id===a.id)){
     const i=v.combat.moves.findIndex(m=>m.id===a.id);
     await page.waitForTimeout(250);const coords=await page.evaluate(i=>cells.slice(-last.combat.moves.length)[i],i);
     A(coords,'no movement polygon');await page.mouse.click(...coords);
   }else if(await visible('.ch-main')){
     if(!await visible('.ch-drawer'))await click('.ch-main');
     if(!await visible(direct)){
       const details=page.locator('details:not([open])').filter({has:page.locator(direct)});
       if(await details.count())await details.locator('summary').first().click({timeout:2000});
     }
     if(await visible(direct))await click(direct);
     else{
       const group=page.locator('.ch-pick').filter({hasText:a.label.split(' · ')[0]});
       await group.first().click({timeout:2000});
       if(await visible('.ch-specific button')){
         const label=a.label.split(' · ').filter((_,i)=>i!==1).join(' · ');
         await page.getByText(label,{exact:true}).filter({visible:true}).first().click({timeout:2000});
       }
       await click('.ch-recipient[title="'+a.label+'"]');
     }
   }else{
     const kind=['switch','follow','stay','group'].includes(a.verb)?'party':['ability','page'].includes(a.verb)?'powers':'all';
     await click('[data-oh="'+kind+'"]');
     if(photo)await snap(photo);
     if(!a.exterior||await visible('.oh-panel'))await click('[data-offer="'+n+'"]');
   }
   if(interrupt){
     await page.waitForSelector('[data-oh=stop]:visible',{timeout:4000});
     await page.waitForTimeout(820);await snap('walking');await click('[data-oh=stop]');
   }
   let next=await wait(v.rev);
   if(!interrupt&&a.passageKey&&a.atSite===false&&!next.pending&&v.place===next.place&&next.actions.some(r=>r.passageKey===a.passageKey&&r.atSite))
     next=await wait(next.rev);
   if(next.pending&&(a.verb==='talk'||a.verb==='go'&&(a.exterior||a.passageKey)))next=await wait(next.rev);
   const item={action:a.label,verb:a.verb,id:a.id,from:v.place,to:next.place,rev:v.rev,next:next.rev,time:Date.now()-begin,actor:v.actor,steps:next.steps,threshold:a.threshold};
   events.push(item);console.log(width,v.rev,a.label.slice(0,35),next.rev,next.place);
   if(next.pending&&next.actions.some(r=>r.verb==='confirm'))next=await act('confirm');
   return next;
 }
 try{
   await click('#session-resume-0');await wait(-1);await snap('prior');
   if(checkpoint){
     const v=await info();A(v.frame&&v.actors.length&&await visible('.rv-board'),'No rendered terrain');
     A.equal(!!v.encounter,await visible('.ch-hud'));
     A(!errors.length);report.complete=true;return;
   }
   await act('follow');await act('go');await snap('portico');
   if(mode!=='pair'){await act('switch');await act(/Light a torch/i);if(await visible('#session-inventory'))await click('#areaBack');await act('switch');await snap('lit')}
   await act(a=>a.verb==='go'&&a.exterior);await snap('arrival');
   if(mode==='motion'){
     await act(/Blood of the Vine/,{interrupt:true});await snap('stopped');
   }
   await act(/Blood of the Vine/);await snap('inside');
   await act(/Exaltation · Sage · 6 temp HP · 1 psi/,{photo:'powers'});
   await snap('spent');
   await act(/Barovia/);await snap('outside');
   if(mode==='field'){
     const q=/Exaltation · Bram · 6 temp HP · 1 psi/;
     await act(q,{photo:'outdoor-powers'});await snap('outdoor-spent');
     A.equal((await info()).counters.find(c=>c.id==='psi').left,2);
   }
   if(mode==='full'||mode==='pair'||mode==='final'||mode==='journey'||mode==='proof'){
     const go=id=>act(a=>a.label===pack.links.find(l=>l.id===id).name);
     for(let i=1;i<=19;i++)await go('leg-'+i);
     await snap('camp');
     for(const q of [/Accept the fireside/,/Linger for a story/,'switch',/Insult your hosts/])await act(q);
     await snap('combat');report.combatMenus=[];
     let used=false;
     for(let i=0;i<60;i++){
       const v=await info();if(!v.encounter)break;
       if(i<4){report.combatMenus.push(v.actions.filter(a=>!/^Move/.test(a.label)).map(a=>a.label));await save()}
       const q=/Exaltation · Sage · (6 temp HP · 1|12 temp HP · 2) psi/;
       if(!used&&v.actions.some(a=>q.test(a.label))){await act(q);used=true;await snap('combat-power');continue}
       const attack=/Attack · Bandit|Jab · Bandit|Punch · Bandit|Fisticuffs · Bandit|Energy Beam · Bandit · 1d8 fire/;
       const enemy=v.combat.units.find(u=>u.side==='enemy').point;
       const move=v.combat.moves.find(m=>Math.max(...m.point.map((x,j)=>Math.abs(x-enemy[j])))===1);
       await act(v.actions.some(a=>attack.test(a.label))?attack:move&&!/Bandit/.test(events.at(-1).action)?a=>a.id===move.id:/End turn/);
     }
     A(!(await info()).encounter);await snap('victory');
     for(let i=19;i;i--)await go('back-leg-'+i);
     await act(/Enter Death House/);await snap('return');
     if(mode==='proof'){
       const v=await info();
       report.arrivalChoices=v.actions.map(a=>[a.label,a.verb,a.atSite,!!a.threshold]);
       A(await visible('.oh-hud')&&await visible('.rv-board'),'Missing arrival HUD');
       if(v.dark){
         if(v.actor!=='ally')await act('switch');
         await act(/Light a torch/i);await snap('relit');
       }
       if((await info()).actor!=='hero')await act('switch');
       await snap('saved');
       A.equal((await info()).counters.find(c=>c.id==='psi').left,1);
     }
   }
   await save();report.beforeReload=report.stats;
   A.equal(report.stats.removals,0);A.equal(report.stats.canvases,1);
   const appearance=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('andnd.appearance.1.')).map(k=>localStorage.getItem(k)));
   report.appearance=await appearance();
   const before=await info();
   await page.reload();await page.waitForFunction(()=>DMConnect.local.ready);
   await click('#session-resume-0');const resumed=await wait(-1);A.deepEqual(resumed.actors,before.actors);
   A.deepEqual(await appearance(),report.appearance);A.equal(resumed.rev,before.rev);A.deepEqual(resumed.counters,before.counters);await snap('resume');
   if(mode==='proof')A(await visible('.oh-hud')&&await visible('.rv-board'));
   A(!errors.length);report.complete=true;
 }catch(e){
   await snap('blocked').catch(()=>{});
   const v=await info();
   console.error(e.message.slice(0,300),v?.actions?.map((a,i)=>[i,a.verb,a.label.slice(0,40)]).slice(0,31),await page.evaluate(()=>document.body.innerText.slice(-340)));
   throw e;
 }finally{await save();await context.close()}
}
(async()=>{
 const kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const arg of process.argv.slice(2)){const [mode,width]=arg.split('-');await run(kit,browser,+width,mode)}}
 finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,260));process.exitCode=1});
