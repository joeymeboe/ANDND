// Offline sampling on the exact HTML digest from the public 0.25 build.
// Replays public commands into an in-memory sink. No profile is reused.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright'),{PNG}=require('pngjs');
const followup=process.argv.includes('--candidate'),file=path.resolve(process.argv.slice(2).find(s=>!s.startsWith('--'))||'ANDND-Play.html');
const digest=content=>createHash('sha256').update(content).digest('hex');
const game=digest(fs.readFileSync(file)),signed=fs.readFileSync('evidence/production/31/signed25.log','utf8');
if(!followup)assert(signed.includes('Game SHA-256 '+game));
const rgb=css=>css.match(/[\d.]+/g).slice(0,3).map(Number);
const luma=color=>color.map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
  .reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
const pixel=(im,x,y)=>Array.from(im.data.subarray((y*im.width+x)*4,(y*im.width+x)*4+3));
const distance=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const hex=c=>'#'+c.map(n=>n.toString(16).padStart(2,'0')).join('');
const intervals=(a,dim)=>[Math.max(0,Math.floor(a[0])),Math.min(dim,Math.ceil(a[1]))];
function sample(on,off,area,ink,ring){
 const [x0,x1]=intervals([area.x,area.x+area.width],on.width),[y0,y1]=intervals([area.y,area.y+area.height],on.height);
 const ratios=[];let worst=Infinity,bg;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const a=pixel(on,x,y),b=pixel(off,x,y);
   if(distance(a,b)<10||ring&&distance(a,ink)>3)continue;
   const ratio=contrast(luma(ink),luma(b));
   ratios.push(ratio);
   if(ratio<worst){worst=ratio;bg=b}
 }
 ratios.sort((a,b)=>a-b);
 return {n:ratios.length,worst,bg,median:ratios[ratios.length>>1],low:ratios.filter(r=>r<3).length};
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce',
     deviceScaleFactor:1,viewport:{width:390,height:844}});
   p.setDefaultTimeout(4200);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
   await p.goto(pathToFileURL(file).href);
   console.log((followup?'Local HTML ':'Signed HTML ')+game+' · Chromium '+browser.version()+' · offline 390x844 DPR 1 · muted · reduced motion');
   await p.evaluate(raw=>{
     const stage=document.createElement('div');
     const root=document.getElementById('areaRoot');
     stage.style.cssText='position:fixed;inset:0;z-index:99';
     const split=Area.read(raw).encounter.map;
     window.startProof=(key='beacon')=>{
       if(!stage.isConnected){root.hidden=false;root.replaceChildren(stage)}
       const map=structuredClone(key==='split'?split:SquareDemo);
       if(key==='occluded'){
         map.floors[0].rows[2]='######';map.floors[0].links[0].hidden=true;
       }
       window.steps=[];
       SquareUI.mount(stage,{map,state:Square.create(map,1,'wizard'),save(next){steps.push(structuredClone(next));return true},close(){}});
     };
   },fs.readFileSync('examples/Split-Level.andnd','utf8'));
   const loc=s=>p.locator('.sq-root '+s),tac=s=>loc('[data-tac="'+s+'"]'),sq=s=>loc('[data-sq="'+s+'"]');
   const enter=async e=>{await e.focus();await e.press('Enter')};
   const screen=async()=>PNG.sync.read(await p.screenshot({animations:'disabled'}));
   async function reference(css){
     const sheet=await p.addStyleTag({content:css});
     try{return await screen()}finally{await sheet.evaluate(e=>e.remove())}
   }
   // Determine locations using actual glyphs in a pair of same-size screenshots.
   // The reference suppresses only text ink. It keeps backgrounds and geometry.
   let runs=0,miss=0,low=0;
   async function controls(name){
     const groups=await loc(':is(.sq-tools,.sq-actions,.t-header,.t-footer)').evaluateAll(roots=>{
       const out=[];
       for(const root of roots){
         const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
         let n;
         while(n=walker.nextNode()){
           if(!n.textContent.trim()||n.parentElement.closest('svg,[hidden],[inert],button:disabled'))continue;
           const range=document.createRange();range.selectNodeContents(n);
           const rects=Array.from(range.getClientRects()).filter(r=>r.width&&r.height);
           if(!rects.length)continue;
           const style=getComputedStyle(n.parentElement);
           out.push({name:n.textContent.trim(),ink:style.color,rects:rects.map(r=>r.toJSON())});
         }
       }
       return out;
     });
     const on=await screen(),off=await reference('.sq-root :is(.sq-tools,.sq-actions,.t-header,.t-footer) *,.sq-root :is(.sq-tools,.sq-actions,.t-header,.t-footer){-webkit-text-fill-color:transparent!important;text-shadow:none!important}');
     const seen=[];
     for(const g of groups){
       const ink=rgb(g.ink),parts=g.rects.map(r=>sample(on,off,r,ink,false)).filter(a=>a.n);
       if(!parts.length){miss++;console.log('NO INK '+name+' · '+g.name);continue}
       const a=parts.sort((x,y)=>x.worst-y.worst)[0];
       seen.push({worst:a.worst,label:g.name+' '+hex(ink)+' / '+hex(a.bg)+' = '+a.worst.toFixed(2)});
     }
     assert(seen.length);
     const below=seen.filter(s=>s.worst<4.5);runs+=seen.length;low+=below.length;
     console.log('TEXT '+name+' · '+seen.length+' runs · minimum '+seen.sort((a,b)=>a.worst-b.worst)[0].label+' · below 4.5 = '+below.length);
     for(const s of below)console.log('CHECK '+s.label);
   }
   let focusGaps=0;
   async function ring(name,node,kind){
     await p.keyboard.press('Tab');await node.focus();await node.scrollIntoViewIfNeeded();
     const info=await node.evaluate((e,kind)=>{
       const s=getComputedStyle(e);return {focused:e.matches(':focus-visible'),ink:kind==='tile'?s.stroke:s.outlineColor,box:e.getBoundingClientRect().toJSON()};
     },kind);
     assert(info.focused,name);
     const on=await screen(),property=kind==='tile'?'stroke':'outline-color';
     const previous=await node.evaluate((e,k)=>{
       const old=e.style.getPropertyValue(k);e.style.setProperty(k,'transparent','important');return old;
     },property);
     const off=await screen();
     await node.evaluate((e,[k,old])=>e.style.setProperty(k,old),[property,previous]);
     const b=info.box,fg=rgb(info.ink),s=sample(on,off,{x:b.x-4,y:b.y-4,width:b.width+8,height:b.height+8},fg,true);
     assert(s.n>8,name+' insufficient full-ink coverage');
     if(s.low)focusGaps++;
     console.log('FOCUS '+name+' · '+hex(fg)+' / '+hex(s.bg)+' · minimum '+s.worst.toFixed(2)+' · median '+s.median.toFixed(2)+' · pixels below 3 = '+s.low+'/'+s.n);
   }
   await p.evaluate(()=>AreaUI.boot(true));
   await ring('reader Options',p.locator('#areaLibraryMenu'),'button');
   await ring('reader adventure',p.locator('.ar-pane').first(),'button');
   if(process.argv.includes('--reader-only')){assert.deepEqual(errors,[]);return}
   await p.evaluate(()=>startProof());
   await controls('Beacon Watch');
   await ring('Menu',sq('menu'),'button');
   await ring('active leader',sq('lead-hero'),'button');
   await ring('Face the wolf',sq('engage'),'button');
   await ring('door',loc('.b3-opening').first(),'tile');
   await ring('quay square 0,5',loc('.sq-cell[data-q="0"][data-r="5"]'),'tile');
   async function crossing(method,id,floor){
     const button=sq('go-'+id),label=await button.innerText();
     const opening=loc('.b3-opening[aria-label="'+label+'"]');assert.equal(await opening.count(),1);
     if(method==='keyboard')await enter(opening);
     else if(method==='label')await button.tap();
     else{
       const [x,y]=await p.evaluate(id=>{
         const sf=SquareUI.current.surface,t=sf.targets.find(t=>t.id===id),pt=sf.cam.xy(t,t.height*.5);
         const b=document.querySelector('.sq-board canvas').getBoundingClientRect();
         return [b.left+pt.x,b.top+pt.y];
       },id);await p.touchscreen.tap(x,y);
     }
     await p.waitForFunction(dest=>SquareUI.current.state.floor===dest&&!SquareUI.current.state.walk,floor);
     if(method==='keyboard')assert.equal(await p.evaluate(()=>document.activeElement.classList.contains('sq-cell')),true);
   }
   let comparison;
   for(const method of ['keyboard','model','label']){
     await p.evaluate(()=>startProof());
     await crossing(method,'enter','room');
     if(method==='keyboard')await ring('room square 2,1',loc('.sq-cell[data-q="2"][data-r="1"]'),'tile');
     await crossing(method,'leave','yard');
     const states=await p.evaluate(()=>steps);
     // The return starts on the threshold and commits without a walk.
     assert.deepEqual(states.filter((s,i)=>s.floor!==(states[i-1]?.floor||'yard')).map(s=>s.floor),['room','yard']);
     assert.equal(states.filter(s=>s.history.at(-1).kind==='passage').length,2);
     if(comparison)assert.deepEqual(states,comparison);else comparison=states;
     console.log('DOOR '+method+' · '+states.map(s=>s.history.at(-1).kind+'@'+s.floor).join(' ')+' · full state trace '+digest(JSON.stringify(states)));
   }
   await p.evaluate(()=>startProof('occluded'));
   const ax=await loc('.sq-tools').locator('..').ariaSnapshot();
   assert(!/wolf|watch room/i.test(ax));
   assert.equal(await loc('[data-unit=guardian]').count(),0);
   assert.equal(await sq('go-enter').count(),0);
   console.log('VISIBILITY Unseen opponent and hidden door absent from controls and accessibility snapshot.');
   await p.evaluate(()=>startProof('split'));
   await enter(sq('engage'));await enter(tac('end'));
   await controls('sentinel turn controls');await ring('End turn',tac('end'),'button');
   await ring('current actor',loc('.t-track [aria-current=true]'),'button');
   await ring('Spells',tac('spells'),'button');
   await enter(tac('spells'));
   const book=id=>loc('[data-do="'+id+'"]');
   await ring('spell header',book('exit'),'button');
   await ring('spell list sort',book('sort'),'button');
   await enter(book('sort'));
   await ring('selected sort',loc('[data-do=order][aria-pressed=true]'),'button');
   await enter(book('back').first());await enter(book('filter'));
   await ring('filter',book('choice').first(),'button');
   await enter(book('choice').first());await ring('selected filter',book('choice').first(),'button');
   await ring('Apply',book('apply'),'button');
   await ring('availability',loc('.book input'),'button');
   await enter(book('back').first());await enter(book('exit'));
   await ring('sentinel square 2,3',loc('.sq-cell[data-q="2"][data-r="3"]'),'tile');
   await enter(loc('.sq-cell[data-q="2"][data-r="3"]'));await controls('fall warning');
   assert.match(await loc('.t-risk').innerText(),/10 ft.*1d6.*prone/);
   await ring('Move',tac('confirm'),'button');
   await enter(tac('confirm'));await controls('Feather Fall decision');
   assert.equal(await tac('decline').evaluate(e=>e.matches(':focus-visible')),true);
   const decision=await loc('.t-live').innerText();assert.match(decision,/level 1 slot/i);
   assert.equal((decision.match(/slot/gi)||[]).length,1);
   await enter(tac('decline'));await controls('after drop');
   assert.match(await loc('.t-effects').innerText(),/prone/i);
   const tree=await loc('.t-layout').ariaSnapshot();
   for(const label of [/Active/,/Reachable/,/ft to move/,/Prone/i,/Your turn/])assert.match(tree,label);
   console.log('MONOCHROME TEXT Active, reachable, cost, prone, turn owner, 10-ft fall, 1d6 and slot cost available without sound or hue. One slot mention in live reaction.');
   console.log('TOTAL ordinary text runs '+runs+' · below 4.5 = '+low+' · unsampled = '+miss);
   console.log('TOTAL sampled focus controls with any pixels below 3 = '+focusGaps);
   if(followup)assert.equal(focusGaps+low+miss,0,'Check contrast and any unmeasured labels above');
   assert.deepEqual(errors,[]);assert.equal(game,digest(fs.readFileSync(file)));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
