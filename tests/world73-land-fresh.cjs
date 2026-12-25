'use strict';
// Original test-only adventure. Compile a fresh measured sheet and furnishings
// through Forge, then let the catalog verify and build the actual offline app.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {compile,survey}=require('../campaign/forge63/compile.cjs');
const {sha,verify}=require('../campaign/compiler64/verify.cjs');
const {extract}=require('../campaign/world72/source.cjs');
const {root,catalog}=require('../campaign/catalog66/index.cjs');
const {assembleCatalog}=require('../game/build.cjs');
const {install}=require('./room-journey.cjs'),{measure,accept}=require('./world73-land-game.cjs');
const {chromium}=require('playwright');
const base=path.resolve(__dirname,'../private/world73/land');
const results=path.resolve(__dirname,'../evidence/production/world73/land');
const source=(id,text)=>({id,text,sha256:sha(text)});
const url='https://appassets.androidplatform.net/ANDND-Play.html';
const crossing={relief:.68,water:[[0,6],[1,6],[2,6],[3,6]],bridges:[[2,6]]};
function original(land=crossing){
 const id='ember-mail';
 const rows=['###########','###########','###########','###########','##......###','##.###....#','##.#...####','#....######','###########'];
 const plan={version:1,feet:5,entry:['path',7,2],floors:[{id:'path',layer:1,height:0,rows,land}],
   actions:[{id:'parcel',verb:'inspect',at:['path',7,4]},{id:'courier',verb:'inspect',at:['path',4,6]}]};
 const chart=source('ridge',JSON.stringify(plan)),m=survey(chart.id,chart.text);
 const furniture=[];
 const fit=(x,y,w,h,label)=>{
   for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)furniture.push({map:chart.id,floor:'path',x:i,y:j,label,blocks:true});
 };
 fit(3,0,5,4,'House');fit(0,3,2,2,'Tent');fit(3,5,2,1,'Wagon');fit(7,6,1,1,'Campfire');
 const raw='In a crooked post road camp, retrieve the sealed correspondence, deliver it to the messenger, then depart by the upper bend.';
 const spec={version:1,id,title:'The Ember Mail',start:m.entry[0],
   sources:[chart,source('raw',raw),source('furniture',JSON.stringify(furniture))],
   surveys:[{id:'ridge',bindings:{parcel:'packet',courier:'deliver'}}],
   rooms:m.rooms.map(r=>({...r,source:'raw:1',name:'Ash Post',text:'The mail road curls uphill past a weathered wagon.'})),
   links:[],actions:[
     {id:'packet',kind:'item',name:'Red packet',at:m.actions[0].at,source:'raw:1'},
     {id:'deliver',kind:'talk',name:'Hill runner',text:'The runner tucks the letter under her cloak and waves you onward.',requires:['packet'],at:m.actions[1].at,source:'raw:1'},
     {id:'goal',kind:'goal',name:'Leave by the upper bend',requires:['deliver'],at:m.locate(['path',5,9]),source:'raw:1'}],
   requirements:[{id:'mail',source:'raw:1',records:['packet','deliver','goal']}]};
 const result=compile(spec);assert.deepEqual(result.holds,[]);
 const pack=verify(result.pack);
 return {pack,data:extract(pack,spec)};
}
function installPack(tmp,directory){
 for(const builtin of ['mine','death-house'])fs.cpSync(path.join(root,builtin),path.join(tmp,builtin),{recursive:true});
 if(directory==='--ember'){
   const {pack,data}=original(),id=pack.id;
   const folder=path.join(tmp,id);fs.mkdirSync(folder);
   for(const [name,obj] of Object.entries({manifest:{version:1,id,reader:'standard-2014',summary:'Carry a letter through Ash Post.',credits:'Original offline test.'},pack,world:data}))
     fs.writeFileSync(path.join(folder,name+'.json'),JSON.stringify(obj));
   return id;
 }
 assert(directory,'Supply a campaign directory or --ember');
 const dir=path.resolve(directory),id=path.basename(dir);
 assert(/^[a-z][a-z0-9_-]{0,63}$/.test(id)&&!['mine','death-house'].includes(id),'Expected a standard campaign folder named for its ID');
 const files=fs.readdirSync(dir,{withFileTypes:true});
 assert(files.every(f=>f.isFile()&&['pack.json','world.json','interiors.json','manifest.json'].includes(f.name)),'Only regular compiled pack, manifest and optional world and interior JSON files are accepted');
 const folder=path.join(tmp,id);fs.mkdirSync(folder);
 for(const {name} of files)fs.copyFileSync(path.join(dir,name),path.join(folder,name));
 return id;
}
function connectivity(entry){
 const {pack,environment}=entry;
 const rooms=new Set([pack.start]);
 for(const id of rooms)for(const l of pack.links)if(l.from===id)rooms.add(l.to);
 const report={rooms:rooms.size,cells:0,anchors:0};
 for(const room of pack.areas){
   assert(rooms.has(room.id),'No directed route to '+room.id);
   const area=environment.areas[room.id],walls=new Set(area.walls.map(String)),seen=new Set([String(room.spawn)]);
   for(const key of seen){
     const [x,y]=key.split(',').map(Number);
     for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
       if(room.grid[y+dy]?.[x+dx]==='.'&&!walls.has(String([x,y,dx,dy]))&&!walls.has(String([x+dx,y+dy,-dx,-dy])))seen.add(String([x+dx,y+dy]));
     }
   }
   assert.equal(seen.size,area.cells.length,'Disconnected floor in '+room.id);
   for(const [key,a] of Object.entries(area.anchors)){
     assert(seen.has(String(a.at)),'Unreachable anchor '+key);
     report.anchors++;
   }
   report.cells+=seen.size;
 }
 return report;
}
function readPlan(file){
 if(!file)return null;
 const plan=JSON.parse(fs.readFileSync(file,'utf8'));
 assert(Array.isArray(plan)&&plan.every(c=>typeof c==='string'&&/^[a-zA-Z0-9_:-]+$/.test(c)),'Plan must be a JSON array of command IDs');
 return plan;
}
async function run(tmp,out,report,directory,plan,benchmark){
 const t=performance.now();
 report.stage='input';
 const id=report.id=installPack(tmp,directory),prefix='andnd.adventure.1.'+id+'.run.';
 report.timingMs.compile=Math.round(performance.now()-t);
 report.stage='catalog';
 const start=performance.now();
 const entry=catalog(tmp).find(c=>c.id===id);
 assert(entry&&entry.reader==='standard-2014','No standard campaign found');
 const {pack}=entry,area=entry.environment.areas[pack.start];
 const runtime=require('../game/pack-adventure66.js').create(pack);
 report.revision=pack.revision;report.cells=area.cells.length;report.fittings=area.objects.map(o=>o.role||o.kind).sort();
 if(benchmark){
   assert.deepEqual(report.fittings,['fire','house','tent','wagon']);
   assert.deepEqual(area.land,{bounds:[0,0,11,9],...crossing});
   const geometry=require('../game/world72-geometry.js');
   const terrain=geometry.chunks(area,null,entry.environment.assets).find(c=>c.min[0]===0&&c.min[1]===6);
   const deck=terrain.build(0);
   assert(deck.xyz.some(([x,y,z])=>x===2&&y===6&&z===-.23));
   assert(deck.xyz.some(([x,y,z])=>x>1&&x<2&&y>6&&y<7&&z<0));
   const refused=[];
   for(const [reason,changes] of Object.entries({unbridgedRoad:{bridges:[]},dryDeck:{water:[]},blockedDeck:{bridges:[[1,6],[2,6]]},
     outside:{water:[[11,6]]},duplicate:{water:[[1,6],[1,6]]},badRelief:{relief:2},fitting:{water:[[3,5]],bridges:[]}})){
     const modified=original({...crossing,...changes});
     assert.throws(()=>require('../campaign/world72/index.cjs').environment(modified.pack,modified.data),/Invalid landscape/);
     refused.push(reason);
   }
   report.land={...area.land,refused};
 }
 report.stage='connectivity';report.connectivity=connectivity(entry);
 const html=assembleCatalog(tmp);report.client=sha(html);
 report.timingMs.catalogAndAssembly=Math.round(performance.now()-start);
 report.stage='browser';
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block'});
 const errors=[];p.setDefaultTimeout(9000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await p.addInitScript(install);await p.addInitScript(measure);
 const tap=s=>p.locator(s).first().tap();
 const menu=()=>tap('#session-catalog-'+id);
 const wait=async()=>{
   await p.waitForSelector('#session-room[data-renderer=orbit] .rv-board:visible');
   await p.waitForFunction(()=>!!roomJourney.lens()&&!!window.landFrame&&!document.querySelector('.oh-walking'));
   assert.equal(await p.locator('#mine65').count(),0);
 };
 const read=()=>p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>k.startsWith(prefix)&&!k.endsWith('.previous'))?.[1],prefix);
 const view=async()=>runtime.view(runtime.restore(JSON.parse(await read()).world));
 async function shot(name){
   report.stage='frame '+name;
   await wait();
   const state=await view();
   const frame=await p.evaluate(()=>({...landFrame,renderer:document.querySelector('#session-room').dataset.renderer,size:[innerWidth,innerHeight]}));
   frame.screenshot='fresh-'+name+'.png';
   report.views[name]=frame;
   await p.screenshot({path:path.join(out,frame.screenshot)});
   accept(frame,!entry.environment.areas[state.areaId].outdoor);
 }
 function offers(state){
   const props=state.actions.filter(c=>c.at&&c.kind!=='walk'&&state.mode==='explore');
   for(const c of props){
     const anchor=entry.environment.areas[state.areaId].anchors[c.id];
     assert(anchor&&String(anchor.at)===String(c.at),'Unbound interaction '+c.id);
     assert(c.path?.length&&c.path.every(([x,y],i)=>state.grid[y]?.[x]==='.'&&(!i||
       Math.abs(x-c.path[i-1][0])+Math.abs(y-c.path[i-1][1])===1)),'Invalid approach '+c.id);
   }
   report.offers.push({area:state.areaId,commands:props.map(c=>c.id),walks:state.actions.filter(c=>c.kind==='walk').length,locked:state.locked?.length??0});
   return props;
 }
 async function walk(state,requested){
   const choices=state.actions.filter(c=>c.kind==='walk'&&(!requested||c.id===requested)&&
     !state.actors.some(a=>String(a.at)===String(c.at))&&!state.props.some(a=>String(a.at)===String(c.at)));
   const selected=await p.evaluate(rows=>{
     for(const row of rows){
       const [x,y]=roomJourney.project([row.at[0]+.5,row.at[1]+.5,0]);
       if(document.elementFromPoint(x,y)?.matches('.rv-board'))return {...row,x,y};
     }
   },choices.sort((a,b)=>a.path.length-b.path.length).map(({id,at})=>({id,at})));
   assert(selected,'No visible unoccupied walk destination without an interaction marker');
   return selected;
 }
 async function action(cmd,point){
   report.stage='command '+cmd;
   const t=performance.now(),old=await read(),state=await view();
   const legal=state.actions.find(c=>c.id===cmd);
   assert(legal,'Missing prerequisite or unavailable command '+cmd);
   if(legal.kind==='walk'){
     const {x,y}=point||await walk(state,cmd);
     await p.touchscreen.tap(x,y);
   }else{
     assert(/^[a-zA-Z0-9_:-]+$/.test(cmd)&&legal.at&&state.mode==='explore','Expected an exploration offer');
     await tap('[data-oh=all]:visible');await tap('[data-command="'+cmd+'"]:visible');
   }
   await p.waitForFunction(([key,raw])=>Object.entries(localStorage).some(([k,v])=>k.startsWith(key)&&!k.endsWith('.previous')&&v!==raw),[prefix,old],{timeout:9000+legal.path.length*600});
   const saved=JSON.parse(await read()).world.commands.at(-1);
   assert.equal(saved.id??saved,cmd);
   report.commands.push({id:cmd,steps:legal.path.length-1,ms:Math.round(performance.now()-t)});
 }
 async function resume(){
   report.stage='restart';
   const prior=await read(),before=await view(),reload=performance.now();
   await p.reload();await menu();await tap('[id^=session-expedition-resume-]');await wait();
   assert.equal(await read(),prior);assert.deepEqual(await view(),before);report.exactResume=true;
   report.timingMs.resume=Math.round(performance.now()-reload);
   await shot('resumed');
 }
 try{
   const launch=performance.now();
   await p.goto(url);await menu();await tap('#session-expedition-ready');await tap('#session-expedition-enter');await wait();
   report.timingMs.start=Math.round(performance.now()-launch);
   await shot('start');
   const initial=await view();offers(initial);
   if(benchmark)assert(!initial.actions.some(c=>c.id==='deliver'));
   report.stage='choose walk';
   const chosen=await walk(initial,plan?.[0]?.startsWith('walk:')?plan.shift():undefined);
   await action(chosen.id,chosen);
   report.stage='choose interaction';
   const legal=offers(await view());
   const nearest=legal.sort((a,b)=>Number(['encounter','objective'].includes(a.kind))-Number(['encounter','objective'].includes(b.kind))||a.path.length-b.path.length)[0];
   const commands=plan||[nearest?.id];
   assert(commands.length&&commands[0],'No reachable interaction is offered after walking');
   for(const cmd of commands){
     if(cmd==='resume'){await shot('runner');await resume();continue}
     await action(cmd);
   }
   assert(report.commands.some(c=>!c.id.startsWith('walk:')),'Need an interaction in addition to movement');
   if(!report.exactResume){await shot('interaction');await resume()}
   const final=await view();offers(final);report.complete=final.complete;
   if(benchmark||commands.includes('goal'))assert(report.complete,'Goal not completed');
   assert.deepEqual(errors,[]);report.stage='finished';report.pass=true;
 }catch(e){
   await p.screenshot({path:out+'/fresh-diagnostic.png'}).then(()=>report.diagnostic='fresh-diagnostic.png').catch(()=>{});throw e;
 }finally{await browser.close()}
}
async function main(){
 const [mode,directory,file,...extra]=process.argv.slice(2),benchmark=!mode;
 fs.mkdirSync(base,{recursive:true});fs.mkdirSync(results,{recursive:true});
 const out=benchmark?base:fs.mkdtempSync(path.join(base,'campaign-'));
 const receipt=benchmark?path.join(results,'fresh.json'):path.join(out,'report.json');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-accept-'));
 const report={pass:false,stage:'plan',commands:[],offers:[],timingMs:{},views:{}},t=performance.now();
 try{
   assert(benchmark||mode==='campaign'&&!extra.length,'Use campaign PACK_DIRECTORY|--ember [PLAN.json]');
   const plan=benchmark?['walk:3:7','packet','deliver','resume','goal']:readPlan(file);
   await run(tmp,out,report,benchmark?'--ember':directory,plan,benchmark);
 }catch(e){
   report.error=e.message.slice(0,500);process.exitCode=1;
 }finally{
   fs.rmSync(tmp,{recursive:true,force:true});
   report.timingMs.total=Math.round(performance.now()-t);
   fs.writeFileSync(receipt,JSON.stringify(report,null,2)+'\n');
   console.log(report.pass?'Passed':'Failed',report.stage,receipt);
 }
}
main().catch(e=>{console.error(e.message.slice(0,180));process.exitCode=1});
