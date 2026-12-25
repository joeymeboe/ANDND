// Use a new, mode-0700 directory under /tmp as AREA_TRANSFER_DIR for both emulator profiles.
// Run after the native installer on the first, with AREA_TEST=upgrade.
// On a second clean profile run AREA_TEST=fresh, then AREA_TEST=recover.
// node tests/android-area-play.cjs emulator-#### OLD.apk NEW.apk --fresh
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const [serial]=process.argv.slice(2);
const {guard,launch,dismissTutorial,read,wait,rpc,shot,tap,touch,stop,slots,runFixture}=require('./android-controls.cjs');
const {native,docTap,userFiles,saves,prefs,hash,shell,adb,buttons,tree,center,findDoc}=require('./android-area.cjs');
const screen=name=>wait('AreaUI.screen==='+JSON.stringify(name));
const current=()=>read('AreaUI.vault.current');
const selection=()=>read('AreaUI.vault.data');
const action=async verb=>{
 const id=await read(`(()=>{const b=AreaUI.vault.current;return AreaPlay.options(b.area,b.play).findIndex(o=>o.verb===${JSON.stringify(verb)})})()`);
 assert(id>=0,verb);await tap('choice-'+id);
};
const type=async (id,text)=>{
 await read(`(()=>{const e=document.getElementById("${id}");e.focus();e.value=${JSON.stringify(text)};e.dispatchEvent(new Event('input',{bubbles:true}));e.blur();return true})()`);
};
async function restored(label,expected){
 const bytes=await saves(),bell=await slots(),state=await selection();
 await stop();await screen(expected);
 assert.deepEqual(await saves(),bytes);
 assert.deepEqual(await slots(),bell);
 assert.deepEqual(await selection(),state);
 console.log('PASS',label,'resume, both area generations unchanged',...bytes.map(hash));
}

async function play(){
 await screen('shelf');await shot('shelf');
 const initial=await slots();
 const visible=await rpc('Accessibility.getFullAXTree',{});
 const labels=visible.nodes.filter(n=>!n.ignored&&n.role.value==='button').map(n=>n.name.value);
 assert(labels.some(t=>t.includes('The Last Ferry')));
 assert(!labels.some(t=>/Begin quest|Mara|Hero name|Choose a hero|Meet Nell/.test(t)));
 await tap('ferry');await screen('read');await shot('ferry');
 await action('take');assert.equal((await current()).play.owners['item.token'],'hero');
 await restored('token pickup','read');
 await action('show');assert.deepEqual((await current()).play.known,{hero:['fact.signal'],ally:[]});
 await tap('actor-ally');await tap('areaJournal');
 assert(!await read('/Ring twice|both short/.test(document.getElementById("areaRoot").innerText)'));
 const journal=await rpc('Accessibility.getFullAXTree',{});
 assert(!journal.nodes.some(n=>!n.ignored&&/Ring twice|both short/.test(n.name?.value)));
 await tap('areaBack');await tap('actor-hero');
 await action('go');await restored('private lesson and ascent','read');
 await action('ring');await tap('ringShort');await tap('ringShort');await tap('ringSend');
 assert.equal((await current()).play.ending,'event.ring');
 await shot('arrival');
 await restored('arrival','read');
 await tap('areaNew');await tap('areaFresh');
 await tap('areaAdvance');await tap('timeAll');
 assert.equal((await current()).play.ending,'event.divert');
 await restored('tide diversion','read');
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
 assert.deepEqual(await slots(),initial);
 console.log('PASS actor switch, hidden text and accessibility isolation, independent plays, two endings and Bell Lane preservation');
}

