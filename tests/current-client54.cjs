'use strict';
// Offline generated document only. Drop responses after an actual durable worker commit.
process.env.ANDND_AUDIT_53='1';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const fixture=require('../tools/architecture_audit/journey/fixture53.cjs');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
let stage='setup';
function house(generation){
 const dm=require('../campaign/dm-house43.cjs').open(),bind=require('../campaign/offline/sync/engine.cjs').bind;
 const {encode,slice}=require('../campaign/offline/sync/common.cjs');
 const {seed}=require('./world75-house-fixture.cjs');
 let raw=null,cp,prefix;
 dm.withPriorContent(d=>seed(d,bind(d,generation),null,'A',0,(_,wrap)=>{
   if(cp)return;
   const candidate=wrap(),p=candidate.snapshot.state.play;
   if(p.history.at(-1)?.advance){cp=prefix;return}
   if(p.revision>0)prefix=structuredClone(candidate);
 }));
 A(cp);
 const phone=require('../campaign/offline/sync/phone.cjs').open({dm,generation,store:{read:()=>raw,write:(id,old,b)=>{A(old===raw);raw=b}}});
 const text=encode(cp);
 for(let more=true;more;){
   const q=phone.request(cp.play);
   more=phone.receive(q,{state:'checkpoint',...slice(text,q.offset||0,q.page)});
 }
 return raw;
}
function build(kind,kit){
 if(kind==='house')return house(kit.pack.manifest.generation);
 if(kind==='map'){
   const file=path.resolve(__dirname,'../private/architecture-audit/5.3/code/inside.json');
   A.equal(fs.realpathSync(file),file);
   const raw=fs.readFileSync(file,'utf8');
   A.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),'644e8a94343c0ff2103e520268d2fd9ef4dd577a94f4c094edfe6f278f222ce5');
   return raw;
 }
 if(kind==='growth')return fixture.makeSave({campaign:'mine',draft:K.party(K.defaults('rogue'),K.defaults('wizard'))});
 A.equal(kind,'powers');
 const d=K.defaults('druid');
 d.picks['class-cantrips']=['druidcraft','guidance'];
 d.picks['class-prepared']=['goodberry','healing-word','faerie-fire','cure-wounds'];
 return fixture.makeSave({draft:K.party(K.adjust(d),{...K.defaults('cleric'),name:'Dee'})});
}
function setup(){
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const post=Worker.prototype.postMessage,seen=new WeakSet();
 window.commands=[];
 Worker.prototype.postMessage=function(m,...args){
   if(m.command)commands.push(m.command.op);
   if(!seen.has(this)){
     seen.add(this);
     this.addEventListener('message',e=>{
       const v=e.data?.value;
       if(!v?.actions)return;
       if(window.drop&&v.revision>view.revision){
         e.stopImmediatePropagation();window.dropped=[v.revision,v.stamp,v.actor];window.drop=false;
       }else window.view=v;
     },true);
   }
   return post.call(this,m,...args);
 };
}
async function check(browser,kit,kind,width,raw){
 const {context,page:p}=await kit.install(browser,{width,raw,setup:c=>c.addInitScript(setup)});
 p.setDefaultTimeout(5500);
 const errors=[];p.on('pageerror',()=>errors.push(1));
 const tap=s=>p.locator(s).tap(),back=()=>p.keyboard.press('Escape');
 const named=r=>p.getByRole('button',{name:r}).first().tap();
 const choose=async(menu,pattern)=>{await tap('[data-oh='+menu+']');await named(pattern)};
 const read=()=>p.evaluate(()=>[view.revision,view.stamp,view.actor]);
 const resume=async()=>{await tap('#session-resume-0');await p.waitForFunction(()=>window.view?.actions)};
 const journal=async()=>{
   await choose('menu',/Journal & belongings/);await p.waitForSelector('#session-journal-back,.ar-page:has-text("Journal")');
   A(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth+1));await back();await p.waitForSelector('.oh-hud');
 };
 try{
   stage='resume';await resume();const start=await read();
   if(kind==='map'){
     stage='map';
     await tap('.cm-trigger');await p.waitForSelector('.cm-sheet[open]');
     const pins=p.locator('.cm-sheet .cm-pin:enabled:visible');A(await pins.count()>0);
     await back();await p.waitForSelector('.cm-sheet[open]',{state:'hidden'});
     A.deepEqual(await read(),start);A.equal(await p.evaluate(()=>commands.includes('choose')),false);
     stage='cross';const from=await p.evaluate(()=>view.place);await tap('.cm-trigger');await pins.first().tap();
     await p.waitForFunction(r=>view.revision>r&&!view.pending,start[0]);
     A.deepEqual(await p.evaluate(()=>commands.filter(x=>['choose','walk'].includes(x))),['walk']);
     A(await p.evaluate(from=>from!==view.place,from));
   }else{
     if(kind==='growth'){
       stage='train';await choose('all',/Prepare party/);await named(/Confirm .*Prepare party/);
       await p.waitForFunction(()=>view.actions.some(a=>a.verb==='advance'));
     }
     const power=kind==='powers',before=await read();
     const offer=()=>power?choose('powers',/Goodberry/):choose('all',/Advance to level/);
     stage='cancel';await offer();
     if(power){
       await named(/^Cancel/);await p.waitForFunction(()=>view.revision===2&&!view.pending);
       A(await p.evaluate(()=>view.sheet.slots[0]===2&&!view.sheet.effects.length));
     }else{
       await tap('#session-growth-review');await back();await tap('#session-growth-cancel');A.deepEqual(await read(),before);
     }
     stage='review';if(power&&await p.locator('.oh-panel:visible').count())await named(/Goodberry/);else await offer();
     if(power)await p.waitForFunction(()=>view.pending);
     else await tap('#session-growth-review');
     const prior=await read();
     stage='drop';await p.evaluate(()=>window.drop=true);
     if(power)await named(/^Confirm/);else await tap('#session-growth-confirm');
     await p.waitForFunction(()=>window.dropped);
     const committed=await p.evaluate(()=>dropped);A.equal(committed[0],prior[0]+1);A.ok(committed[1]);
     stage='cold';await p.reload();await resume();A.deepEqual(await read(),committed);
     if(power)A(await p.evaluate(()=>view.sheet.slots[0]===1&&view.sheet.effects.some(x=>x.includes('Goodberry × 10'))&&!JSON.stringify(localStorage).includes('Goodberry')));
     else A.equal(await p.evaluate(()=>view.sheet.level),2);
     stage='journal';await journal();
     if(kind==='growth'){
       await tap('.oh-portrait[data-index="1"]');await named(/Control /);await p.waitForFunction(()=>view.actor==='ally');
       await offer();await tap('#session-growth-review');await tap('#session-growth-confirm');
       await p.waitForFunction(()=>view.sheet.level===2&&view.companion.sheet.level===2);await journal();
     }
   }
   A.equal(errors.length,0);
   console.log('PASS',kind,width,'delta',(await read())[0]-start[0]);
 }finally{await context.close()}
}
module.exports=kind=>(async()=>{
 const kit=await fixture.prepare(),raw=build(kind,kit);
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const width of [320,390])await check(browser,kit,kind,width,raw)}
 finally{await browser.close()}
})().catch(e=>{console.error(kind,stage,e.name,e.stack.split('\n').filter(s=>s.includes(' at ')).slice(0,3));process.exitCode=1});
