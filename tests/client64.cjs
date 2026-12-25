// All changes originate with physical taps on visible game controls.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const serve=()=>{throw Error('Injected desktop client retired')};
const [pack,steps,out,seed='1',width='390']=process.argv.slice(2);
const file=name=>path.join(out,name);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
async function run(){
 const plan=read(steps),save=file('save.json'),errors=[],trace=[];
 fs.mkdirSync(out,{mode:0o700});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 let server,page,v;
 const snapshot=async name=>page.screenshot({path:file(name+'.png')});
 async function launch(){
   server=await serve(pack,save,Number(seed));
   page=await browser.newPage({viewport:{width:Number(width),height:844},isMobile:true,hasTouch:true});
   page.setDefaultTimeout(4500);
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   await page.goto(server.url);
   const [response]=await Promise.all([page.waitForResponse(r=>r.url()===server.url+'/view'),page.locator('button#session-adventure').tap()]);
   await observe(response,'open');
 }
 async function observe(res,step){
   assert.equal(res.status(),200);
   v=await res.json();
   await page.locator('section#session-adventure[data-ready=true][data-rev="'+v.rev+'"]').waitFor();
   const root=page.locator('section#session-adventure');
   assert.equal(await root.getAttribute('data-renderer'),'RoomOrbit');
   assert.equal(await root.getAttribute('data-mode'),v.mode);
   assert.equal(await root.getAttribute('data-complete'),String(v.objective.complete));
   if(v.mode==='combat')await page.locator('.ct-tracker [aria-current=true]').waitFor();
   assert.equal(await page.evaluate(()=>document.querySelector('main').scrollWidth<=innerWidth),true);
   trace.push({step,rev:v.rev,mode:v.mode,area:v.area.id,at:v.at,clock:v.clock,party:v.party.map(u=>u.hp),
     inventory:v.inventory.map(i=>i.id),foe:v.foe?.condition,complete:v.objective.complete});
   fs.writeFileSync(file('trace.json'),JSON.stringify(trace,null,2));
   assert.deepEqual(errors,[]);
 }
 async function tap(step){
   const tile=Array.isArray(step);
   if(!tile&&typeof step==='object')step=step.id;
   const a=tile?v.actions.find(a=>a.id==='walk:'+step):v.actions.find(a=>a.id===step)||
     (v.actions.filter(a=>a.kind===step).length===1?v.actions.find(a=>a.kind===step):null);
   assert(a,'Missing or ambiguous choice '+step+' on revision '+v.rev);
   const target=page.locator(tile?'polygon[data-at="'+step+'"]':'button[data-action="'+a.id+'"]');
   const rev=v.rev;
   await target.waitFor();
   // A numbered marker can cover the middle of a walkable tile. Tap exposed floor.
   let touch=()=>target.tap();
   if(tile){
     await target.scrollIntoViewIfNeeded();
     const point=await target.evaluate(el=>{
       const b=el.getBoundingClientRect();
       for(const f of [.5,.28,.72,.4,.6])for(const g of [.5,.3,.7]){
         const x=Math.round(b.left+b.width*g),y=Math.round(b.top+b.height*f);
         if(document.elementFromPoint(x,y)===el)return [x,y];
       }
     });
     assert(point,'No tappable floor at '+step);
     touch=()=>page.touchscreen.tap(...point);
   }
   const [res]=await Promise.all([page.waitForResponse(r=>r.url()===server.url+'/action'),touch()]);
   await observe(res,a.id);
   assert.equal(v.rev,rev+1);
   assert.equal(read(save).history.at(-1),a.id);
   if(a.kind==='attack'){
     for(const f of v.feedback){
       const text=await page.locator('.ad-notes').innerText();
       assert(text.includes(f.outcome)&&text.includes(f.breakdown||f.damage||f.roll));
     }
     await snapshot('attack-'+v.rev);
   }
 }
 try{
   await launch();await snapshot('start');
   for(const step of plan){
     if(step==='reload'){
       const before=v;
       await page.close();server.close();
       await launch();assert.deepEqual(v,before);
       if(v.mode==='combat'){
         await page.locator('[data-unit=enemies]').tap();
         assert.equal(await page.locator('.ad-line').innerText(),v.foe.name+' · '+v.foe.condition);
       }
       await snapshot('restore-'+v.rev);
     }else if(step==='fight'){
       assert.equal(v.mode,'combat');
       for(let n=0;v.mode==='combat'&&n<120;n++)await tap(v.actions.some(a=>a.id==='attack')?'attack':'end');
       assert.equal(v.mode,'explore');
     }else await tap(step);
   }
   await snapshot('result');
   assert(v.objective.complete);
   console.log(JSON.stringify(trace.at(-1)));
 }catch(e){
   console.error(errors);await snapshot('failure').catch(()=>{});throw e;
 }finally{server?.close();await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