async function writeBackup(folder){
 const bell=await slots(),before=await selection();
 await tap('ferry');await tap('areaMenu');await tap('areaNew');await tap('areaFresh');
 await action('take');await action('show');await tap('areaAsk');
 await type('areaText','I promise Tess I will return.');
 await wait('AreaUI.vault.current.draft.length>5');
 await restored('DM draft','ask');
 await tap('sendDM');await screen('read');await restored('pending promise','read');
 await action('confirm');assert.equal((await current()).play.memory.length,1);
 // Drive a longer history through the real command serializer in short batches.
 for(let span=0;span<12;span++){
   assert(await read(`(()=>{
     const v=AreaUI.vault;
     for(let n=0;n<8;n++){
       const b=v.current;
       v.send(AreaPlay.request(b.area,b.play,{verb:'go',id:'route.ladder'}));
     }
     return true;
   })()`));
 }
 await action('give');await restored('pending transfer after 101 decisions','read');
 const slot=await current();
 assert.equal(slot.play.pending.action.verb,'give');
 assert.equal(slot.play.revision,101);
 await tap('areaMenu');const oldFiles=userFiles();await tap('areaBackup');
 await docTap('SAVE');await wait('document.getElementById("cryptStatus")?.textContent==="Save exported."');
 assert(!await read('!!document.getElementById("areaPass")'));
 const files=userFiles().filter(x=>!oldFiles.includes(x));
 assert.equal(files.length,1);
 const file=adb('exec-out','cat','/sdcard/Download/'+files[0]);
 const parsed=JSON.parse(file);
 assert(!('iv' in parsed)&&!('salt' in parsed));
 assert.deepEqual((await selection()).slots.slice(0,-1),before.slots);
 assert.deepEqual(await slots(),bell);
 await tap('areaResume');await action('confirm');
 const after=await current();
 assert.equal(after.play.owners['item.token'],'ally');
 assert.equal(after.play.revision,102);
 const options={mode:0o600,flag:'wx'};
 fs.writeFileSync(path.join(folder,'travel.json'),file,options);
 fs.writeFileSync(path.join(folder,'test-only.json'),JSON.stringify({slot,after}),options);
 console.log('PASS password-free one-play export, 101 decisions and pending transfer, matching Android document bytes',hash(file));
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
}
async function openDoc(button,file){
 await tap(button);await delay(800);await docTap(file);
}
async function stageDocument(source,target){
 assert.match(target,/^[a-z]+\.json$/);
 const where='/sdcard/Download/'+target;
 assert(!userFiles().includes(target));
 adb('push',source,where);
 assert.equal(hash(adb('exec-out','cat',where)),hash(fs.readFileSync(source)));
 shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+where);
 await delay(800);
}
async function readBackup(folder,filename='travel.json'){
 const {slot,after}=JSON.parse(fs.readFileSync(path.join(folder,'test-only.json')));
 const initial=await selection(),old=await saves(),bell=await slots();
 assert(!initial.slots.some(x=>x.play.play===slot.play.play));
 await stageDocument(path.join(folder,'travel.json'),filename);
 await openDoc('areaRestore',filename);await screen('read');
 assert(!await read('!!document.getElementById("areaPass")'));
 assert.deepEqual(await current(),slot);
 await restored('restored 101 decisions and pending transfer','read');
 await action('confirm');assert.deepEqual(await current(),after);
 assert.deepEqual((await selection()).slots.slice(0,-1),initial.slots);
 assert.deepEqual(await slots(),bell);
 console.log('PASS clean Android recovery, no password prompt, unrelated play intact, identical 102nd decision');
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
}

async function sq(action){
 const selector='[data-sq="'+action+'"]';
 const xy=await read(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el||el.disabled)return null;
   el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 assert(xy);await touch(xy);
}
async function reaction(){
 await screen('shelf');
 const prior=await selection(),bell=await slots();
 // Give this one disposable Beacon play the same initiative seed as the
 // command suite. The battle and reaction themselves use real UI taps.
 assert(await read(`(()=>{
   const v=AreaUI.vault;
   const area=v.data.slots.find(b=>b.area.campaign==='beacon-watch')?.area;
   if(!area)return false;
   const book=AreaStore.fresh(area);book.play.seed=book.play.random=3;
   v.commit(AreaStore.add(v.data,book,'shelf'));return true;
 })()`));
 await tap('beacon');await screen('board');
 await sq('engage');
 await wait('AreaUI.vault.current.board.battle?.pending?.kind==="shield"');
 const expected=await read(`(()=>{
   const b=AreaUI.vault.current;
   return Square.step(b.area.encounter.map,b.board,
     {kind:'tactic',actorId:'hero',intent:{kind:'react',accept:true},revision:b.board.revision});
 })()`);
 const before=(await current()).board;
 await restored('pending Shield reaction','board');
 await shot('reaction');
 const point=await read(`(()=>{
   const el=document.querySelector('[data-tac="accept"]');
   if(!el||el.disabled)return null;
   el.scrollIntoView({block:'nearest'});
   const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
 })()`);
 assert(point);await touch(point);
 await wait('!AreaUI.vault.current.board.battle.pending');
 assert.deepEqual((await current()).board,expected);
 assert.equal(expected.actors.hero.slots[0],before.actors.hero.slots[0]-1);
 await restored('spent Shield reaction','board');
 assert.deepEqual((await selection()).slots.slice(0,-1),prior.slots);
 assert.deepEqual(await slots(),bell);
 console.log('PASS seeded public encounter, same next state as uninterrupted Shield, exactly one spell slot spent');
}
async function watch(){
 await screen('shelf');
 const bell=await slots(),prior=await selection();
 await tap('beacon');await screen('board');
 await wait('!!document.querySelector(".sq-board canvas")');
 const depth=await read(`(()=>{const gl=document.querySelector('.sq-board canvas').getContext('webgl');return gl.getParameter(gl.DEPTH_BITS)})()`);
 assert(depth>0);await shot('beacon');
 await sq('go-enter');await wait('AreaUI.vault.current.board.floor==="room"&&!AreaUI.vault.current.board.walk');
 await restored('measured 3D entrance','board');
 await shot('square');
 await sq('take');await wait('!AreaUI.vault.current.board.walk');
 assert.equal((await current()).board.itemOwner,'hero');await sq('go-leave');await wait('AreaUI.vault.current.board.floor==="yard"&&!AreaUI.vault.current.board.walk');
 const board=(await current()).board;
 assert.equal(board.arrivals,2);assert.equal(board.floor,'yard');
 shell('input','keyevent','BACK');await screen('read');await tap('areaMenu');await tap('areaHome');await screen('shelf');
 assert.deepEqual(await slots(),bell);
 assert.deepEqual((await selection()).slots.slice(0,-1),prior.slots);
 console.log('PASS measured map, depth',depth,'bits, round trip, hardware Back and isolated play');
}

