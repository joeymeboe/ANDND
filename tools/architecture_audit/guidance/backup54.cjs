'use strict';
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict'),hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const {prepare}=require('../journey/fixture53.cjs'),{chromium}=require('playwright');
const root='private/architecture-audit/5.4/ui';
async function run(width,kit,browser){
 const dir=path.join(root,'backup-'+width);fs.mkdirSync(dir,{recursive:true});
 const {context,page}=await kit.install(browser,{raw:null,width,height:700,setup:c=>c.addInitScript(()=>{
   window.ZeroLink={ready:()=>true,cancel(){},send(){return false}};
   localStorage.setItem('andnd.backup.73.andnd.expedition65.'+'a'.repeat(32),'s:'+'b'.repeat(64));
   localStorage.setItem('andnd.expedition65.run.1.'+'c'.repeat(32),'damaged');
 })});
 try{
  page.setDefaultTimeout(7000);
  await page.locator('#session-earlier').tap();
  const initial=await page.evaluate(()=>{
    window.calls=[];window.fail=false;
    if(typeof DMConnect.readBackup!=='function')throw Error('Export API absent');
    DMConnect.readBackup=(key,branch)=>LegacyRecovery.readBackup(key,branch,async q=>{
     if(q.op!=='expedition-backup'||q.v!==1)throw Error('Wrong request');
     calls.push([q.branch,q.run[0],q.offset]);
     if(window.pause)await new Promise(r=>window.releaseRead=r);
     const world={revision:'mine-2014-v1',version:1,party:[{},{}],seed:1,commands:[],expected:q.branch+' </textarea><input>'};
     const looks=[],raw=JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))});
     return {...q,status:q.op,sha:fail?'0'.repeat(64):Area.hash(raw),total:raw.length,chunk:btoa(raw)};
    });
    return JSON.stringify(localStorage);
  });
  const tap=id=>page.locator('#session-'+id).tap(),back=()=>page.keyboard.press('Escape');
  A.equal(await page.locator('#session-inspect-save-0').count(),0);
  A.equal(await page.locator('#session-inspect-save-1').count(),1);
  const shots={};
  for(const [i,branch,relation] of [[0,'current','No readable local copy.'],[1,'previous','Different copy. Kept separate.']]){
    await tap('backup-'+branch+'-'+i);
    const field=page.locator('#session-raw');A.equal(JSON.parse(await field.inputValue()).world.expected,branch+' </textarea><input>');
    A(await page.locator('body').innerText().then(s=>s.includes(relation)));
    A(await field.evaluate(e=>e.readOnly));
    shots[branch]=hash(await page.screenshot({path:path.join(dir,branch+'.png')}));
    await tap('select-save');A(await field.evaluate(e=>e.selectionEnd===e.value.length));await back();
  }
  await page.evaluate(()=>window.fail=true);await tap('backup-current-1');
  await page.waitForFunction(()=>document.getElementById('session-backup-status-1')?.textContent.includes('Nothing was replaced.'));
  await page.evaluate(()=>{window.fail=false;window.pause=true});
  await tap('backup-current-0');await page.waitForFunction(()=>window.releaseRead);await back();
  await page.evaluate(()=>window.releaseRead());await page.waitForSelector('#session-earlier');
  A.equal(await page.locator('#session-raw').count(),0);A.equal(await page.evaluate(()=>JSON.stringify(localStorage)),initial);
  const calls=await page.evaluate(()=>window.calls);A.deepEqual(calls,[['current','a',0],['previous','c',0],['current','c',0],['current','a',0]]);
  fs.writeFileSync(path.join(dir,'proof.json'),JSON.stringify({html:hash(kit.html),calls,shots,unchanged:true,badDigestRefused:true,staleReadDiscarded:true}));
  console.log('Backup export branches, missing and damaged local, tamper refusal and Back passed');
 }catch(e){console.log((await page.locator('body').innerText()).slice(0,380));throw e}
 finally{await context.close()}
}
(async()=>{
 const kit=await prepare(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{await run(Number(process.argv[2]),kit,browser)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
