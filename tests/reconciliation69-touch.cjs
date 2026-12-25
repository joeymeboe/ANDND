'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright');
const {interpret}=require('../campaign/interpretation68/index.cjs');
const {bridge}=require('../campaign/reconciliation69/bridge/index.cjs');
const {assembleCatalog}=require('../game/build.cjs');
const {root}=require('../campaign/catalog66/index.cjs');
const {create}=require('../game/pack-adventure66.js');

const text=`Room pier: Pier
Player: A chest sits beside the stairs.
Take brass key.
Search chest DC 1 WIS reveals stash.
Door to loft requires brass-key.
Room loft: Loft
Player: A beam crosses the ceiling.
Door to pier.
Goal: Reach the loft.`;
const grid=['.....','.....','.....','.....'];
const sheet={id:'tideway',title:'The old pier',start:'pier',rooms:{
  pier:{grid,spawn:[0,1]},loft:{grid,spawn:[3,1]}},
  points:{3:[2,0],4:[1,2],5:[4,1],8:[3,1],9:[0,0]}};
const plan={version:1,feet:5,entry:['pier',1,0],floors:[
  {id:'pier',layer:1,height:0,rows:grid,marks:{post:[1,4]}},
  {id:'loft',layer:2,height:1,rotation:90,rows:grid,marks:{post:[1,3]}}],
  stairs:[['pier',1,4],['loft',1,3]].map(at=>({id:'rise',at,direction:'both',feet:10})),
  inventory:[{id:'box',floor:'pier',kind:'chest',zone:[1,4,1,4],alternatives:[[2,2]]}],
  actions:[{id:'chest',prop:'box'}]};
function fixture(){
  const {revision}=interpret(text,{sheet});
  const review=interpret(text,{sheet,review:{revision,approve:true}});
  assert.deepEqual(review.questions,[]);
  const {reconcile}=require('../campaign/reconciliation69/index.cjs');
  const repaired=reconcile(plan,{placement:review.placement});
  assert.deepEqual(repaired.holds,[]);
  assert.deepEqual(repaired.plan.inventory[0].zone,[2,2,2,2]);
  assert.ok(repaired.changes.length);
  assert.throws(()=>bridge({...repaired,holds:[{}]},review),/Unresolved/);
  assert.throws(()=>bridge({...repaired,walkable:repaired.walkable.slice(1)},review),/Walkable cells/);
  assert.throws(()=>bridge({...repaired,labels:[]},review),/Stale source/);
  assert.throws(()=>bridge({...repaired,links:[{...repaired.links[0],requires:[]}]},review),/gate differs/);
  const {pack,interactions,geometry,placement}=bridge(repaired,review);
  assert.equal(pack.version,2);
  assert.equal(pack.areas[0].grid[2][2],'#');
  assert.deepEqual(interactions,[{id:'chest',area:'pier',prop:'box',footprint:[2,2],marker:[1,2]}]);
  assert.deepEqual(pack.links.map(l=>[l.from,l.at,l.to,l.arrival,l.requires]),[
    ['pier',[4,1],'loft',[3,1],['brass-key']],['loft',[3,1],'pier',[4,1],[]]]);
  const reader=create(pack),s=reader.start();
  assert.throws(()=>reader.act(s,pack.links[0].id),/Unavailable/);
  assert.throws(()=>reader.act(s,'walk:2:2'),/Unavailable/);
  console.log({geometry,placement,revision:pack.revision});
  return pack;
}
function assemble(dir,pack){
  for(const id of ['mine','death-house'])fs.cpSync(path.join(root,id),path.join(dir,id),{recursive:true});
  const sub=path.join(dir,pack.id);
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub,'pack.json'),JSON.stringify(pack));
  fs.writeFileSync(path.join(sub,'manifest.json'),JSON.stringify({version:1,id:pack.id,
    reader:'standard-2014',summary:pack.title,credits:'Offline control.'}));
  // Observe the existing projection. No drawing, pick or action overrides.
  const html=assembleCatalog(dir).replace('if(hit)markers.push',
    'if(hit)(window.visible69??={})[item.id]={area:v.areaId,x,y,r,at:item.at,scale};if(hit)markers.push');
  assert(html.includes('window.visible69'));
  return html;
}
async function journey(browser,html,pack,width){
  const url='https://offline.invalid/';
  const p=await browser.newPage({viewport:{width,height:width===320?690:844},hasTouch:true,isMobile:true});
  p.setDefaultTimeout(8000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
  const tap=selector=>p.locator(selector).first().tap();
  const home=()=>tap('#session-catalog-'+pack.id);
  const prefix='andnd.adventure.1.'+pack.id+'.run.';
  const read=()=>p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>
    k.startsWith(prefix)&&!k.endsWith('.previous'))[1],prefix);
  const reader=create(pack),canvas=p.locator('#mine65 canvas').first();
  await p.goto(url);await home();await tap('#session-expedition-ready');await tap('#session-expedition-enter');
  await canvas.waitFor();
  const commands=[],observed=[];
  async function choose(row){
    await p.waitForFunction(id=>window.visible69?.[id],row.id);
    const marker=await canvas.evaluate((c,id)=>{
      const {x,y,r,scale,area,at}=window.visible69[id];
      const data=c.getContext('2d').getImageData(x-r,y-r,2*r,2*r).data;
      let gold=0;
      for(let i=0;i<data.length;i+=4)if(data[i]===150&&data[i+1]===96&&data[i+2]===30)gold++;
      return {x:x/scale,y:y/scale,area,at,gold,renderer:c.dataset.renderer};
    },row.id);
    assert.equal(marker.renderer,'orbit');
    assert(marker.gold>=5,JSON.stringify(marker));
    assert.equal(marker.area,row.from??row.area);
    assert.deepEqual(marker.at,row.at);
    const {x,y}=marker;
    await canvas.tap({position:{x,y}});
    await tap('[data-command="'+row.id+'"]:visible');
    commands.push(row.id);
    await p.waitForFunction(({prefix,n})=>Object.entries(localStorage).some(([k,v])=>
      k.startsWith(prefix)&&!k.endsWith('.previous')&&JSON.parse(v).world.commands.length===n),{prefix,n:commands.length});
    const bytes=await read(),world=JSON.parse(bytes).world;
    assert.deepEqual(world.commands,commands);
    const s=reader.restore(world);
    assert.equal(s.areaId,row.to??row.area);
    if(row.to)assert.deepEqual(s.actors.find(a=>a.id===s.active).at,row.arrival);
    observed.push([row.id,Math.round(x),Math.round(y),marker.gold,s.areaId]);
    return bytes;
  }
  await choose(pack.events[0]);
  await choose(pack.items[0]);
  const saved=await choose(pack.links[0]);
  await p.reload();await home();await tap('[id^="session-expedition-resume-"]');
  await canvas.waitFor();assert.equal(await read(),saved);
  await choose(pack.links[1]);
  await p.waitForFunction(()=>window.visible69?.['door-5']?.area==='pier');
  assert.deepEqual(errors,[]);
  console.log({width,observed,resume:true});
  await p.close();
}
async function run(){
  const pack=fixture();
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd69-'));
  try{
    const html=assemble(dir,pack);
    const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    try{for(const width of [320,390])await journey(browser,html,pack,width)}
    finally{await browser.close()}
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e);process.exitCode=1});
