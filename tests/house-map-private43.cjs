// The caller owns admission and the committed head. This test accepts only
// already filtered phone packets, in memory. No URLs, screenshots, traces,
// real writers, storage fixtures or raw browser diagnostics are exported.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual}=require('node:util');
const ok=value=>{if(!value)throw Error('Rejected map observation')};
const fields=(o,keys)=>ok(o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).every(k=>keys.includes(k)));
const text=v=>typeof v==='string'&&v.trim().length&&v.length<=256;
const id=v=>text(v)||Number.isSafeInteger(v);
function validate(packet,target){
 fields(packet,['revision','chart','trail']);
 const {revision,chart,trail}=packet;
 ok(Number.isSafeInteger(revision)&&revision>=0&&id(target));
 fields(chart,['revision','floor','active','floors']);
 ok(chart.revision===revision&&id(chart.floor)&&Array.isArray(chart.floors));
 const point=c=>ok(Number.isSafeInteger(c.q)&&Number.isSafeInteger(c.r));
 const a=chart.active;
 fields(a,['name','q','r','facing']);point(a);
 ok(text(a.name)&&(a.facing==null||Number.isFinite(a.facing)));
 let result;
 for(const f of chart.floors){
   fields(f,['id','name','cells','links']);
   ok(id(f.id)&&text(f.name)&&f.cells.length&&Array.isArray(f.cells)&&Array.isArray(f.links));
   for(const cell of f.cells){
     fields(cell,['q','r','height','wall']);point(cell);
     ok((cell.height===undefined||Number.isFinite(cell.height))&&
       (cell.wall===undefined||typeof cell.wall==='boolean'));
   }
   for(const link of f.links){
     fields(link,['id','kind','q','r','to','locked','passive','available','label']);point(link);
     ok(link.label==null||text(link.label));
     ok(id(link.id)&&['door','up','down'].includes(link.kind));
     for(const key of ['locked','passive','available'])ok(link[key]===undefined||typeof link[key]==='boolean');
     if(link.to!==undefined)ok(chart.floors.some(row=>row.id===link.to));
     ok(f.cells.some(c=>c.q===link.q&&c.r===link.r&&!c.wall));
     if(f.id===chart.floor&&link.id===target){
       ok(!result&&!link.locked&&!link.passive&&link.available!==false);
       result=link.kind;
     }
   }
 }
 ok(result==='up'||result==='down'||result==='door');
 fields(trail,['visits','exits','byFloor']);
 const strings=v=>ok(Array.isArray(v)&&Array.from(v).every(text));
 strings(trail.visits);strings(trail.exits);
 if(trail.byFloor!==undefined){
   fields(trail.byFloor,['here','other']);
   strings(trail.byFloor.here);strings(trail.byFloor.other);
 }
 return result;
}
// Executed in a blank, offline incognito context. All comparisons involving
// displayed names or callback identities stay inside the same page.
function harness(){
 const root=document.querySelector('#session-map'),stop=document.querySelector('#stop');
 const el=s=>root.querySelector('.cm-'+s);
 const all=s=>[...root.querySelectorAll('.cm-'+s)];
 const verify=value=>{if(!value)throw Error('Map invariant')};
 let map,current,expected,count=0,permitted=false,invalid=false;
 const retired=[];
 const close=()=>{verify(map.back()&&!map.expanded&&document.activeElement===el('trigger'))};
 function reset(){
   if(map)map.destroy();
   map=ContextMap.mount(root,{onPassage:(id,revision)=>{
     if(!permitted||id!==expected||revision!==current.revision||map.expanded)invalid=true;
     permitted=false;count++;
   }});
 }
 function idle(){verify(count===0&&!invalid&&!permitted)}
 function retire(){retired.push(...all('pin'),...all('route').filter(e=>e.tagName==='BUTTON'))}
 function stale(){
   for(const node of retired){verify(!node.isConnected);node.click()}
   retired.length=0;
 }
 function empty(){
   verify(!map.expanded&&el('root').hidden&&!el('pin')&&!el('route')&&!el('tab'));
   verify(!el('title').textContent&&!el('status').textContent&&!el('name').textContent);
   verify(!el('trigger').hasAttribute('aria-label')&&!el('trigger').hasAttribute('aria-description'));
   verify(el('map').width===1&&el('preview').width===1);
   stale();idle();
 }
 function seen(canvas){
   const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
   let mint=0;
   for(let i=0;i<pixels.length;i+=4){
     if(pixels[i]>=105&&pixels[i]<135&&pixels[i+1]>=239&&pixels[i+2]>=197&&pixels[i+2]<226&&pixels[i+3]>=245)mint++;
   }
   return mint>5;
 }
 function compact(){
   const c=current.chart,here=c.floors.find(f=>f.id===c.floor),trigger=el('trigger');
   verify(!map.expanded&&!trigger.disabled&&!el('root').hidden&&el('title').textContent===here.name);
   const aria=trigger.getAttribute('aria-label');
   verify(aria.includes(c.active.name)&&aria.includes(here.name)&&
     trigger.getAttribute('aria-description')==='Square '+c.active.q+', '+c.active.r);
   verify(!!aria.includes('Facing ')===(c.active.facing!=null));
   const b=trigger.getBoundingClientRect();
   verify(b.width>=44&&b.height>=44&&b.left>=0&&b.right<=innerWidth&&seen(el('preview')));
 }
 function expanded(){
   const c=current.chart,here=c.floors.find(f=>f.id===c.floor);
   verify(map.expanded&&el('name').textContent===here.name&&seen(el('map')));
   verify(el('status').textContent.startsWith(c.active.name)&&el('position').textContent===el('trigger').getAttribute('aria-description'));
   verify(!el('mode').hidden&&el('mode').textContent==='Trail');
   verify(all('tab').length===c.floors.length&&all('tab').every((t,i)=>t.textContent===c.floors[i].name));
   const routes=all('route'),available=here.links.filter(e=>!e.locked&&!e.passive&&e.available!==false);
   verify(routes.length===here.links.length&&routes.every((n,i)=>{
     const link=here.links[i];
     return (n.tagName==='BUTTON')===available.includes(link)&&
       (!link.label||n.querySelector('.cm-label').textContent===link.label+(link.locked?' · Locked':''));
   }));
   verify(el('sheet').scrollWidth<=el('sheet').clientWidth+1);
   for(const button of el('sheet').querySelectorAll('button')){
     const b=button.getBoundingClientRect();
     if(button.closest('[hidden]'))continue;
     verify(b.width>=44&&b.height>=44&&button.scrollWidth<=button.clientWidth+1);
   }
   const index=here.links.findIndex(e=>e.id===expected);
   verify(index>=0&&routes[index].tagName==='BUTTON');
   const label=routes[index].querySelector('.cm-label').textContent;
   const pins=all('pin'),match=pins.map((e,i)=>e.getAttribute('aria-label')===label?i:-1).filter(i=>i>=0);
   const pin=pins.length===available.length?available.findIndex(e=>e.id===expected):
     match.length===1&&routes.filter(n=>n.querySelector('.cm-label').textContent===label).length===1?match[0]:-1;
   if(pin>=0)verify(match.includes(pin));
   return {pin,index};
 }
 function load({packet,choice}){
   current=packet;expected=choice;map.update(current);compact();idle();
 }
 function open(){
   el('trigger').click();verify(document.activeElement===el('close'));return expanded();
 }
 window.mapCase={
   start(values){count=0;reset();load(values)},
   inspect(){
     const indexes=expanded();
     verify(document.activeElement===el('close'));
     let passive=0;
     for(const tab of all('tab')){
       if(tab.hasAttribute('aria-current'))continue;
       tab.click();
       verify(!el('pin')&&!root.querySelector('button.cm-route')&&!seen(el('map')));
       verify(el('name').textContent===tab.textContent);passive++;
     }
     all('tab').find(t=>t.hasAttribute('aria-current')).click();expanded();idle();
     return {...indexes,passive};
   },
   trail(){
     const trail=current.trail;
     verify(map.expanded&&el('chart').hidden&&!el('pin')&&!root.querySelector('button.cm-route'));
     verify(all('visit').length===trail.visits.length&&all('visit').every((e,i)=>e.firstChild.textContent===trail.visits[i]));
     verify(all('exit').length===trail.exits.length&&all('exit').every((e,i)=>e.textContent===trail.exits[i]));
     verify(map.back()&&document.activeElement===el('mode'));expanded();close();idle();
   },
   interlock(){
     open();retire();map.setMoving(true);stale();el('trigger').click();
     verify(!map.expanded&&el('trigger').disabled);idle();
     stop.hidden=false;stop.focus();
     stop.onclick=()=>{map.setMoving(false);stop.hidden=true;el('trigger').focus()};
   },
   clear(){
     compact();verify(document.activeElement===el('trigger'));
     open();retire();map.update(null);empty();
     map.update({revision:current.revision,chart:null,trail:current.trail});
     el('trigger').click();
     verify(el('preview').hidden&&el('chart').hidden&&el('visit')&&!el('pin')&&!root.querySelector('button.cm-route'));
     close();map.update(current);open();retire();
     let rejected=false;
     try{map.update({...current,revision:current.revision+1})}catch{rejected=true}
     verify(rejected);empty();
     const revision=current.revision-1;
     if(revision>=0){
       map.update(current);open();retire();rejected=false;
       try{map.update({...current,revision,chart:{...current.chart,revision}})}catch{rejected=true}
       verify(rejected);empty();
     }
     map.update(current);open();retire();
     reset();verify(el('root').hidden);map.update(current);open();stale();close();idle();
   },
   switchTo(values){
     open();retire();map.update(null);load(values);open();stale();close();idle();
   },
   arm(){
     const target=expanded();
     idle();retire();permitted=true;return target;
   },
   finish(){
     stale();
     verify(!permitted&&!invalid&&count===1&&!map.expanded&&document.activeElement===el('trigger'));
     map.destroy();verify(!root.childElementCount);
   },
   discard(){idle();map.destroy();verify(!root.childElementCount)}
 };
}

