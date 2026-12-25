// Reuse the original frozen route without changing the shared version selector.
// The signed public page, browser profile and storage exist only in a temp directory.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto'),vm=require('node:vm');
const input=fs.readFileSync(path.join(__dirname,'production-workload.cjs'),'utf8');
assert.equal(crypto.createHash('sha256').update(input).digest('hex'),
  '153d8ad6a103f69c208eaf72ffb26e2355d5c39725c20bea7893c5af85462da5');
const version=process.argv.includes('--candidate38')?'0.38':'0.36';
const workload=input.slice(0,input.indexOf('async function run()')).replace(/^const version=.*$/m,`const version='${version}';`);
const {trace,audit}=vm.compileFunction(workload+'\nreturn {trace,audit}',['require'])(require);
const limits=require('../evidence/production/29/limits31.json');
async function sample(){
 const os=require('node:os'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
 const html=require('./pinned-android-html.cjs')(version);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-world-')),file=path.join(dir,'fixture.html');
 let browser;
 try{
   fs.writeFileSync(file,html,{mode:0o600});
   browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
     '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
   const t=await trace(p,pathToFileURL(file).href);
   t.chromium=browser.version();
   return t;
 }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
(async()=>{
 const pathOut=path.join(__dirname,`../evidence/production/29/trace${version.slice(2)}.json`);
 const exists=fs.existsSync(pathOut);
 const t=exists?JSON.parse(fs.readFileSync(pathOut,'utf8')):await sample();
 audit(t);
 assert.equal(t.chromium,limits.chromium);
 if(!exists)fs.writeFileSync(pathOut,JSON.stringify(t,null,2)+'\n',{flag:'wx'});
 console.log('PASS signed',version,'• 14 inputs • 13 checkpoint hashes and writes • idle/hidden clears',t.idleClears,t.hiddenClears);
 for(const [key,{limit}] of Object.entries(limits.budget))
   console.log(key,Math.round(t[key]*100)/100,'limit',Math.round(limit*100)/100,t[key]<=limit?'within':'above');
 console.log('HOLD single desktop sample only. No physical counter or median acceptance.');
})().catch(e=>{console.error(e.stack.slice(0,800));process.exitCode=1});
