// Branch 3. The default preference checks need neither a DOM nor the asset
// compiler. --ui uses the current assembled client and only disposable drafts.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),source=fs.readFileSync(root+'/game/hero-appearance.js','utf8');
const sha=data=>crypto.createHash('sha256').update(data).digest('hex');
function preferences(){
 const storage=new Map(),local={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const registry={items:{satchel:'Satchel',badge:'Badge',belt:'Belt',pack:'Pack'},styles:{wayfarer:'Wayfarer'},
   itemSlots:{satchel:'chest',badge:'chest',belt:'waist',pack:'back'}};
 const factory=vm.compileFunction(source+'\nreturn HeroAppearance;',['HeroAssets','localStorage','HeroEquipment','module']);
 const H=factory(registry,local),play='4'.repeat(32),body={...H.describe('wayfarer'),build:2,hair:3,hairColor:5};
 const old={...body,v:2,item:'satchel'},multi={...body,v:3,items:['badge','belt','pack'],hidden:['main','body']};
 for(const value of ['auto','ranger',body,old,multi])a.deepEqual(H.value(value),value);
 const input={...multi,items:['pack','badge','belt'],hidden:['body','main']};
 const edit=H.describe(input);a.deepEqual(edit,multi);
 edit.items.pop();edit.hidden.pop();a.equal(input.items.length,3);a.equal(input.hidden.length,2);
 a.equal(H.value({...old,item:'retired'}).style,'wayfarer');
 let reads=0;
 const getter=Object.defineProperty([],'0',{get(){reads++;return 'pack'},enumerable:true});
 const invalid=[
   {items:['badge','satchel']},{items:['pack','pack']},{items:['gone']},{items:[42]},{items:new Array(2)},
   {items:getter},{get items(){reads++;return []}},{hidden:['main','main']},{hidden:['chest']},
   {hidden:['unearned']},{hidden:'body'},{hidden:Object.assign([],{gear:'invented'})},
   {hidden:[null]},{item:'badge'},{gear:[{slot:'main',id:'invented'}]},{items:['constructor']},
   {items:['__proto__']},{items:['toString']},{[Symbol()]:1}
 ];
 for(const extra of invalid){
   const bad=Object.defineProperties({...multi},Object.getOwnPropertyDescriptors(extra));
   a.equal(H.value(bad),'auto');
 }
 a.equal(reads,0);
 const rows={hero:{base:'warrior',pick:multi},ally:{base:'wizard',pick:old}};
 a(H.write(play,rows));a.deepEqual(factory(registry,local).read(play),rows);
 const pristine=storage.get('andnd.appearance.1.'+play),ally={actor:'ally',role:'wizard',companion:{role:'fighter'}};
 a.deepEqual(H.models(play,ally),[old,multi]);
 const equipment={party:v=>v.loadouts,compose:(model,gear)=>({model,gear})};
 const paired=factory(registry,local,equipment),main=[{id:'blade',slot:'main'}],armor=[{id:'plate',slot:'body'}];
 const expected=[{model:old,gear:main},{model:multi,gear:armor}];
 a.deepEqual(paired.models(play,{...ally,loadouts:[main,armor]}),expected);
 a.deepEqual(paired.models(play,{actor:'hero',loadouts:[armor,main]}),expected.slice().reverse());
 a.deepEqual(paired.models(play,{actor:'enemy'}),[]);
 a.deepEqual(paired.models(play,{actor:'hero'})[0].gear,[]);
 a.equal(storage.get('andnd.appearance.1.'+play),pristine);
 a.equal(storage.size,1);a(!pristine.includes('"gear"'));
 const stale=paired.read(play),current=paired.read(play);
 current.hero.pick='ranger';a(paired.write(play,current));a(!paired.write(play,stale));
 a.deepEqual(paired.read(play).ally.pick,old);
 console.log('PASS wardrobe preference versions 1–3, both seats, detached edits, '+invalid.length+' invalid picks, stale write and gear separation');
}
preferences();

async function phones(){
 process.env.ANDND_AUDIT_53='1';
 const {chromium}=require('playwright');
 const dir=path.join(root,'private/character-builder-v2/chat4');
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const html=require('../game/build.cjs').assemble(),anchor=' return {home,act,back,cleanup};';
 a.equal(html.split(anchor).length,2);
 // Only a readback hook. Enter and edit using the actual new-party screen.
 const client=html.replace(anchor,' window.wardrobeRead=()=>({pick:creator.appearance(),sheet:creator.submission()});\n'+anchor);
 const report={client:sha(html),sources:{},results:[]};
 for(const key of ['hero-appearance.js','creator.css','hero-assets.js','hero-equipment.js','room-hero.js','hero-styles.js','creator-ui.js'])
   report.sources[key]=sha(fs.readFileSync(path.join(root,'game',key)));
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/andnd157/browser',
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 async function run(width){
   const height=width===320?568:844,url='https://wardrobe.invalid/';
   const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,offline:true,serviceWorkers:'block'});
   const errors=[],pictures={},tests={width,height,pictures};
   p.on('pageerror',e=>errors.push(e.name));p.setDefaultTimeout(6000);
   await p.route('**/*',r=>r.request().url()===url?r.fulfill({body:client,contentType:'text/html'}):r.abort());
   const el=selector=>p.locator(selector),tap=selector=>el(selector).tap();
   const go=name=>tap('#session-'+name),tab=k=>tap('[data-tab="'+k+'"]');
   const select=(id,k)=>el('#hero-'+id).selectOption(k),read=()=>p.evaluate(()=>wardrobeRead());
   const settle=()=>p.evaluate(()=>new Promise(res=>requestAnimationFrame(()=>requestAnimationFrame(()=>res()))));
   async function snap(label){
     await settle();
     const layout=await p.evaluate(()=>{
       const g=k=>document.querySelector(k),bounds=node=>node.getBoundingClientRect();
       const root=g('#hero-studio'),canvas=g('#hero-figure'),panel=g('.hs-options');
       const rows=[g('.ar-page'),root,panel],targets=Array.from(root.querySelectorAll('button,select')).filter(e=>e.getClientRects().length);
       const clipped=targets.some(t=>bounds(t).width<43.9||bounds(t).height<43.9);
       const controls=targets.filter(t=>!panel.contains(t)).map(bounds);
       const overlap=controls.some((b,i)=>controls.slice(i+1).some(c=>Math.min(b.right,c.right)>Math.max(b.left,c.left)+1&&
          Math.min(b.bottom,c.bottom)>Math.max(b.top,c.top)+1));
       return {overflow:rows.some(e=>e.scrollWidth>e.clientWidth+1),clipped,overlap,
         scroll:rows[0].scrollHeight-rows[0].clientHeight,optionScroll:panel.scrollHeight-panel.clientHeight,
         height:canvas.clientHeight,rendering:!g('#hero-fallback').getClientRects().length&&canvas.width>0};
     });
     const img=await p.screenshot({path:path.join(dir,label+'-'+width+'.png')});
     pictures[label]={...layout,sha256:sha(img)};
     a(layout.rendering&&!layout.overflow&&!layout.clipped&&!layout.overlap&&layout.scroll===0,JSON.stringify(layout));
   }
   async function actor(){
     await settle();
     const {x,y,width:w,height:h}=await el('#hero-figure').boundingBox();
     return sha(await p.screenshot({clip:{x:x+54,y:y+4,width:w-108,height:h-54}}));
   }
   try{
     await p.goto(url);await go('new');await go('fighter');
     await el('#session-name').fill('River');await go('switch-ally');
     await el('#session-class').selectOption('paladin');await el('#session-name').fill('Vesper');
     await go('preview');
     const start=await read();a(start.sheet);
     await go('model-ally');await select('appearance','wayfarer');await select('item','sun-satchel');
     await tap('#hero-apply');const old=await read();
     a.equal(old.pick.ally.pick.v,2);a.deepEqual(old.sheet,start.sheet);
     await go('model-ally');a.equal(await el('#hero-item').inputValue(),'sun-satchel');
     await select('item-waist','wayfinder-belt');await select('item-back','trail-pack');
     await select('item','star-brooch');a.equal(await el('#hero-item-waist').inputValue(),'wayfinder-belt');
     await tap('#hero-front');await snap('outfit');
     await tab('gear');
     tests.slots=await el('[data-hide]').evaluateAll(es=>es.map(x=>x.dataset.hide));
     a(tests.slots.includes('main')&&tests.slots.includes('body'),JSON.stringify(tests.slots));
     await snap('gear');
     const original=await actor();
     await tap('[data-inspect="main"]');a.notEqual(await actor(),original);
     await tap('[data-inspect="main"]');a.equal(await actor(),original);
     await tap('[data-hide="main"]');const hidden=await actor();a.notEqual(hidden,original);
     await tap('[data-hide="body"]');a.notEqual(await actor(),hidden);
     await tap('[data-hide="body"]');a.equal(await actor(),hidden);
     await snap('hidden');
     await tap('#hero-before');a.equal(await el('#hero-item').inputValue(),'sun-satchel');
     await tap('#hero-before');a.equal(await actor(),hidden);
     await tap('#hero-apply');const edited=await read(),v=edited.pick.ally.pick;
     a.deepEqual(edited.sheet,start.sheet);a.deepEqual(edited.pick.hero,start.pick.hero);
     a.equal(v.v,3);a.deepEqual(v.hidden,['main']);a.deepEqual(v.items,['star-brooch','wayfinder-belt','trail-pack']);
     a(!Object.hasOwn(v,'gear'));
     await go('model-ally');await tap('#hero-reset');await tap('#areaBack');
     a.deepEqual((await read()).pick,edited.pick);
     await go('model-hero');await tab('gear');await tap('[data-hide="body"]');await tap('#hero-apply');
     const both=await read();a.deepEqual(both.sheet,start.sheet);a.deepEqual(both.pick.ally,edited.pick.ally);
     a.deepEqual(both.pick.hero.pick.hidden,['body']);
     await go('save-draft');await p.reload();await go('new');await go('resume-draft');
     a.deepEqual((await read()).pick,both.pick);
     await go('model-build');await tab('gear');a.equal(await actor(),hidden);
     await tap('[data-hide="main"]');a.equal(await actor(),original);
     await tap('#areaBack');a.deepEqual((await read()).pick,both.pick);a.deepEqual(errors,[]);
     Object.assign(tests,{versions:[2,3],multi:true,visibleChange:true,compare:true,resetCancel:true,restore:true,unchangedSheet:true});
     return tests;
   }catch(e){
     console.error('Wardrobe UI',width,errors,JSON.stringify(tests));
     await p.screenshot({path:path.join(dir,'review-'+width+'.png')});throw e;
   }finally{await p.close()}
 }
 try{
   for(const w of [320,390])if(!process.env.WIDTH||Number(process.env.WIDTH)===w){
     report.results.push(await run(w));console.log('PASS wardrobe creator, inspection, gear and draft restore at '+w);
   }
   a(report.results.length);
   fs.writeFileSync(path.join(dir,'ui'+(process.env.WIDTH||'')+'.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
 }finally{await browser.close()}
}
if(process.argv.includes('--ui'))phones().catch(e=>{console.error(e.stack?.slice(0,740));process.exitCode=1});