async function run(pairs,{doorPairs=0}={}){
 let browser,stage='inputs';
 const counts={pairs:0,viewports:2,pages:0,retired:0,switches:0,previousFloors:0,trail:0,
   stops:0,combatClears:0,restores:0,pins:0,labels:0,actions:0};
 const fail=()=>Error('Phone map check held at '+stage);
 try{
   ok(Array.isArray(pairs)&&pairs.length>0);
   let doors=0;
   for(const pair of pairs){
     fields(pair,['out','back','restored','outId','backId']);
     const outward=validate(pair.out,pair.outId),back=validate(pair.back,pair.backId);
     if(outward==='door'){
       ok(back==='door'&&pair.out.chart.floor===pair.back.chart.floor);
       doors++;
     }else ok(back!=='door'&&outward!==back);
     ok(isDeepStrictEqual(pair.back,pair.restored));
   }
   ok(doors===doorPairs);
   counts.pairs=pairs.length;
   stage='offline browser';
   ok(!process.env.PWDEBUG&&!/(?:pw:|\*)/.test(process.env.DEBUG||''));
   const {chromium}=require('playwright');
   const read=n=>fs.readFileSync(path.join(__dirname,'../game',n),'utf8');
   const js=read('minimap.js'),css=read('campaign.css')+'\n'+read('minimap.css');
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--disable-background-networking','--disable-crash-reporter','--disable-breakpad',
       '--disable-application-cache','--disable-gpu-shader-disk-cache','--disk-cache-size=0','--mute-audio']});
   for(const [width,height] of [[320,568],[390,844]]){
     const page=async()=>{
       stage='fresh context';
       const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
         serviceWorkers:'block',offline:true,reducedMotion:width===390?'reduce':'no-preference'});
       p.setDefaultTimeout(4000);
       let errors=0;
       p.on('request',()=>errors++);p.on('pageerror',()=>errors++);p.on('console',m=>{if(m.type()==='error')errors++});
       await p.route('**/*',route=>route.abort());
       await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">'+
         '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+
         '<div id="areaRoot" class="'+(width===390?'ar-large':'')+'"><main class="ar-page"><div class="ar-inner">'+
         '<div id="session-map"></div><button type="button" id="stop" hidden>Stop</button></div></main></div>');
       await p.addStyleTag({content:css});await p.addScriptTag({content:js});await p.evaluate(harness);
       counts.pages++;
       return {p,done:async()=>{await p.close();ok(!errors)}};
     };
     const inspect=async(p,packet,choice)=>{
       stage='compact and expanded';
       await p.evaluate(v=>mapCase.start(v),{packet,choice});
       await p.locator('.cm-trigger').tap();
       const {passive}=await p.evaluate(()=>mapCase.inspect());counts.previousFloors+=passive;
       stage='text trail';await p.locator('.cm-mode').tap();await p.evaluate(()=>mapCase.trail());counts.trail++;
       stage='movement lock';await p.evaluate(()=>mapCase.interlock());await p.locator('#stop').tap();counts.stops++;
       stage='retired views';await p.evaluate(()=>mapCase.clear());counts.combatClears++;counts.retired++;
     };
     const submit=async(p,usePin)=>{
       stage='passage';
       await p.locator('.cm-trigger').tap();
       const {pin,index}=await p.evaluate(()=>mapCase.arm());
       if(usePin&&pin!==-1){await p.locator('.cm-pin').nth(pin).tap();counts.pins++}
       else{await p.locator('.cm-route').nth(index).tap();counts.labels++}
       await p.evaluate(()=>mapCase.finish());counts.actions++;
     };
     for(const pair of pairs){
       const {out,back,restored,outId,backId}=pair;
       const {p,done}=await page();
       await inspect(p,out,outId);
       const other=pairs.find(x=>x.out.chart.active.name!==out.chart.active.name);
       if(other){
         stage='actor switch';
         for(const x of [other,pair]){
           await p.evaluate(v=>mapCase.switchTo(v),{packet:x.out,choice:x.outId});counts.switches++;
         }
       }
       await submit(p,width===320);
       await inspect(p,back,backId);
       await p.evaluate(()=>mapCase.discard());await done();
       const cold=await page();
       await inspect(cold.p,restored,backId);counts.restores++;
       await submit(cold.p,width===390);await cold.done();
     }
   }
   ok(counts.actions===pairs.length*4);
   return counts;
 }catch{throw fail()}
 finally{if(browser)try{await browser.close()}catch{throw Error('Phone map cleanup failed')}}
}