async function documents(){
 const before=await saves(),legacy=await slots(),prior=await selection(),updater=prefs();
 const put=async (name,body)=>{
   assert(/^[a-z]+\.json$/.test(name));
   const file='/sdcard/Download/'+name;
   assert(!userFiles().includes(name));
   execFileSync(path.join(process.env.ANDROID_HOME,'platform-tools/adb'),['-s',serial,'shell','-T','cat > '+file],{input:body,timeout:12000});
   assert.equal(hash(adb('exec-out','cat',file)),hash(body));
   shell('am','broadcast','-a','android.intent.action.MEDIA_SCANNER_SCAN_FILE','-d','file://'+file);
   await delay(600);
 };
 await tap('areaImport');await delay(700);assert(buttons().length);
 shell('input','keyevent','BACK');await delay(850);
 await screen('shelf');assert.deepEqual(await saves(),before);
 const secret='forbidden_'+Date.now();
 const bad=JSON.stringify({value:secret});
 for(const [name,body] of [['invalid.json',bad],['oversize.json',Buffer.alloc(2097153,65)],['unicode.json',Buffer.from([0xc0,0x80,0xff,0x01])]]){
   await put(name,body);
   await openDoc('areaImport',name);
   await wait('!!document.querySelector("#areaRoot .ar-warning")');
   await screen('shelf');
   assert(!await read('document.getElementById("areaRoot").innerHTML.includes('+JSON.stringify(secret)+')'));
   assert.deepEqual(await saves(),before);assert.equal(hash(adb('exec-out','cat','/sdcard/Download/'+name)),hash(body));
 }
 console.log('PASS native import cancellation, rejected malformed, oversized and invalid UTF-8 data with no activation or leakage');
 const book={format:1,campaign:'offline-android',area:'harbor',revision:1,rules:'5e-2014',title:'Quiet Harbor',entry:'bay',
   places:[{id:'bay',name:'Breakwater',text:'The waves are quiet.'}],events:[],items:[],routes:[],people:[],facts:[],clock:null};
 const pack=()=>read('Area.pack('+JSON.stringify(book)+')');
 const first=await pack();await put('harbor.json',first);
 await openDoc('areaImport','harbor.json');await screen('preview');
 assert.deepEqual(await saves(),before);
 await tap('areaCancel');await screen('shelf');assert.deepEqual(await saves(),before);
 await openDoc('areaImport','harbor.json');await screen('preview');
 await restored('interrupted activation preview','shelf');
 await openDoc('areaImport','harbor.json');await screen('preview');
 await tap('acceptArea');await screen('read');
 const active=await current();assert.equal(active.area.revision,1);
 await tap('areaMenu');await tap('areaHome');
 book.revision=2;book.title='Quiet Harbor at Dawn';
 const second=await pack();await put('dawn.json',second);
 const previous=await saves();
 await openDoc('areaImport','dawn.json');await screen('preview');
 assert.deepEqual(await saves(),previous);
 await tap('acceptArea');await screen('read');
 const updated=await current();
 assert.equal(updated.area.revision,2);assert.equal(updated.play.play,active.play.play);
 assert.deepEqual((await selection()).slots.slice(0,-1),prior.slots);
 await restored('accepted content revision','read');
 assert.equal(hash(adb('exec-out','cat','/sdcard/Download/harbor.json')),hash(first));
 assert.equal(hash(adb('exec-out','cat','/sdcard/Download/dawn.json')),hash(second));
 assert.equal(prefs(),updater);
 assert.deepEqual(await slots(),legacy);
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
 console.log('PASS activation preview, cancellation, update, unchanged neighbors and original document bytes');
}

