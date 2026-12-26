'use strict';
// C.3.1 · Keep the diagnostic workflow on isolated synthetic saves.
// Only read the same projected spelling and reasons the player receives.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const fixture=require('../tools/architecture_audit/journey/fixture53.cjs');
const cleric=(name,domain)=>K.adjust({...K.defaults('cleric'),name,picks:{'class-subclass':[domain]}});
const title=id=>id.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
function observe(large){
 localStorage.setItem('andnd.display.1',JSON.stringify({large,still:true}));
 window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
 const Native=window.Worker;
 window.Worker=class extends Native{
  constructor(...args){
   super(...args);
   this.addEventListener('message',({data})=>{
    if(data.value?.actions)window.proof={actor:data.value.actor,unavailable:data.value.unavailable||[]};
   });
  }
 };
}
async function test(kit,browser,where,width,domains,expected){
 const hero=width===320,actor=hero?'hero':'ally',height=hero?568:844;
 const draft=K.party(cleric('Rain',domains[0]),cleric('Elder',domains[1]));
 const raw=kit.makeSave({width,draft,commands:hero?[]:[v=>v.actions.find(a=>a.verb==='switch').id]});
 const {context,page}=await kit.install(browser,{raw,width,height,setup:c=>c.addInitScript(observe,hero)});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.name));page.setDefaultTimeout(12000);
 try{
  await page.locator('#session-resume-0').tap();
  await page.waitForFunction(()=>!!window.proof);
  const view=await page.evaluate(()=>window.proof);
  assert.equal(view.actor,actor);
  for(const [i,ids] of expected.entries())for(const id of ids){
   assert(view.unavailable.some(r=>r.actor===(i?'ally':'hero')&&r.id===id&&r.reason.includes('not implemented')),id+' reason');
   assert(!view.unavailable.some(r=>r.actor===(i?'hero':'ally')&&r.id===id),id+' wrong seat');
  }
  await page.locator('[data-oh=powers]').tap();
  const list=page.locator('.oh-panel .oh-content'),name=hero?'Rain':'Elder';
  const reason=list.locator('p').filter({hasText:name+' · '+title(expected[hero?0:1][0])+' ·'});
  await reason.scrollIntoViewIfNeeded();
  assert(await reason.isVisible());
  const visible=await reason.boundingBox();
  assert(visible.y>=0&&visible.y+visible.height<=height&&visible.x>=0&&visible.x+visible.width<=width);
  assert(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  assert.deepEqual(errors,[]);
  await page.screenshot({path:path.join(where,'cleric-'+width+'.png')});
  await page.locator('.oh-panel [data-oh=close]').tap();
  assert(!await list.count());
  console.log('PASS',width,actor,'unavailable spell explanations and return.');
 }catch(e){
  await page.screenshot({path:path.join(where,'diagnostic-'+width+'.png')}).catch(()=>{});
  throw e;
 }finally{await context.close()}
}
async function run(){
 const dir=path.resolve(process.argv[2]);
 assert(dir.startsWith(path.resolve(__dirname,'../private')+path.sep));
 const prior=process.env.ANDND_AUDIT_53;
 process.env.ANDND_AUDIT_53='1';
 let kit;
 try{kit=await fixture.prepare()}finally{
  if(prior===undefined)delete process.env.ANDND_AUDIT_53;
  else process.env.ANDND_AUDIT_53=prior;
 }
 const browser=await chromium.launch({executablePath:process.env.CHROME,
   args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const width=Number(process.argv[3]||0);
  if(!width||width===320)await test(kit,browser,dir,320,['nature','knowledge'],[['animal-friendship','speak-with-animals','ritual-speak-with-animals'],['command']]);
  if(!width||width===390)await test(kit,browser,dir,390,['tempest','trickery'],[['fog-cloud'],['charm-person']]);
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e.name,e.message.split('\n')[0].slice(0,125),e.stack.match(/creator5-phone.cjs:\d+/g));process.exitCode=1});
