'use strict';
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict'),hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const root='private/architecture-audit/5.4/ui';
async function run(width,kit,browser){
 const dir=path.join(root,'rooms-'+width);fs.mkdirSync(dir,{recursive:true});
 const shots={};
 for(const label of process.argv.slice(3)){
   A.match(label,/^(prepared|unlocked|guards|powder|jugs|drained|vials|smith|forge|armed|mage|finish|smoke|invert|natural-recovery|arcane-recovery)$/);
   const raw=fs.readFileSync(path.join(root,label.endsWith('-recovery')?'../code':'../inventory',({invert:"potion2",smoke:"potion3"}[label]||label)+".json"),"utf8");
   const {context,page}=await kit.install(browser,{raw,width,height:width===320?700:844,setup:c=>c.addInitScript(()=>{
     window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
     const post=Worker.prototype.postMessage,seen=new WeakSet();
     Worker.prototype.postMessage=function(m,...args){
       if(!seen.has(this)){seen.add(this);this.addEventListener('message',({data})=>{if(data?.value?.actions)window.view=data.value})}
       return post.call(this,m,...args);
     };
   })});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
     page.setDefaultTimeout(11000);
     await page.locator('#session-resume-0').tap();
     await page.waitForFunction(()=>window.view&&(view.outcome||document.querySelector('.rv-board')));
     await page.waitForTimeout(500);
     if(label.endsWith('-recovery')){
       if(await page.locator('[data-oh=all]').isVisible())await page.locator('[data-oh=all]').tap();
       const name=label.startsWith('arcane')?'Arcane Recovery':'Natural Recovery';
       const row=page.locator('button:visible').filter({hasText:name}).filter({hasText:/level 3/i});
       await row.scrollIntoViewIfNeeded();A(await row.isVisible());
     }
     const result=await page.evaluate(()=>({revision:view.revision,place:view.place,actors:view.frame?.actors?.length,units:view.combat?.units?.length,actions:view.actions.length,canvas:document.querySelectorAll('canvas.rv-board').length,effects:view.sheet?.visualEffects,terminal:!!view.outcome,filter:document.querySelector('canvas.rv-board')?.style.filter,overflow:document.documentElement.scrollWidth>innerWidth}));
     A.equal(result.revision,JSON.parse(raw).data.local.revision);A.deepEqual(errors,[]);A(!result.overflow);A(label==='finish'?result.terminal:result.canvas===1);if(label==='invert')A.equal(result.filter,'invert(1)');if(label==='smoke')A(result.effects.includes(label));
     const png=await page.screenshot({path:path.join(dir,label+'.png')});
     shots[label]={...result,sha256:hash(png),source:hash(raw)};
     fs.writeFileSync(path.join(dir,label+'.json'),JSON.stringify({html:hash(kit.html),worker:hash(kit.worker),...shots[label]}));
     console.log(width,label,result.revision,result.actors,result.canvas);
   }catch(e){console.error(label,errors,(await page.locator('body').innerText()).slice(0,130));throw e}
   finally{await context.close()}
 }
}
(async()=>{
 const kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{await run(Number(process.argv[2]),kit,browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
