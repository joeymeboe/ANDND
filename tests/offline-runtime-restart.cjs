'use strict';
// Check the same two-phase probe supplied to the Android host. This desktop
// trial closes the entire browser between commands, retaining a disposable
// profile only. It does not claim Android lifecycle or device measurements.
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const A=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const script=execFileSync(process.execPath,[require.resolve('./offline-runtime.cjs'),'--recover','--webview'],
 {encoding:'utf8',maxBuffer:12*1024*1024});
async function run(profile,phase){
 const context=await chromium.launchPersistentContext(profile,{
  executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--disable-background-networking','--no-sandbox'],
  offline:true,viewport:{width:320,height:640},serviceWorkers:'block'});
 try{
  let external=0;
  await context.route('**/*',r=>{
   if(r.request().url()==='https://fixture.invalid/')return r.fulfill({contentType:'text/html',body:'<!doctype html>'});
   external++;return r.abort();
  });
  const page=await context.newPage();
  await page.goto('https://fixture.invalid/');
  await page.addScriptTag({content:script});
  const result=await page.evaluate(phase=>globalThis.offlineRuntimeTrial(phase),phase);
  A.equal(result.matched,true);A.equal(external,0);
  return result;
 }finally{await context.close()}
}
async function main(){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-test-runtime-'));
 try{
  const start=await run(profile,'start'),restore=await run(profile,'restore');
  A.equal(start.storedBytes,restore.storedBytes);
  console.log(JSON.stringify({task:'42.1.3',environment:'disposable desktop Chromium profile, two launches',
   externalRequests:0,start,restore},null,2));
 }finally{fs.rmSync(profile,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e.stack.slice(-1100));process.exitCode=1});
