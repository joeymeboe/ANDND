// Read the previously signed game asset. No rebuild, native update or real profile.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const sha=x=>createHash('sha256').update(x).digest('hex');
const record=fs.readFileSync('evidence/production/31/signed22.log','utf8');
// The regression modes may be run against an explicitly supplied local candidate.
// With no path, compare byte-for-byte against the signed 0.22 evidence.
const args=process.argv.slice(2),local=args.find(s=>!s.startsWith('--'));
assert(args.every(s=>s===local||['--picker-only','--turn'].includes(s)));
const apk='ANDND-0.22.apk',asset=local?fs.readFileSync(local):execFileSync('unzip',['-p',apk,'assets/ANDND-Play.html'],{maxBuffer:20*1024**2});
if(!local){
 assert(record.includes('Signed APK SHA-256 '+sha(fs.readFileSync(apk))));
 assert(record.includes('Game SHA-256 '+sha(asset)));
}
const profiles=[
 [320,568,{top:24,bottom:18,left:0,right:0},236],
 [568,320,{top:6,bottom:12,left:30,right:12},140]
];
const problems=[];
async function picker(p){
 const tap=id=>p.locator('#'+id).tap();
 for(const id of ['beginQuest','pause','adventures','ferry','areaMenu','areaHome'])await tap(id);
 const {raw,scene}=await p.evaluate(async()=>{
   const b=AreaUI.vault.current,{digest,...body}=Area.copy(b.area);
   return {raw:await AreaStore.backup(b,'older fixture'),scene:Area.pack({...body,campaign:'picker-test'})};
 });
 const state=()=>p.evaluate(()=>AreaUI.vault.data);
 const original=await state();
 for(const [id,payload,screen] of [['areaRestore',raw,'restore'],['areaImport',scene,'preview']]){
   const [pick]=await Promise.all([p.waitForEvent('filechooser'),tap(id)]);
   await pick.setFiles({name:'public.json',mimeType:'application/json',buffer:Buffer.from(payload)});
   await p.waitForFunction(name=>AreaUI.screen===name,screen);
   if(id==='areaRestore')await p.evaluate(()=>window.briarBack());
   else await tap('areaCancel');
   await p.waitForFunction(()=>AreaUI.screen==='shelf');
   const ret=await p.evaluate(()=>{
     const e=document.activeElement,r=e.getBoundingClientRect();
     return [e.id,e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))];
   });
   assert.deepEqual(await state(),original);
   console.log('TRACE',id,screen,'returns to',ret[0]||'page','center reachable',ret[1],'saves unchanged');
   if(ret[0]!==id||!ret[1])problems.push(id+' focus missing');
 }
}
async function reader(p){
 const client=await p.context().newCDPSession(p);
 const tap=id=>p.locator('#'+id).tap(),active=id=>p.waitForFunction(id=>document.activeElement.id===id,id);
 const mark=()=>p.evaluate(()=>AreaUI.vault.current.play);
 const select=p.getByRole('combobox',{name:'Speaking to'});
 const sizes=async(width,height,insets)=>{
   await p.setViewportSize({width,height});
   await client.send('Emulation.setSafeAreaInsetsOverride',{insets});
   await p.waitForFunction(([w,h,top,right,bottom,left])=>{
     const s=getComputedStyle(document.querySelector('#areaRoot .ar-page'));
     return innerWidth===w&&innerHeight===h&&[s.paddingTop,s.paddingRight,s.paddingBottom,s.paddingLeft]
       .every((n,i)=>parseInt(n,10)===[top,right,bottom,left][i]);
   },[width,height,insets.top,insets.right,insets.bottom,insets.left]);
 };
 async function measure(view,keyboard=false){
   for(const [width,full,insets,reduce] of profiles){
     for(const cut of keyboard?[0,reduce]:[0]){
       const height=full-cut;
       await sizes(width,height,insets);
       const result=await p.evaluate(insets=>{
         const root=document.querySelector('#areaRoot .ar-page');
         const list=[...root.querySelectorAll('button,input,textarea,select')],findings=[];
         const title=e=>e.id||e.getAttribute('aria-label')||e.localName;
         const boxes=list.map(e=>e.getBoundingClientRect());
         if(root.scrollWidth>root.clientWidth+1)findings.push('horizontal overflow');
         for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++){
           const a=boxes[i],b=boxes[j];
           if(Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+.5&&Math.min(a.right,b.right)>Math.max(a.left,b.left)+.5)
             findings.push('overlap '+title(list[i])+' '+title(list[j]));
         }
         const bounds=[];
         for(const el of list){
           el.scrollIntoView({block:'center',behavior:'instant'});
           const r=el.getBoundingClientRect(),name=title(el);
           const point=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
           if(!el.contains(point))findings.push(name+' hit intercepted');
           if(r.left<insets.left-.5||r.top<insets.top-.5||r.right>innerWidth-insets.right+.5||
              r.bottom>innerHeight-insets.bottom+.5)findings.push(name+' outside safe bounds');
           if(r.height<44||r.width<44)findings.push(name+' under 44');
           if(el.tagName==='BUTTON'&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1))findings.push(name+' clipped text');
           if(el.tagName==='BUTTON'&&!el.innerText.trim()&&!el.getAttribute('aria-label'))findings.push(name+' missing name');
           bounds.push(r);
         }
         const min=k=>Math.floor(Math.min(...bounds.map(b=>b[k]))),max=k=>Math.ceil(Math.max(...bounds.map(b=>b[k])));
         return {px:getComputedStyle(root).fontSize,count:list.length,min:[min('width'),min('height')],
           extents:[min('left'),min('top'),max('right'),max('bottom')],findings};
       },insets);
       const line=[view,width+'×'+height,cut?'keyboard':'closed',result.px,result.count+' controls',
         'min '+result.min.join('×'),'bounds '+result.extents.join(',')].join(' ');
       if(result.findings.length)problems.push(line+' '+result.findings.join(', '));
       console.log(result.findings.length?'GAP':'PASS',line,...result.findings);
     }
   }
   await sizes(...profiles[0]);
 }
 for(const id of ['beginQuest','pause','adventures','ferry'])await tap(id);
 const old=await p.evaluate(async()=>{
   const v=AreaUI.vault,{digest,...source}=Area.copy(v.current.area);
   source.people.push({id:'npc.may',at:source.entry,name:'May',text:'A quiet visitor.'});
   const area=Area.read(Area.pack(source));
   v.commit(AreaStore.add(v.data,AreaStore.fresh(area)));
   return AreaStore.backup(v.current,'offline sample');
 });
 await p.reload();await p.waitForSelector('#areaAsk');
 for(const large of [false,true]){
   if(large){
     await tap('areaMenu');await tap('areaOptions');await tap('areaLarge');await active('areaLarge');
     await tap('areaBack');await active('areaOptions');await tap('areaResume');
   }
   assert.equal(await p.evaluate(()=>AreaUI.vault.data.large),large);
   const before=await mark();
   await tap('areaAsk');
   const field=p.getByRole('textbox',{name:'Your words',exact:true});
   await field.fill('I promise to return for the bell.');await select.selectOption('May');
   await active('areaText');const text=await field.inputValue();assert.match(text,/^@May,/);
   await measure('ask',true);
   assert.equal(await field.inputValue(),text);
   await p.evaluate(()=>window.briarBack());await active('areaAsk');assert.deepEqual(await mark(),before);
   await tap('areaAsk');assert.equal(await select.inputValue(),'May');assert.equal(await field.inputValue(),text);
   await tap('sendDM');await p.waitForSelector('#choice-1');
   assert.equal((await mark()).pending.action.id,'npc.may');
   await measure('confirm');
   await tap('choice-1');
   const after=await mark();assert.equal(after.actor,before.actor);assert.equal(after.memory.length,0);
   assert.equal(after.revision,before.revision+2);assert(!after.pending);
   await tap('areaMenu');await measure('menu');await tap('areaOptions');await measure('options');
   await tap('areaBack');await active('areaOptions');await tap('areaHome');await measure('shelf');
   const [pick]=await Promise.all([p.waitForEvent('filechooser'),tap('areaRestore')]);
   await pick.setFiles({name:'prior.json',mimeType:'application/json',buffer:Buffer.from(old)});
   await active('areaPass');await measure('legacy',true);
   await p.evaluate(()=>window.briarBack());
   const returned=await p.evaluate(()=>[AreaUI.screen,document.activeElement.id]);
   assert.equal(returned[0],'shelf');assert.deepEqual(await mark(),after);
   if(returned[1]!=='areaRestore')problems.push('legacy return focus '+returned[1]);
   console.log('TRACE',large?'large':'default','Ask → Back → Ask → cancel, revisions',before.revision,'→',after.revision,
     'same actor, recipient retained and no memory created. Legacy restore Back target',returned);
   await tap('resume-1');
 }
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-26-')),file=path.join(dir,'play.html');
 fs.writeFileSync(file,asset,{mode:0o600});
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
   p.setDefaultTimeout(7000);
   p.on('pageerror',e=>problems.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))problems.push('network')});
   console.log(local?'Local game SHA-256':'Signed 0.22 game SHA-256',sha(asset),'Chromium',browser.version());
   if(args.includes('--picker-only')||!args.includes('--turn')){
     await p.goto(pathToFileURL(file).href);
     if(args.includes('--picker-only'))await picker(p);
     else await reader(p);
   }
   if(args.includes('--turn')){
     if(args.includes('--picker-only'))await p.evaluate(()=>localStorage.clear());
     await require('./production-turn22.cjs')(p,pathToFileURL(file).href,profiles,problems);
   }
   assert.deepEqual(problems,[]);
 }finally{await browser.close();fs.unlinkSync(file);fs.rmdirSync(dir)}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