async function accessibility(){
 const user='com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService';
 const get=(key,table='secure')=>shell('settings','get',table,key);
 const put=(key,value,table='secure')=>value==='null'?shell('settings','delete',table,key):shell('settings','put',table,key,value);
 const scale=get('font_scale','system'),anim=get('animator_duration_scale','global');
 const enabled=get('accessibility_enabled'),services=get('enabled_accessibility_services');
 assert(['null',''].includes(services),'Only fresh emulator profiles without configured services');
 assert(shell('pm','list','packages','com.google.android.marvin.talkback').includes('package:com.google.android.marvin.talkback'));
 const initial=await selection(),bell=await slots();
 try{
   put('font_scale','1.3','system');put('animator_duration_scale','0','global');
   await delay(1600);await stop();await screen('shelf');
   put('enabled_accessibility_services',user);put('accessibility_enabled','1');
   await delay(3000);
   const top=shell('dumpsys','activity','activities').split('\n').find(n=>n.includes('topResumedActivity'));
   if(top?.includes('permissioncontroller')&&top.includes('GrantPermissionsActivity'))shell('input','keyevent','BACK');
   await delay(1600);
   assert(shell('dumpsys','accessibility').includes('Service[label=TalkBack'));
   const zoom=await read(`(()=>{
     const n=document.createElement('span');n.style.cssText='font-size:20px';document.body.append(n);
     const size=parseFloat(getComputedStyle(n).fontSize);n.remove();return size
   })()`);
   assert.equal(zoom,26);assert(await read('matchMedia("(prefers-reduced-motion:reduce)").matches'));
   const check=async()=>{
     await delay(250);
     const result=await read(`(()=>{
        const page=document.querySelector("#areaRoot .ar-page");
        const bad=[...page.querySelectorAll("button")].filter(b=>b.scrollWidth>b.clientWidth+2||b.scrollHeight>b.clientHeight+2||b.offsetHeight<43||!b.innerText.trim()&&!b.ariaLabel);
        return {horizontal:page.scrollWidth-page.clientWidth,bad:bad.map(b=>b.id)};
     })()`);
     assert(result.horizontal<=1,'Horizontal overflow '+result.horizontal);assert.deepEqual(result.bad,[]);
   };
   await check();
   const order=[];
   for(let i=0;i<6;i++){
     shell('input','keyevent','TAB');await delay(360);
     const id=await read('document.activeElement.id');
     if(id)order.push(id);
     if(id==='beacon')break;
   }
   assert(order.includes('ferry')&&order.includes('beacon'));
   console.log('PASS TalkBack bound on fixture, focus order',order.join(', '),'and system text scale 1.3, reduced motion');
   await tap('ferry');await screen('read');await check();
   await tap('areaMenu');await tap('areaOptions');await tap('areaLarge');await tap('areaStill');
   await check();await tap('areaBack');await tap('areaResume');await check();await shot('large');
   const labels=(await rpc('Accessibility.getFullAXTree',{})).nodes.filter(n=>!n.ignored&&n.role.value==='button').map(n=>n.name.value);
   assert(labels.every(t=>t&&t.trim()));assert(!labels.some(t=>t.includes('Bell Lane')||t.includes('Mara')));
   shell('wm','user-rotation','lock','1');await wait('innerWidth>innerHeight');await check();await shot('large-landscape');
   await tap('areaAsk');await check();await tap('areaBack');
   shell('wm','user-rotation','lock','0');await wait('innerWidth<innerHeight');
   await tap('areaMenu');await tap('areaHome');await screen('shelf');
   assert.deepEqual((await selection()).slots,initial.slots);assert.deepEqual(await slots(),bell);
   console.log('PASS enlarged text and reduced motion, two orientations, reachable controls and unchanged plays. Spoken output not scored.');
 }finally{
   shell('wm','user-rotation','free');
   put('enabled_accessibility_services',services);put('accessibility_enabled',enabled);
   put('font_scale',scale,'system');put('animator_duration_scale',anim,'global');
 }
}

