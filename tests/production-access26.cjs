'use strict';
// Only disposable public play. Inspect Chromium's actual accessibility tree,
// keyboard focus and persisted board in the same disconnected profile.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const html=path.resolve(process.argv[2]||'ANDND-Play.html'),hash=x=>createHash('sha256').update(x).digest('hex');
const digest=hash(fs.readFileSync(html));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const gaps=[];
 try{
   const p=await browser.newPage({offline:true,hasTouch:true,isMobile:true,viewport:{width:360,height:780}});
   p.setDefaultTimeout(4900);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push('unexpected request')});
   await p.addInitScript(()=>{
     const get=crypto.getRandomValues.bind(crypto);
     crypto.getRandomValues=a=>a instanceof Uint32Array&&a.length===1?(a[0]=1832,a):get(a);
     window.framesSeen=[];
     new MutationObserver(()=>{
       const scene=typeof AreaUI==='undefined'?null:AreaUI.screen;
       if(!scene||!AreaUI.vault||framesSeen.some(f=>f.scene===scene))return;
       const r=document.querySelector('#areaRoot');
       if(!r||r.hidden)return;
       const d=AreaUI.vault.data;
       framesSeen.push({scene,large:r.classList.contains('ar-large'),still:r.classList.contains('ar-still'),muted:d.muted});
     }).observe(document,{subtree:true,childList:true});
   });
   const cdp=await p.context().newCDPSession(p);
   await cdp.send('Accessibility.enable');
   const check=(ok,why)=>{if(!ok){gaps.push(why);console.log('GAP '+why)}};
   const loc=s=>p.locator(s),tac=id=>'[data-tac="'+id+'"]',book=id=>'[data-do="'+id+'"]';
   const enter=async(...sels)=>{for(const s of sels){const e=loc(s).first();await e.focus();await e.press('Enter');assert.deepEqual(errors,[])}};
   const back=()=>p.evaluate(()=>window.briarBack());
   const focus=async(label,expected)=>{
     const f=await p.evaluate(()=>{
       let e=document.activeElement;
       while(e?.shadowRoot?.activeElement)e=e.shadowRoot.activeElement;
       const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
       const shown=b.width>0&&b.height>0&&x>=0&&y>=0&&x<innerWidth&&y<innerHeight;
       const hit=shown&&(e instanceof SVGElement||e.contains(e.getRootNode().elementFromPoint(x,y)));
       return {key:e.id||e.dataset.sq||e.dataset.do||e.dataset.tac||e.localName,shown,hit};
     });
     console.log('FOCUS '+label+' → '+f.key+' · in view '+f.shown+' · reachable '+f.hit);
     check(f.key!=='body'&&(!expected||f.key===expected)&&f.shown&&f.hit,label+' expected '+(expected||'visible focus')+' got '+f.key);
   };
   let controls=0,disabled=0;
   async function ax(label){
     // Resolve exposed AX controls back to their DOM nodes to compare
     // disabled state and disambiguate the map/label pair by context.
     const {nodes}=await cdp.send('Accessibility.getFullAXTree');
     const tree=nodes.filter(n=>!n.ignored),roles=['button','checkbox','textbox','radio','DisclosureTriangle','combobox','switch'];
     const rows=tree.filter(n=>roles.includes(n.role.value)&&n.backendDOMNodeId);
     const names=new Set(),groups=new Map(),unique=[];
     let dis=0,rawDuplicates=0;
     const mapped=await Promise.all(rows.map(async n=>{
       const {object}=await cdp.send('DOM.resolveNode',{backendNodeId:n.backendDOMNodeId,objectGroup:'audit'});
       const {result}=await cdp.send('Runtime.callFunctionOn',{objectId:object.objectId,returnByValue:true,functionDeclaration:`function(){
         return {disabled:this.matches(':disabled,[aria-disabled=true]'),inert:!!this.closest('[hidden],[inert]'),
           group:this.closest('fieldset')?.querySelector('legend')?.textContent||(this.closest('svg.t-board')?'map':'controls')};
       }`});
       return {n,dom:result.value};
     }));
     await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'audit'});
     for(const {n,dom} of mapped){
       const name=n.name?.value?.replace(/\s+/g,' ').trim()||'';
       const off=!!n.properties?.find(o=>o.name==='disabled')?.value.value;
       check(name&&dom&&!dom.inert&&off===dom.disabled,label+' name or state '+JSON.stringify([name,off,dom]));
       if(names.has(name))rawDuplicates++;
       names.add(name);const key=dom.group+' '+name;
       check(!groups.has(key),label+' repeat in one group '+key);
       groups.set(key,true);
       if(off)dis++;
       if(dom.group!=='map')unique.push((off?'unavailable ':'')+name);
     }
     assert(rows.length);
     const dialogs=tree.filter(n=>n.role.value==='dialog').map(n=>n.name?.value);
     check(dialogs.length<=1&&dialogs.every(Boolean),label+' ambiguous dialog');
     console.log('AX '+label+' · controls '+rows.length+' · unavailable '+dis+' · cross-group repeats '+rawDuplicates+
       (dialogs.length?' · dialog '+dialogs.join(', '):'')+' · '+unique.join(' | '));
     controls+=rows.length;disabled+=dis;
   }
   const slots=()=>p.evaluate(()=>AreaUI.vault.data.slots);
   const state=()=>p.evaluate(()=>AreaUI.vault.current.board);
   const screen=key=>p.waitForFunction(k=>AreaUI.screen===k,key);
   const flags=async(expected)=>{
     const d=await p.evaluate(()=>{
       const v=AreaUI.vault.data,r=document.querySelector('#areaRoot');
       return [v.large,v.still,v.muted,r.classList.contains('ar-large'),r.classList.contains('ar-still')];
     });
     assert.deepEqual(d,[...expected,expected[0],expected[1]]);
   };
   console.log('Offline HTML '+digest+' · Chromium '+browser.version()+' · 360×780 · public seed 1832');
   await p.goto(pathToFileURL(html).href);
   await loc('#opening').waitFor({state:'hidden'});
   if(!await loc('#areaLibraryMenu').isVisible())await p.evaluate(()=>AreaUI.boot(true));
   await ax('shelf');await flags([false,false,true]);
   await enter('#floodgate');await screen('read');await ax('Floodgate');
   await enter('#areaMenu','#areaHome','#beacon');await screen('board');
   await enter('[data-sq=menu]','.sq-layer [data-sq=exit]','#areaMenu','#areaHome');await screen('shelf');
   const initial=await slots();assert.equal(initial.length,2);
   await enter('#areaLibraryMenu');await ax('options');
   const options=[['areaLarge',[true,false,true]],['areaStill',[true,true,true]],['areaSound',[true,true,false]],['areaSound',[true,true,true]]];
   for(const [id,expected] of options){
     await enter('#'+id);await flags(expected);await focus('toggle '+id,id);
     const pressed=await p.evaluate(()=>['areaLarge','areaStill','areaSound'].map(k=>document.getElementById(k).getAttribute('aria-pressed')==='true'));
     assert.deepEqual(pressed,[expected[0],expected[1],!expected[2]]);
     assert.deepEqual(await slots(),initial);
   }
   await back();await focus('options Back','areaLibraryMenu');
   await p.reload();await screen('shelf');await flags([true,true,true]);assert.deepEqual(await slots(),initial);
   await enter('#resume-0');await screen('read');await flags([true,true,true]);
   await enter('#areaMenu','#areaHome','#resume-1');await screen('board');await flags([true,true,true]);
   assert.deepEqual(await slots(),initial);
   console.log('PREF Two full saves identical through four one-option changes, reload and switching. First DOM observations '+JSON.stringify(await p.evaluate(()=>framesSeen)));
   await ax('Beacon board');await enter('[data-sq=menu]');await ax('map menu');await back();await focus('map Back','menu');
   await enter('[data-sq=engage]');await loc(tac('spells')).waitFor();
   await ax('combat');await focus('combat entry');await flags([true,true,true]);
   await enter(tac('items'));await ax('items');await back();await focus('items Back','items');
   await enter(tac('spells'));await ax('spell list');await focus('spell entry','toggle');
   await enter(book('filter'));await ax('filters');await back();await focus('filter Back','filter');
   await enter('[data-do=spell][data-id=magic-missile]');await ax('spell choice');await focus('spell detail','back');
   await enter(book('cast'));await ax('choose target');await focus('choose target','tile');
   await enter('.t-field .sq-cell[data-unit=guardian]');await ax('confirm');await focus('before restart','cancel');
   const saved=await state();assert(saved.battle.aim);
   const announcement=await loc('.t-live').innerText();
   console.log('AX decision · '+announcement);
   check((announcement.match(/Lv 1/g)||[]).length===1,'cost count');
   await p.reload();await screen('board');await loc(tac('confirm')).waitFor();
   assert.deepEqual(await state(),saved);await flags([true,true,true]);
   await focus('restored decision','cancel');
   assert.equal(await loc('.t-live').innerText(),announcement);
   await enter(tac('cancel'));await focus('cancel after restart','spells');
   const after=await state();
   assert.deepEqual(after.battle.units,saved.battle.units);
   assert.deepEqual(after.battle.rolls,saved.battle.rolls);
   if(process.argv.includes('--move-restart')){
     await enter(tac('move'));await focus('move caller','tile');
     await enter('.t-field .sq-cell[aria-label*="· 5 ft to move"]');
     const movement=await state();
     await p.reload();await screen('board');await loc(tac('confirm')).waitFor();
     await focus('restored move','cancel');assert.deepEqual(await state(),movement);
     await enter(tac('cancel'));await focus('move cancel after restart','move');
     const stopped=await state();
     assert.deepEqual(stopped.battle.units,after.battle.units);
     assert.deepEqual(stopped.battle.rolls,after.battle.rolls);
     await p.reload();await screen('board');await loc(tac('spells')).waitFor();
     await focus('resume ordinary decision','spells');assert.deepEqual(await state(),stopped);
   }
   assert.deepEqual((await slots())[0],initial[0]);assert.deepEqual(errors,[]);
   console.log('RECOVERY Same pending decision, cost, HP, slots, positions and rolls. Cancel spent nothing. First DOM observation '+JSON.stringify(await p.evaluate(()=>framesSeen)));
   console.log('TOTAL '+controls+' control observations · '+disabled+' unavailable · '+gaps.length+' gaps · no page errors or external requests.');
   assert.deepEqual(gaps,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
