// Offline disclosure and invalidation checks. Only public fixtures reach this page.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const {Square:S}=require('../campaign/game-runtime.cjs');
const {observation,project}=require('./house-map-tower.cjs');
const {tower}=require('./square-handoff.cjs');
const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
function pair(actor){
 const doc=tower(3);
 let state=S.create(doc,41,'wizard');
 if(actor==='ally')state=S.step(doc,state,{kind:'select',actorId:actor,revision:0});
 const a=observation(S.chart(doc,state),state),b=structuredClone(a);
 const other=actor==='hero'?'ally':'hero';
 b.actors[other].known.deck0.cells.push('8,5');
 b.actors[other].visits.push('sealed');
 b.actors[other].name='Unrelated traveler';
 b.levels.at(-1).name='Forbidden gallery';
 b.levels.at(-1).cells.push({q:33,r:5,wall:true});
 b.levels[0].cells.push({q:131,r:7,height:60});
 b.levels[0].links.push({q:0,r:0,kind:'door',id:'unobserved'});
 b.levels[0].links.find(e=>e.id==='concealed').kind='up';
 assert.notEqual(digest(a),digest(b));
 assert.throws(()=>project(a,other,state.revision));
 assert.throws(()=>project(a,actor,state.revision+1));
 b.actors[actor].revision++;
 assert.throws(()=>project(b,actor,state.revision));
 b.actors[actor].revision--;
 const packets=[a,b].map(f=>project(f,actor,state.revision));
 assert.deepEqual(...packets);
 assert(!/sealed|unobserved|concealed|annex|gallery|deck1|Unrelated/.test(JSON.stringify(packets)));
 return packets;
}
async function check(browser){
 const p=await browser.newPage({viewport:{width:320,height:568},offline:true,isMobile:true,hasTouch:true});
 const errors=[];
 p.on('request',()=>errors.push('external request'));p.on('pageerror',()=>errors.push('script'));
 const source=ext=>fs.readFileSync(path.join(__dirname,'../game/minimap.'+ext),'utf8');
 await p.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main style="width:145px"></main>');
 await p.addStyleTag({content:source('css')});await p.addScriptTag({content:source('js')});
 await p.evaluate(()=>{
   window.events=[];
   window.el=k=>document.querySelector('.cm-'+k);
   window.chart=ContextMap.mount(document.querySelector('main'),{onPassage:(id,rev)=>events.push([id,rev])});
   window.snapshot=packet=>{
     chart.update(packet);el('trigger').click();
     const targets=[...document.querySelectorAll('button:not([hidden])')].map(el=>{
       const {x,y,width,height}=el.getBoundingClientRect();
       return [el.textContent,el.getAttribute('aria-label'),x,y,width,height,el.disabled];
     });
     const main=el('root').innerText,preview=el('preview').toDataURL(),map=el('map').toDataURL();
     const bounds=el('trigger').getAttribute('aria-description');
     el('mode').click();
     const trail=el('routes').innerText;
     chart.back();chart.back();
     return {main,targets,preview,map,bounds,trail};
   };
 });
 const hero=pair('hero'),ally=pair('ally');
 const emitted=[];
 for(const pair of [hero,ally]){
   const fields=[];
   for(const packet of pair)fields.push(await p.evaluate(o=>snapshot(o),packet));
   assert.deepEqual(fields[0],fields[1]);emitted.push(digest(fields[0]));
   assert.match(fields[0].main,/Locked/);assert.doesNotMatch(fields[0].main,/Deck [23]|gallery|concealed|annex|unobserved/i);
   assert(!fields[0].targets.some(([s,label])=>/locked/i.test(s)||/locked/i.test(label)));
   console.log('PASS',pair[0].chart.active.name,'identical paired packets',...pair.map(digest));
   console.log('PASS identical paired labels, pixels and targets',...fields.map(digest));
 }
 assert.notEqual(...emitted);
 const passed=await p.evaluate(([h,a])=>{
   const must=ok=>{if(!ok)throw Error('Observation check')};
   const version=(packet,revision)=>({...packet,revision,chart:{...packet.chart,revision}});
   const steps=el=>el?.click();
   const reject=source=>{
     let refused=false;
     try{chart.update(source)}catch{refused=true}
     must(refused&&el('root').hidden&&!chart.expanded&&!el('pin')&&
       !el('trigger').hasAttribute('aria-description')&&el('preview').width===1&&el('map').width===1);
   };
   const hero=version(h,2);
   chart.update(hero);steps(el('trigger'));
   const stale=el('pin'),row=document.querySelector('button.cm-route');
   must(stale&&row);
   steps(document.querySelector('div.cm-route'));
   must(!events.length&&chart.expanded);
   reject({...hero,revision:3});
   reject(h);
   reject({...hero,trail:{visits:[],exits:[]}});
   chart.update(version(a,3));steps(el('trigger'));steps(stale);steps(row);
   must(!events.length&&chart.expanded&&!el('pin')&&!el('status').innerText.includes('Facing'));
   chart.back();
   const before=el('preview').toDataURL();
   chart.pose(3,1,0,45);chart.pose(2,0,0,10);
   must(before===el('preview').toDataURL());
   const filtered=version(h,4);
   const old=snapshot(filtered);
   const floor=filtered.chart.floors[0];
   for(const [i,flag] of [{secret:true},{hidden:true},{discovered:false},{visible:false},{disabled:true}].entries()){
     floor.cells.push({q:i+30,r:1,...flag});
     floor.links.push({id:'blind'+i,q:0,r:0,kind:'up',...flag});
     filtered.chart.floors.push({id:'masked'+i,name:'Masked',cells:[{q:1,r:2}],links:[],...flag});
   }
   floor.links[0].to='masked0';
   floor.links.push({id:'unknown',q:31,r:1,kind:'up'});
   must(JSON.stringify(snapshot(filtered))===JSON.stringify(old));
   for(const flag of [{passive:true},{available:false},{locked:true}]){
     const v=version(structuredClone(h),5);
     Object.assign(v.chart.floors[0].links[0],flag);
     chart.update(v);steps(el('trigger'));
     must(!el('pin')&&!document.querySelector('button.cm-route'));chart.back();
   }
   chart.update({revision:6,chart:null,trail:h.trail});steps(el('trigger'));
   must(el('chart').hidden&&el('mode').hidden&&el('preview').hidden&&el('visit')&&!el('pin'));
   chart.update(version(h,7));steps(el('trigger'));
   const prior=el('pin');
   chart.setMoving(true);steps(prior);steps(el('trigger'));
   must(!chart.expanded&&el('trigger').disabled&&!events.length);
   chart.setMoving(false);steps(el('trigger'));
   const pin=el('pin');
   steps(pin);steps(pin);
   chart.update(null);steps(pin);chart.destroy();
   return events;
 },[hero[0],ally[0]]);
 assert.deepEqual(passed,[['up0',7]]);assert.deepEqual(errors,[]);
 console.log('PASS two actors, three stale projection cases per actor, three cleared packets, five visibility flags, locked/passive/unavailable, movement interlock, Trail-only fallback, one explicit passage, zero network requests.');
 const doors=await p.evaluate(packet=>{
   const sent=[],main=document.querySelector('main');
   const map=ContextMap.mount(main,{onPassage:id=>sent.push(id)});
   packet.chart.floors[0].links=[
     {id:'east',q:0,r:1,kind:'door',label:'Open <b>east</b> door'},
     {id:'west',q:0,r:4,kind:'door',label:'Open west door'}
   ];
   map.update(packet);el('trigger').click();
   const rows=[...document.querySelectorAll('.cm-label')].map(e=>e.textContent);
   const markers=[...document.querySelectorAll('.cm-pin')].map(e=>e.getAttribute('aria-label'));
   if(main.querySelector('b'))throw Error('Unexpected markup');
   el('pin').click();el('trigger').click();document.querySelectorAll('button.cm-route')[1].click();
   packet.chart.floors[0].links[0].label='x'.repeat(257);
   let refused=false;
   try{map.update(packet)}catch{refused=el('root').hidden}
   map.destroy();return {rows,markers,sent,refused};
 },hero[0]);
 const names=['Open <b>east</b> door','Open west door'];
 assert.deepEqual(doors,{rows:names,markers:names,sent:['east','west'],refused:true});
 console.log('PASS distinct door labels on rows and pins, literal markup, exact choices, oversized label refused.');
 await p.evaluate(async packet=>{
   const main=document.querySelector('main'),host=document.createElement('section');
   host.style.height='390px';document.body.append(host);
   const must=v=>{if(!v)throw Error('Room interlock')};
   // Deterministic frames keep even the shortest approach interruptible.
   const callbacks=new Map();
   let serial=0,time=0;
   window.requestAnimationFrame=f=>{callbacks.set(++serial,f);return serial};
   window.cancelAnimationFrame=id=>callbacks.delete(id);
   const tick=()=>{const current=[...callbacks.values()];callbacks.clear();time+=500;current.forEach(f=>f(time))};
   const tile=document.createElement('canvas');
   tile.width=240;tile.height=260;
   const points=[[30,210],[75,210],[100,130],[120,74],[170,50]];
   const frame={width:240,height:260,actors:[0,1],views:[0,1].map(()=>({points,image:tile.toDataURL()})),
     portals:[{choice:'up0',point:3,at:2,available:true,steps:[{actor:0,point:2}],label:'Stairs up'},
       {choice:'bolted',point:4,at:null,available:false,label:'Door · Locked'}]};
   for(const still of [false,true]){
     const sent=[];
     let room;
     const map=ContextMap.mount(main,{onPassage:(choice,revision)=>{
       must(revision===packet.revision&&room.passage(choice));
     }});
     map.update(packet);
     const mount=async()=>{
       room=RoomView.mount(host,frame,id=>sent.push(id),{map,still});
       must(await room.ready);
     };
     await mount();
     const trigger=el('trigger');
     must(!room.passage('bolted')&&!room.passage('missing'));
     trigger.click();must(!room.passage('up0'));
     el('pin').click();tick();
     must(room.sample().busy&&trigger.disabled&&document.activeElement===room.stop);
     trigger.click();must(!map.expanded&&!room.passage('up0'));
     room.stop.click();tick();
     must(!room.sample().busy&&!sent.length&&!trigger.disabled&&document.activeElement===trigger);
     room.buttons.firstChild.focus();room.buttons.firstChild.click();
     must(trigger.disabled&&document.activeElement===room.stop);
     room.stop.click();
     must(document.activeElement===room.buttons.firstChild&&!trigger.disabled);
     trigger.click();document.querySelector('button.cm-route').click();
     must(trigger.disabled);const old=room;
     await mount();tick();tick();
     must(!sent.length&&!trigger.disabled&&!old.passage('up0'));
     trigger.click();document.querySelector('button.cm-route').click();tick();tick();
     must(trigger.disabled&&room.sample().done&&!room.passage('up0')&&sent.length===1&&sent[0]==='up0');
     room.dispose();must(!trigger.disabled);map.destroy();
   }
 },hero[0]);
 assert.deepEqual(errors,[]);
 console.log('PASS RoomView interlock, normal and reduced motion, pin and label use the same approach, Stop restores the opener, replacement cancels, completed route sends once.');
 await p.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--mute-audio']});
 try{await check(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1});