async function effectiveScreen(){
 await screen('shelf');assert.equal(await read('document.querySelector("#areaRoot").hidden'),false);
 const old=await slots();if(old.some(Boolean)){
   assert(old.every(Boolean));console.log('PASS both old Bell Lane slot hashes',...old.map(hash));
 }else console.log('PASS empty Bell Lane and Android adventure shelf');
 await shot('cold');
}
async function artTap(verb){
 const point=await read(`(()=>{
   const b=AreaUI.vault.current;
   const index=AreaPlay.options(b.area,b.play).findIndex(o=>o.verb===${JSON.stringify(verb)});
   const art=document.querySelector('svg g[data-area="choice-'+index+'"]');
   if(!art||!document.getElementById("choice-"+index))return null;
   art.scrollIntoView({block:'nearest'});
   const r=art.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(!art.contains(document.elementFromPoint(x,y)))return null;
   return {x,y};
 })()`);
 assert(point,'Expected a direct hit on '+verb);await touch(point);
}
async function artAndUpdates(folder){
 await screen('shelf');
 const prior=await selection(),bell=await slots(),updates=prefs();
 if(bell.every(Boolean))console.log('PASS old Bell Lane hashes on latest fixture',...bell.map(hash));
 const {after}=JSON.parse(fs.readFileSync(path.join(folder,'test-only.json')));
 assert(prior.slots.some(b=>b.play.play===after.play.play));
 assert.deepEqual(prior.slots.find(b=>b.play.play===after.play.play),after);
 console.log('PASS exact recovery state retained in revised fixture, decision',after.play.revision);
 await shot('continued');
 await tap('areaLibraryMenu');await tap('areaUpdate');await delay(650);
 const panel=tree();
 assert(panel.includes('Installed 0.15')&&panel.includes('Select one APK')&&panel.includes('KDE Connect setup'));
 const check=findDoc(panel.match(/<node [^>]+>/g),'Check now');
 if(check){
   shell('input','tap',...center(check));await delay(1500);
   const scanned=tree();
   // The upgrade profile deliberately retains the incomplete .18 and
   // wrong-signer .19 negative fixtures alongside an unrelated JSON file.
   assert(scanned.includes('Installed 0.15')&&scanned.includes('Folder  Documents/ANDND'));
   assert(scanned.includes('Wait for the transfer to finish')&&!scanned.includes('Update to '));
   console.log('PASS retained update folder and manual rescan rejected incomplete installer through Adventures');
 }else assert(panel.includes('Choose update folder'));
 shell('input','keyevent','BACK');await delay(650);await screen('options');
 await tap('areaBack');await screen('shelf');
 assert.equal(prefs(),updates);
 console.log('PASS native update settings and Back to library');
 await tap('ferry');await tap('areaMenu');await tap('areaNew');await tap('areaFresh');
 await shot('art');await artTap('take');assert.equal((await current()).play.owners['item.token'],'hero');
 await action('show');await artTap('go');await artTap('ring');await screen('rings');
 await tap('ringShort');await tap('ringShort');await tap('ringSend');
 assert.equal((await current()).play.ending,'event.ring');
 await restored('direct taps on scene art','read');
 assert.deepEqual((await selection()).slots.slice(0,-1),prior.slots);
 assert.deepEqual(await slots(),bell);
 await tap('areaMenu');await tap('areaHome');await screen('shelf');
 console.log('PASS direct token, ladder and bell taps, independent plays and continued Bell Lane isolation');
}
async function runArea(){
 guard("0.14","0.15");
 await launch();await dismissTutorial();
 const folder=process.env.AREA_TRANSFER_DIR;
 assert(folder&&folder.startsWith('/tmp/')&&fs.statSync(folder).isDirectory());
 switch(process.env.AREA_TEST){
   case 'upgrade':
     await effectiveScreen();await play();await writeBackup(folder);await native();break;
   case 'fresh':
     await effectiveScreen();await watch();await documents();break;
   case 'documents':
     await screen('shelf');await documents();break;
   case 'accessibility':
     await screen('shelf');await accessibility();break;
   case 'art':
     await artAndUpdates(folder);break;
   case 'reaction':
     await reaction();break;
   case 'handoff':
     if(await read('AreaUI.screen==="board"')){
       shell('input','keyevent','BACK');await delay(700);
       if(await read('AreaUI.screen==="board"')){
         const p=await read(`(()=>{const b=document.querySelector('[data-tac="leave-map"]');if(!b)return null;
           const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
         assert(p);await touch(p);
       }
       await screen('read');await tap('areaMenu');await tap('areaHome');
     }
     await screen('shelf');await readBackup(folder,'newtrip.json');break;
   case 'recover':
     await screen('shelf');await readBackup(folder);await accessibility();break;
   default:throw Error('Expected AREA_TEST=upgrade, fresh, documents, accessibility, art, reaction, handoff or recover');
 }
}
if(require.main===module)runFixture(runArea);
module.exports={stageDocument,openDoc,screen,sq,action,type,restored,current,selection};
