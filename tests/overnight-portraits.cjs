'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const {playReply}=require('../campaign/session-zero44.cjs');
const {open}=require('../campaign/session-desktop40.cjs'),House=require('../campaign/dm-house43.cjs'),World=require('../campaign/room-house43.cjs');
const {root,cleanup}=require('./overnight-portraits-stage.cjs')();
let stage='assembly';
const check=b=>{if(!b)throw Error('held')};
const blocked=/portrait|\/9j\/|data:image|content:\/\/|EXIF|w[0-9a-f]{32}/i;
function fake(){
 // Stand-in for the synchronous bridge. Its test-only storage is carried
 // between pages by the harness, never via DOM storage or a game message.
 const a=window.proof={disk:{},ops:[],work:{},errors:0};
 const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const square=document.createElement('canvas');square.width=square.height=256;
 const ctx=square.getContext('2d');
 a.images=['#973f71','#4189c0','#e6cc4c'].map(color=>{
   ctx.fillStyle=color;ctx.fillRect(0,0,256,256);return square.toDataURL('image/jpeg').split(',')[1];
 });
 const match=(id,k,op)=>a.current&&a.current.id===id&&a.current.k===k&&a.current.op===op;
 const owner=id=>a.work[id]||a.disk[id]?.rows;
 a.stage=(i,code='preview')=>{
   const request=a.current;
   request.img=a.images[i];if(code!=='preview')a.current=null;
   andndPortraitResult(request.op,code);
 };
 window.PortraitPicker={
   begin(edition,digest){
     const w='w'+key();
     a.work[w]=digest&&a.disk[edition]?.digest===digest?{...a.disk[edition].rows}:{};
     return w;
   },
   discard(w){delete a.work[w]},
   save(w,id,digest){
     if(!a.work[w])return false;
     if(a.fail){a.fail=false;return false}
     a.disk[id]={rows:{...a.work[w]},digest};return true;
   },
   erase(id){delete a.disk[id];return true},
   read(id,k){return owner(id)?.[k]||''},
   pick(id,k,op){
     if(a.current||!owner(id))throw Error('duplicate');
     a.current={id,k,op};a.ops.push(op);return true;
   },
   cancel(id,k,op){if(match(id,k,op))a.current=null},
   preview(id,k,op){return match(id,k,op)?a.current.img:''},
   accept(id,k,op){
     if(!match(id,k,op)||!a.current.img)return false;
     owner(id)[k]=a.current.img;a.current=null;return true;
   },
   remove(id,k){delete owner(id)[k];return true}
 };
 window.localAndroid=true;
 window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
   fixture(id,json).then(line=>window.andndZeroReply(id,line));return true;
 }};
}
async function run(browser,width){
 const dbPath=path.join(root,'temporary'+width);
 const dm=House.open(),db=open(dbPath,dm,World.open(dm));
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?568:844}});
 const scan=[],ops=[];
 let last,errors=0,pickers=0,absent=false;
 p.on('pageerror',()=>errors++);p.setDefaultTimeout(5000);
 const $=s=>p.locator(s),tap=k=>$('#session-'+k).tap();
 const screen=k=>p.waitForFunction(k=>CampaignApp.screen==='session'+k,k);
 const back=()=>$('#areaBack').tap();
 const url=pathToFileURL(path.join(root,'app.html')).href;
 const portrait=k=>'#portrait-'+k;
 const index=k=>$(portrait(k)).evaluate(e=>{
   const src=e.querySelector('img')?.src;
   return src?proof.images.indexOf(src.split(',')[1]):-1;
 });
 async function reload(){
   const disk=await p.evaluate(()=>proof.disk);
   check(await p.evaluate(()=>!proof.ops.some(x=>JSON.stringify(localStorage).includes(x))));
   scan.push(await p.evaluate(()=>JSON.stringify(localStorage)));
   await p.reload();await p.waitForFunction(()=>DMConnect.linked());
   await p.evaluate(d=>{proof.disk=d},disk);
 }
 async function choose(k,icon=false){
   const id=portrait(k);
   const before=await p.evaluate(()=>proof.ops.length);
   await $(id+(icon?' .lp-thumb':' span:last-child')).tap();
   await screen('Portrait');
   check(await p.evaluate(n=>proof.ops.length===n+1&&!!proof.current,before));pickers++;
 }
 async function approve(i){
   await p.evaluate(i=>proof.stage(i),i);
   await $('#portrait-apply').waitFor();
   check(await $('#portrait-preview img').evaluate(el=>el.naturalWidth===256&&el.naturalHeight===256));
   await $('#portrait-apply').tap();
 }
 try{
   await p.exposeFunction('fixture',(id,raw)=>{
     scan.push(raw);
     const q=JSON.parse(raw);
     if(q.op==='hello')return JSON.stringify({id,status:'ready',magic:1,magicMap:1,magicBattle:1,orbit:1,floor:1,routine:1});
     ops.push(q.op);
     const result=playReply(db,id,q);
     last=JSON.parse(result).view;return result;
   });
   await p.addInitScript(fake);
   stage='create '+width;
   await p.goto(url);await p.waitForFunction(()=>DMConnect.linked());
   if(process.argv[3]==='siblings'){
     stage='two plays';
     for(const color of [0,1]){
       await tap('new');await tap('fighter');await $('#session-name').fill('River');await tap('preview');
       check(await index('hero')===-1);
       await choose('hero');await approve(color);
       if(color===0)await tap('save-draft');
       else {
         // A declined native write while resaving an otherwise identical
         // pair must leave the last deliberately saved thumbnail intact.
         await p.evaluate(()=>{proof.fail=true});
         await tap('save-draft');
         if(await $('#session-replace-draft').count())await tap('replace-draft');
         check(await p.evaluate(()=>!proof.fail&&proof.disk.d2.rows.hero===proof.images[0]));
         check(await index('hero')===1);
       }
       await tap('start');await screen('Play');
       check(last.actor==='hero'&&last.name==='River');
       await tap('journal');check(await index('hero')===color);
       await reload();
     }
     stage='separate saved pairs';
     const bookmarks=await p.evaluate(()=>JSON.parse(localStorage.getItem('andnd.campaign.bookmarks.1')));
     check(bookmarks.length===2&&bookmarks[0]!==bookmarks[1]);
     for(const i of [1,0]){
       await tap('resume-'+i);await screen('Play');await tap('journal');check(await index('hero')===i);
       await reload();
     }
     check(await p.evaluate(([a,b])=>LocalPortraits.removeOwner(a)&&!proof.disk['p'+a]&&
       proof.disk['p'+b].rows.hero===proof.images[1],bookmarks));
     check(ops.join()==='new,new,resume,resume'&&!errors&&!scan.some(s=>blocked.test(s)));
     console.log('PASS two identical-name campaigns, one phone, failed draft retention, cold per-play portraits, selective cleanup');
     return;
   }
   if(width===320){await $('#areaSettings').tap();await $('#toggle-large').tap();await back()}
   await tap('new');await tap('fighter');await $('#session-name').fill('River');
   await tap('switch-ally');await $('#session-name').fill('River');
   await tap('preview');await screen('Review');
   stage='same name';
   check(await $('#session-start').count()===0&&await index('hero')===-1&&await index('ally')===-1);
   await choose('hero',true);await approve(0);
   await choose('ally');await approve(1);
   check(await index('hero')===0&&await index('ally')===1);
   check(await p.evaluate(()=>[...document.querySelectorAll('.lp-row button')].every(b=>{
     const r=b.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth+.1&&r.height>=44&&b.scrollWidth<=b.clientWidth+1;
   })));
   stage='stale and cancel';
   await choose('hero');
   await p.evaluate(()=>{proof.late=proof.current.op});
   await back();await screen('Review');
   check(await p.evaluate(()=>document.activeElement.id==='portrait-hero'));
   await choose('ally',true);
   await p.evaluate(()=>andndPortraitResult(proof.late,'preview'));
   check(await $('#portrait-apply').isHidden());
   await p.evaluate(()=>proof.stage(2,'cancel'));await screen('Review');
   check(await index('hero')===0&&await index('ally')===1);
   if(width===320){
     await choose('hero');await p.evaluate(()=>proof.stage(0,'invalid'));
     check(await $('#portrait-apply').isHidden());await back();
     check(await index('hero')===0);
   }
   stage='draft';
   await tap('edit-ally');await $('#session-name').fill('Brook');await tap('preview');
   await tap('model-hero');await $('#hero-appearance').selectOption('bard');await $('#hero-apply').tap();
   await tap('save-draft');await screen('Review');
   check(await p.evaluate(()=>!!proof.disk.d2));
   await choose('hero');await approve(2);
   check(await index('hero')===2);
   await reload();await tap('new');await tap('resume-draft');await tap('preview');
   check(await index('hero')===0&&await index('ally')===1&&/Bard/.test(await $('#session-model-hero').textContent()));
   stage='start';
   await tap('start');await screen('Play');
   const owner=last.actor,peer=owner==='hero'?'ally':'hero',expected=owner==='hero'?0:1;
   await tap('journal');await screen('Journal');
   check(await index(owner)===expected);await choose(owner);await approve(2);
   check(await index(owner)===2&&ops.join()==='new');
   stage='cold replace';
   await reload();await tap('resume-0');await screen('Play');await tap('journal');
   check(await index(owner)===2);
   await $(portrait(owner)+'-remove').tap();await $('#portrait-apply').tap();
   check(await index(owner)===-1);
   stage='cold remove';
   await reload();await tap('resume-0');await screen('Play');await tap('journal');
   check(await index(owner)===-1);
   await back();await tap('action-'+last.actions.findIndex(c=>c.verb==='switch'));await screen('Play');
   await tap('journal');check(last.actor===peer&&await index(peer)===1-expected);
   stage='fallback';
   await back();await p.evaluate(()=>{delete window.PortraitPicker});
   await tap('journal');
   absent=await $(portrait(peer)).isDisabled()&&await index(peer)===-1;
   check(absent&&await $(portrait(peer)+' .lp-thumb').textContent()!==''&&await $('#session-appearance').isEnabled());
   check(ops.join()==='new,resume,resume,choose'&&!errors);
   stage='privacy';
   scan.push(await p.evaluate(()=>JSON.stringify(localStorage)));
   check(!scan.some(line=>blocked.test(line)));
   db.close();
   const sqlite=fs.readFileSync(path.join(dbPath,'sessions.sqlite3'));
   check(!blocked.test(sqlite.toString('latin1')));
   console.log(JSON.stringify({width,large:width===320,pickers,privacyHits:0,extraCommands:0,staleWrites:0,
     sameNameReview:true,draftRestored:true,coldReplacement:true,coldRemoval:true,peerIntact:true,absent}));
 }finally{await p.close();try{db.close()}catch{}}
}
(async()=>{
 let browser;
 try{
   const html=require(path.join(root,'game/build.cjs')).assemble();
   fs.writeFileSync(path.join(root,'app.html'),html);
   console.log('client',require('node:crypto').createHash('sha256').update(html).digest('hex'));
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--enable-unsafe-swiftshader']});
   for(const w of [320,390])if(!process.argv[2]||Number(process.argv[2])===w)await run(browser,w);
 }finally{try{await browser?.close()}finally{cleanup()}}
})().catch(e=>{console.error('Held',stage,e.name,[...String(e.stack).matchAll(/overnight-portraits\.cjs:(\d+)/g)].map(m=>m[1]));process.exitCode=1});
