// Offline, headless, in-memory comparison of the four #16 writer continuations.
// Never navigate the fixture's map or send its text to a speech engine.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const signed=require('./pinned-android-html.cjs')('0.36'),runtime=require('../campaign/game-runtime.cjs');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const digest=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
let phase=0;
function continuations(){
 // Use the 0.36 contract even while the shared writer is advancing.
 // Match the desktop loader's rules modules to the verified signed HTML.
 // This comparison runs as its own process. Never patch the shared files.
 const chunks=signed.split('\n;\n'),order=[1,2,10,11,12,17,18,20,21,34,35,36,37,38,40,41];
 const js=order.map(i=>{a(chunks[i]);return chunks[i]}).join('\n;\n');
 const keys=['Area','AreaPlay','AreaStore','AreaDM','DMNarrator','DMRules','Square','DMTactics','DMLink','createTactics','Characters'];
 const frozen=vm.compileFunction('const module=undefined;'+js+'\n;return {'+keys.join(',')+'}')();
 Object.assign(runtime,frozen);
 const lib=require('./intro-loop36.cjs'),{tag}=require('./production-source/route-matrix.cjs');
 const result=read('evidence/production/16/intro36.log'),f=lib.fixture();a(result.includes(f.basis));
 const rows=[];
 for(const [i,start] of f.starts.entries()){
   a(result.includes('opening '+(i+1)+' entry '+tag(start)));
   for(const fight of [true,false]){
     const history=[];
     const report=lib.branch(f,start,fight,slot=>history.push(slot));a(result.includes(report.result));
     const [cancel,retry,end]=history.slice(-3);
     a(cancel.play.pending&&retry.play.pending&&end.play.ending);
     a.equal(tag(end),report.result);
     a([cancel,retry,end].every(s=>s.play.actor===start.play.actor));
     rows.push({cancel,retry,end});
   }
 }
 return rows;
}
async function check(browser,url,row,large,landscape){
 const viewport=landscape?{width:568,height:320}:{width:320,height:568};
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport});
 const errors=[];
 p.setDefaultTimeout(7000);
 p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push(1)});
 p.on('pageerror',()=>errors.push(1));
 await p.goto(url);
 await p.waitForSelector('#opening',{state:'hidden'});
 const put=async slot=>p.evaluate(({slot,large})=>{
   const chunks=['',''];
   window.AreaDisk={
     read:(key,i)=>chunks[i],
     write:(key,i,a,b,data)=>{if(chunks[0]!==a||chunks[1]!==b)return false;chunks[i]=data;return true}
   };
   const vault=AreaStore.open();
   vault.commit(AreaStore.add({...vault.data,large,muted:true,still:true},slot));
   AreaUI.boot(true);
 },{slot,large});
 const activate=async selector=>{
   const button=p.locator(selector);
   if(landscape){await button.focus();await p.keyboard.press('Enter')}
   else await button.tap();
 };
 await put(row.cancel);await activate('#resume-0');
 const matches=slot=>p.evaluate(slot=>{
   const current=AreaUI.vault.current;
   return AreaUI.screen==='read'&&Area.canonical(slot)===Area.canonical(current)&&
     !SquareUI.active&&!document.querySelector('.cm-root');
 },slot);
 const audit=async()=>{
   const good=await p.evaluate(large=>{
     const slot=AreaUI.vault.current;
     const v=AreaPlay.view(slot.area,slot.play),root=document.querySelector('#areaRoot');
     const choices=v.actions.filter(x=>x.verb!=='advance');
     const controls=Array.from(root.querySelectorAll('[id^=choice-]'));
     const ok=slot.play.pending&&root.classList.contains('ar-large')===large&&root.classList.contains('ar-still')&&
       root.innerText.toUpperCase().includes('CONFIRM YOUR CHOICE')&&controls.length===choices.length&&
       controls.every((el,i)=>el.id==='choice-'+choices[i].n&&el.querySelector('span').textContent===choices[i].label&&
         el.getBoundingClientRect().height>=43.9&&!el.disabled&&el.scrollWidth<=el.clientWidth+1)&&
       ['cancel','confirm'].every(verb=>choices.some(x=>x.verb===verb))&&
       !root.querySelector('.ar-actor')&&!root.querySelector('#areaGroup');
     return !!ok;
   },large);
   a(good);
 };
 const press=async verb=>{
   const n=await p.evaluate(verb=>{
     const s=AreaUI.vault.current;
     return AreaPlay.view(s.area,s.play).actions.find(c=>c.verb===verb)?.n;
   },verb);
   a(Number.isInteger(n));await activate('#choice-'+n);
 };
 phase=3;a(await matches(row.cancel));await audit();
 phase=4;await press('cancel');
 a(await p.evaluate(()=>!AreaUI.vault.current.play.pending&&!AreaUI.vault.current.play.ending));
 const id=await p.evaluate(id=>{
   const s=AreaUI.vault.current;
   return AreaPlay.options(s.area,s.play).findIndex(c=>c.verb==='finish'&&c.id===id);
 },row.retry.play.pending.action.id);
 a(id>=0);await activate('#choice-'+id);a(await matches(row.retry));
 phase=5;await p.setViewportSize(landscape?{width:390,height:844}:{width:844,height:390});await audit();
 await press('confirm');a(await matches(row.end));
 a(await p.evaluate(()=>{
   const slot=AreaUI.vault.current,root=document.querySelector('#areaRoot');
   const v=AreaPlay.view(slot.area,slot.play);
   return !!v.outcome&&Array.from(root.querySelectorAll(".ar-result")).some(n=>n.textContent===v.outcome)&&!root.innerText.toUpperCase().includes('CONFIRM YOUR CHOICE')&&
     !v.actions.some(c=>['finish','confirm','cancel'].includes(c.verb))&&!root.querySelector('.cm-root')&&
     Array.from(root.querySelectorAll('[id^=choice-]')).every(n=>
       v.actions.some(c=>'choice-'+c.n===n.id&&n.querySelector('span').textContent===c.label))&&
     (slot.play.lostAlly||root.querySelector('#actor-'+slot.play.actor)?.getAttribute('aria-pressed')==='true');
 }));
 phase=6;a(!errors.length);
 await p.close();
}
(async()=>{
 phase=1;
 const rows=continuations();a.equal(rows.length,4);
 console.log('PASS #16 both entry receipts and all four continuation hashes. App writer pinned to 0.36.');
 if(process.argv.includes('--receipts-only'))return;
 const privateRoot=path.join(root,'private/campaigns/production-maps');
 a(fs.lstatSync(privateRoot).isDirectory()&&fs.realpathSync(privateRoot)===privateRoot);
 process.umask(0o077);
 const dir=fs.mkdtempSync(path.join(privateRoot,'hud-'));
 let browser;
 try{
   const file=path.join(dir,'public.html');
   fs.writeFileSync(file,signed,{mode:0o600});
   process.env.TMPDIR=dir;
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
     args:['--disable-background-networking','--mute-audio','--disable-crash-reporter','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   for(const [i,row] of rows.entries()){
     phase=2;
     await check(browser,pathToFileURL(file).href,row,i>=2,i%2===0);
   }
   console.log('PASS',digest(signed),'• four pending decisions at two sizes each • tap and keyboard • no cross-actor controls');
   console.log('PASS cancellation, same retry, exactly one resolution, unchanged actor and matching full-state hashes • no minimap, speech output or network');
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{
 const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:world-intro36|intro-loop36)\.cjs:\d+/g)||[]);
 console.error('HALT protected reader check',phase,e.name,lines.slice(0,4).join(' '));process.exitCode=1;
});
