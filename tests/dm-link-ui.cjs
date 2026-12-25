// Offline public Android-sized game with an in-memory folder and fake ranker.
// Uses the shipped Web Crypto code, desktop challenge and normal save writers.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {DMLink:L}=require('../campaign/game-runtime.cjs');
const {serve}=require('../campaign/dm-desktop.cjs');
const fixture='12ab'.repeat(8);
(async()=>{
 const key=await L.pairing(fixture);
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   for(const mode of ['story','tactical']){
     const story=mode==='story';
     const page=await browser.newPage({offline:true,viewport:story?{width:340,height:660}:{width:390,height:844},isMobile:true,hasTouch:true});
     page.setDefaultTimeout(12500);
     const errors=[];
     page.on('pageerror',e=>errors.push(e.message));
     page.on('request',req=>{if(!/^(file|data|blob):/.test(req.url()))errors.push('Network call')});
     let input='',output='',calls=0,cancels=0,hold=false,selected,denial=null,writes=0;
     const box={read:()=>input,write:wire=>{output=wire}};
     const host={quote({mode}){if(denial)throw Object.assign(Error(),{code:denial});return {model:'fixture',mode,allowance:{play:2,total:9,input:8192,output:96}}},rank({request:q},signal){
       calls++;
       assert.equal(q.mode,mode);
       if(hold)return new Promise(resolve=>signal.addEventListener('abort',()=>{cancels++;resolve({status:'cancelled'})}));
       const row=q.choices.find(c=>story?c.label==='Climb the ladder':/^Engage /.test(c.label));
       assert(row);selected=row.label;
       return {status:'suggest',index:row.index};
     }};
     let server=serve({box,key,host:null});
     await page.exposeFunction('testMailbox',async wire=>{
       if(wire){writes++;input=wire;await server.poll();return ''}
       return output;
     });
     await page.addInitScript(()=>{
       let enabled=false;
       const done=(id,body)=>window.testMailbox(body).then(out=>window.dmFolderDone(id,'ok',out));
       const draw=crypto.getRandomValues.bind(crypto);
       crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=3,a):draw(a);
       window.DMFolder={
         ready:()=>enabled,forget:()=>{enabled=false},
         choose:()=>{
           const status=window.pickFailure||'ok';window.pickFailure=null;
           enabled=status==='ok';setTimeout(()=>window.dmFolderPicked(status),5);return true;
         },
         read:id=>{
           if(window.pendingReads>0){window.pendingReads--;queueMicrotask(()=>dmFolderDone(id,'empty',''))}
           else if(window.readFailure){enabled=false;queueMicrotask(()=>dmFolderDone(id,'error',''))}
           else done(id,'');
           return true;
         },write:(id,body)=>{done(id,body);return true}
       };
     });
     const tap=async selector=>{await page.locator(selector).first().tap();assert.deepEqual(errors,[])};
     const sheet=page.locator('dialog.dm-connect');
     const press=label=>sheet.getByRole('button',{name:label,exact:true}).tap();
     const title=label=>sheet.getByRole('heading',{name:label,exact:true}).waitFor();
     const entry=story?'#desktopDM':'[data-dm=desktop]';
     const field=story?'#areaText':'#sqText';
     const draft=story?'Head up to the lookout':'Go challenge the beast';
     const slot=()=>page.evaluate(()=>AreaUI.vault.current);
     const back=()=>page.evaluate(()=>window.briarBack());
     const approve=async()=>{
       await title('Review request');
       assert.match(await sheet.innerText(),/2 left for this play/);
       assert.match(await sheet.innerText(),/8192 input and 96 output/);
       if(process.env.DM_LINK_SHOT&&story)await page.screenshot({path:process.env.DM_LINK_SHOT});
       await page.waitForTimeout(420);
       await press('Ask OpenAI once');
     };
     await page.goto(pathToFileURL(path.resolve('ANDND-Play.html')).href);
     await tap('#beginQuest');await tap('#pause');await tap('#adventures');
     await tap(story?'#ferry':'#beacon');await tap(story?'#areaAsk':'[data-sq=ask]');
     const initial=await slot();
     if(story){
       for(const failure of [true,false]){
         await page.evaluate(f=>{window.readFailure=f;window.pendingReads=f?0:3},failure);
         await tap(entry);await title('Link desktop');
         await page.evaluate(()=>{window.pickFailure='LOCATION'});
         await sheet.locator('input').fill(fixture);await press('Choose shared folder');
         await sheet.getByText(/could not verify the location/).waitFor();
         assert.equal(await sheet.locator('input').inputValue(),'');
         assert.equal(writes,failure?0:1);
         if(failure){
           await sheet.locator('input').fill('invalid');await press('Choose shared folder');
           await sheet.getByText(/Enter the 32 digits/).waitFor();
           await sheet.locator('input').fill(fixture);
         }
         await press('Choose shared folder');
         await title(failure?'Keep playing offline':'Desktop paired');
         assert.match(await sheet.innerText(),failure?/Android could not read/:/paired in offline mode/);
         assert.equal((await L.open(key,'ask',input)).kind,'pair');
         assert.equal(writes,failure?1:2);assert.equal(calls,0);
         await press('Disconnect desktop');
         assert.equal(await page.evaluate(()=>DMFolder.ready()),false);
         assert.deepEqual((await slot()).play,initial.play);
       }
       console.log('PASS folder diagnostics, key reuse and replacement, blank pairing, read failure, delayed offline reply, disconnect and no repeat send');
     }
     await page.locator(field).fill(draft);await tap(entry);
     await title('Link desktop');
     await sheet.locator('input').fill(fixture);await press('Choose shared folder');
     await title('Keep playing offline');
     assert.match(await sheet.innerText(),/paired in offline mode/);
     const meta=await L.open(key,'ask',input);
     assert.equal(meta.kind,'review');
     assert.deepEqual(Object.keys(meta).sort(),['fingerprint','id','kind','mode','operation','session','version']);
     assert.equal(calls,0);
     await back();
     assert.equal(await page.locator(field).inputValue(),draft);
     server.close();server=serve({box,key,host});
     await tap(entry);await title('Review request');await press('Disconnect desktop');
     await page.locator(field).fill(story?'Can I climb?':'Go to Watch room');
     await tap(entry);await title('Link desktop');await sheet.locator('input').fill(fixture);
     await press('Choose shared folder');await title('Desktop paired');
     const check=await L.open(key,'ask',input);
     assert.deepEqual(Object.keys(check).sort(),['id','kind','version']);
     assert.equal(check.kind,'pair');assert.equal(check.version,2);
     assert.equal(await sheet.evaluate(el=>el.contains(document.activeElement)),true);
     await press('Return to Ask DM');
     console.log('PASS',mode,'connection-only check, no action metadata, no text, no paid path and modal focus');
     await tap(entry);await title('Use offline controls');await press('Back');
     assert.equal(calls,0);
     for(denial of ['budget','duplicate','busy']){
       await page.locator(field).fill(draft);await tap(entry);await title('Keep playing offline');
       const refusal=await sheet.innerText();
       assert.match(refusal,{budget:/exhausted/,duplicate:/already submitted/,busy:/another request/}[denial]);
       await press('Return to Ask DM');
       assert.equal(await page.locator(field).inputValue(),draft);
       assert.deepEqual((await slot()).play,initial.play);assert.equal(calls,0);
     }
     denial=null;
     if(story){
       await tap(entry);await title('Review request');
       await page.locator(field).evaluate(el=>{el.value='Changed without consent'});
       await page.waitForTimeout(430);await press('Ask OpenAI once');
       await title('Keep playing offline');assert.equal(calls,0);
       await press('Return to Ask DM');
       hold=true;
       await page.locator(field).fill('Approach the pier');
       await tap(entry);await approve();
       for(let i=0;i<30&&!calls;i++)await page.waitForTimeout(100);
       assert.equal(calls,1);
       await press('Cancel request');
       for(let i=0;i<20&&!cancels;i++)await page.waitForTimeout(100);
       assert.equal(cancels,1);hold=false;
       assert.equal(await page.locator(field).inputValue(),'Approach the pier');
     }
     await page.locator(field).fill(draft);await tap(entry);
     await approve();await title('Suggested action');
     assert.equal(calls,story?2:1);
     assert.equal(await sheet.locator('.link-phrase').innerText(),selected);
     const held=await slot();
     assert.deepEqual(held.play,initial.play);assert.deepEqual(held.board,initial.board);
     await press('Review action');
     const confirm=story?'#choice-0':'[data-dm=confirm]';
     await page.waitForSelector(confirm);
     const saved=await slot();
     if(story){
       assert.equal(saved.play.pending.action.verb,'go');
       assert.equal(saved.play.history.at(-1).words,draft);
       assert.equal(saved.play.rolls.length,0);
     }else{
       assert.deepEqual(saved.board,initial.board);
       assert.equal(saved.tacticalDraft.guided.text,draft);
     }
     assert(!JSON.stringify(saved).includes(fixture));
     await page.reload();await page.waitForSelector(confirm);
     assert.deepEqual(await slot(),saved);
     await tap(confirm);
     const done=await slot();
     if(story){
       assert.equal(done.play.at.hero,'place.loft');
       assert.equal(done.play.pending,null);
     }else{
       assert(done.board.revision>initial.board.revision);
       assert.equal(done.tacticalLog.at(-1).input.guided.text,draft);
     }
     assert.equal(calls,story?2:1);
     assert.deepEqual(errors,[]);
     console.log('PASS',mode,'allowance and duplicate refusals, explicit review, local fallback, authenticated exchange, pending reload and game-only commit.');
     server.close();await page.close();
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,350),e.stack.split('\n').filter(s=>s.includes('dm-link-ui.cjs')).at(-1));process.exitCode=1});
