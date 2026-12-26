'use strict';
// Real, assembled phone client and offline worker with disposable IndexedDB.
// Observe projections, never submit or replace a worker command.
const {isDeepStrictEqual:same}=require('node:util');
const path=require('node:path');
async function prepare(){
 const prior=process.env.ANDND_AUDIT_53;
 process.env.ANDND_AUDIT_53='1';
 try{return await require('../../tools/architecture_audit/journey/fixture53.cjs').prepare()}
 finally{
   if(prior===undefined)delete process.env.ANDND_AUDIT_53;
   else process.env.ANDND_AUDIT_53=prior;
 }
}
function observe(){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const Native=window.Worker;
 window.Worker=class extends Native{
   constructor(...args){
     super(...args);
     this.addEventListener('message',({data})=>{
       if(data.value?.actions)window.soulView=data.value;
     });
   }
 };
}
function stats(){
 const v=window.soulView;
 return {revision:v.revision,actor:v.actor,hp:v.sheet.hp,
   enemy:v.combat.units.find(u=>u.id==='guardian')?.hp??null,
   psi:v.sheet.counters.find(c=>c.id==='psi')?.left??null,pending:v.pending};
}
async function controls({dir,cases,kit,browser,width,start}){
 const {spec,raw,result}=start;
 const id='soul-'+spec.seat+'-'+width,steps=start.steps.slice(),images=[],errors=[];
 const before={revision:spec.revision,actor:spec.seat,hp:spec.hp,enemy:spec.enemy,psi:2,pending:false};
 const after={revision:spec.revision+2,actor:result.actor,hp:result.hp,
   enemy:result.enemy,psi:result.psi,pending:false};
 function record(key,expected,observed,status,cause){
   status??=same(expected,observed)?'passed':'failed';
   cases.push({id:id+'-'+key,layer:'controls',seed:spec.seed,width,status,expected,observed,
     steps:[...steps],images:[...images],...(status==='passed'?{}:{cause:cause||'Unexpected '+key+' result'})});
 }
 let context,page;
 async function capture(label){
   const file=id+'-'+label+'.png';
   await page.screenshot({path:path.join(dir,file)});
   images.push(file);
 }
 try{
   steps.push('Resume the offline checkpoint');
   ({context,page}=await kit.install(browser,{width,raw,height:width===320?700:844,
      setup:c=>c.addInitScript(observe)}));
   page.on('pageerror',e=>errors.push(e.name));
   page.setDefaultTimeout(12000);
   const tap=selector=>page.locator(selector).tap();
   const ready=async n=>{
     await page.waitForFunction(n=>window.soulView?.revision===n,n,{timeout:25000});
     await page.locator('.ch-hud').waitFor();
   };
   await tap('#session-resume-0');await ready(spec.revision);
   record('opening',before,await page.evaluate(stats));
   const action=page.locator('.ch-pick').filter({hasText:/^Soul Harvest/});
   async function findPower(){
     if(await action.count()!==1||!await action.isVisible()||!await action.isEnabled())
       throw Error('Missing usable Soul Harvest control');
   }
   async function aim(probe){
     steps.push('Open actions and select Soul Harvest');
     await tap('.ch-main');
     await findPower();
     if(probe){
       // Suppress this one visible control. A matching worker offer alone
       // cannot pass the same lookup used for a real tap.
       steps.push('Suppress the control and require the ordinary lookup to fail');
       await action.evaluate(b=>b.hidden=true);
       let caught=false;
       try{await findPower()}catch(e){
         if(e.message!=='Missing usable Soul Harvest control')throw e;
         caught=true;
       }finally{await action.evaluate(b=>b.hidden=false)}
       record('missing-control',{caught:true,unchanged:true},{caught,unchanged:same(before,await page.evaluate(stats))});
       await findPower();
     }
     await action.tap();
     const prices=page.locator('.ch-specific button').filter({hasText:/psi/});
     steps.push('Choose 2 psi');
     if(probe){
       const options=await prices.allInnerTexts();
       await capture('cost');
       record('prices',[1,2].map(n=>[n,spec.sides,n]),options.map(text=>{
         const m=text.match(/(\d+)d(\d+) necrotic .*CHA save for half .*?(\d+) psi/);
         return m?m.slice(1).map(Number):null;
       }));
     }
     await prices.filter({hasText:/2 psi/}).tap();
     await page.locator('.ct-card.ch-legal[data-unit=guardian]').waitFor();
     if(probe){
       await capture('target');
       record('target',['guardian'],await page.locator('.ct-card.ch-legal').evaluateAll(a=>a.map(b=>b.dataset.unit)));
     }
   }
   await aim(true);
   steps.push('Cancel aiming');
   await tap('.ch-cancel');
   record('cancel',{...before,legal:0},{...await page.evaluate(stats),legal:await page.locator('.ct-card.ch-legal').count()});
   await aim(false);
   steps.push('Tap the legal guardian target');
   await tap('.ct-card.ch-legal[data-unit=guardian]');
   await ready(spec.revision+1);
   record('preview',{...before,revision:spec.revision+1,pending:true},await page.evaluate(stats));
   steps.push('Confirm the cast');
   await tap('.roll-prompt .ar-main:visible,.ch-options .ar-main:visible');
   await ready(after.revision);
   const feedback=page.locator('.ch-feedback .gl-slot');
   await feedback.waitFor();
   await capture('cast');
   record('cast',after,await page.evaluate(stats));
   const damage=spec.enemy-after.enemy;
   const visible=await feedback.innerText();
   record('damage',{damage,target:true},{damage:Number(visible.match(/(\d+) (?:necrotic )?damage/i)?.[1]??0),target:/Armor/.test(visible)});
   record('hud',{hp:spec.hp+' HP',action:'0'},{
     hp:await page.locator('.ch-stat').first().innerText(),
     action:await page.locator('.ch-resource b').first().innerText()});
   async function inspect(container,selector,label){
     const link=container.locator('.gl-link.'+selector);
     if(await link.count()!==1)return null;
     await link.tap();
     const text=await page.locator('.gl-detail .gl-text').innerText();
     if(label)await capture(label);
     await tap('.gl-detail .gl-close');
     return text;
   }
   steps.push('Inspect the HUD save and damage');
   const hudSave=await inspect(feedback,'gl-outcome'),hudDamage=await inspect(feedback,'gl-damage');
   steps.push('Inspect the current revision in Game Log');
   await tap('.ch-book');
   const rows=page.locator('.gl-history [data-entry^="'+after.revision+'-"]');
   await rows.last().waitFor();
   const lines=await rows.allInnerTexts();
   await capture('log');
   record('spend',{power:true,costs:['2 psi spent · 0 remaining.']},
     {power:lines.some(x=>/^Soul Harvest .*2 psi/.test(x)),costs:lines.filter(x=>/psi spent/.test(x))});
   steps.push('Read damage dice and saving throw detail');
   const detail=await inspect(rows,'gl-outcome','save'),breakdown=await inspect(rows,'gl-damage','damage');
   const total=spec.face-5,saved=total>=13,status=saved?'Saved':'Failed';
   const save='CHA d20 ('+spec.face+') − 5 save modifier = '+total+' · DC 13';
   const dice='2d'+spec.sides+' ('+spec.dice.join(', ')+')'+(saved?' · Save for half → '+damage:'')+
     ' · Final damage '+damage+' necrotic';
   record('dice',{hud:dice,log:dice},{hud:hudDamage,log:breakdown});
   record('saving-throw',{hud:save,log:save,hudStatus:true,logStatus:true},
     {hud:hudSave,log:detail,hudStatus:visible.includes(status),logStatus:lines.some(x=>x.includes(status))});
   steps.push('Reload the app and resume');
   await page.reload();await tap('#session-resume-0');await ready(after.revision);
   await capture('resume');
   record('restore',{...after,errors:[]},{...await page.evaluate(stats),errors});
 }catch(error){
   if(page)await capture('failure').catch(()=>{});
   record('journey',{complete:true},{complete:false,errors},'failed',error.message.split('\n')[0].slice(0,150));
 }finally{await context?.close()}
}
async function exercise({dir,starts,cases}){
 const kit=await prepare();
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME,
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const start of starts)for(const width of [320,390])await controls({dir,cases,kit,browser,width,start});
 }finally{await browser.close()}
}
module.exports={exercise};
