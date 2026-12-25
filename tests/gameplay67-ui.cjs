'use strict';
// Two isolated offline assemblies. Swap the version offered under each existing
// test ID and check both heads and previous copies in a fresh touch context.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {chromium}=require('playwright');
const {assembleCatalog}=require('../game/build.cjs');
const {root}=require('../campaign/catalog66/index.cjs');
const {pin}=require('../campaign/compiler64/verify.cjs');
const control=require('../campaign/compiler64/control.json');
const cistern=require('./fixtures/gameplay67/cistern.json');
async function check(temp){
  for(const id of ['mine','death-house'])fs.cpSync(path.join(root,id),path.join(temp,id),{recursive:true});
  function install(pack,id=pack.id){
    const dir=path.join(temp,id);
    fs.mkdirSync(dir,{recursive:true});
    const data={...pack,id};
    fs.writeFileSync(path.join(dir,'pack.json'),JSON.stringify({...data,revision:pin(data)}));
    const credits=pack.version===2&&pack.id!=='reed'?'G&G by Louis Lucien, adapted under CC BY-SA 3.0.':'Original test.';
    fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({
      id,version:1,reader:'standard-2014',summary:pack.areas[0].text,credits
    }));
  }
  install(control);
  for(const id of ['vault','powder','cistern','reed'])install(require('./fixtures/gameplay67/'+id+'.json'));
  let html=assembleCatalog(temp);
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url='https://test.invalid/';
    await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
    const tap=s=>p.locator(s).first().tap();
    const session=id=>tap('#session-'+id);
    const resume='[id^="session-expedition-resume-"]';
    const saves=id=>p.evaluate(id=>Object.entries(localStorage)
      .filter(([k])=>k.startsWith('andnd.adventure.1.'+id+'.run.')).sort(),id);
    const snapshots=new Map();
    await p.goto(url);
    for(const [id,version,commands] of [['lantern',1,['keeper','key']],['cistern',2,['salvage','fill-5','pour-5']]]){
      await session('catalog-'+id);await session('expedition-build');
      await session('fighter');await session('save-draft');
      await p.reload();await session('catalog-'+id);
      await session('expedition-ready');await session('expedition-enter');
      for(const command of commands){
        await tap('[data-ui="actions"]:visible');
        await tap('[data-command="'+command+'"]:visible');
        await p.waitForFunction(({id,command})=>Object.entries(localStorage).some(([k,v])=>
          k.startsWith('andnd.adventure.1.'+id+'.run.')&&!k.endsWith('.previous')&&
          JSON.parse(v).world.commands.at(-1)===command),{id,command});
      }
      const bytes=await saves(id);
      assert.equal(bytes.length,2);
      for(const [k,v] of bytes){
        const {world}=JSON.parse(v);
        assert.equal(world.version,version);
        assert.deepEqual(world.commands,k.endsWith('.previous')?commands.slice(0,-1):commands);
      }
      snapshots.set(id,bytes);
      await p.reload();await session('catalog-'+id);await tap(resume);
      await p.locator('#mine65 canvas').first().waitFor();
      assert.deepEqual(await saves(id),bytes);
      await p.reload();
    }
    install(cistern,'lantern');install(control,'cistern');
    html=assembleCatalog(temp);
    for(const [id,bytes] of snapshots){
      await p.reload();await session('catalog-'+id);
      assert.match(await p.locator('main').innerText(),/original adventure version.*both copies have been kept/i);
      assert.equal(await p.locator(resume).count(),0);
      assert.deepEqual(await saves(id),bytes);
    }
    assert.deepEqual(errors,[]);
    console.log('3.3 + 3 · #66 touch assembly | v1 and v2 resumed, both version swaps explained, four save copies byte-identical');
  }finally{await browser.close()}
}
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-gameplay67-'));
check(temp).finally(()=>fs.rmSync(temp,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1});