module.exports={run};

// Direct execution has exactly one input, the public tower. No paths, stdin,
// host visits, source files outside the public client or command recordings.
if(require.main===module){
 (async()=>{
   ok(process.argv.length===3&&process.argv[2]==='--public');
   const {tower}=require('./square-handoff.cjs');
   const {observation,project}=require('./house-map-tower.cjs');
   const {Square:S}=require('../campaign/game-runtime.cjs');
   const doc=tower(3);
   let s=S.create(doc,41,'wizard');
   const packet=(map,state)=>project(observation(S.chart(map,state),state),state.selected,state.revision);
   const act=c=>{s=S.step(doc,s,{...c,revision:s.revision})};
   const pairs=[];
   for(const [outId,backId] of [['up0','down1'],['down1','up0']]){
     if(pairs.length)act({kind:'select',actorId:'ally'});
     const out=packet(doc,s);act({kind:'passage',id:outId});if(s.walk)act({kind:'finish'});
     const back=packet(doc,s),cold=tower(3),restored=packet(cold,S.validate(cold,structuredClone(s)));
     pairs.push({out,back,restored,outId,backId});
   }
   const report=await run(pairs);
   ok(report.switches===8&&report.pins===4&&report.labels===4);
   console.log('PASS public tower, offline map phone runner',JSON.stringify(report));
 })().catch(error=>{
   const where=/^Phone map check held at [a-z ]+$/.test(error.message)?error.message:'Public phone harness failed';
   console.error(where);process.exitCode=1;
 });
}
