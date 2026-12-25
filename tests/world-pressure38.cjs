// Reuse the previous disposable local quota and renderer interruption
// fixtures on the new reconstruction path. Never point this at a profile.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const sha=body=>require('node:crypto').createHash('sha256').update(body).digest('hex');
const host=process.argv.includes('--host39');
a(host!==process.argv.includes('--blocks'));
let html;
if(host){
 html=require('./pinned-android-html.cjs')('0.39');
}else{
 const {proposal}=require('./world-workload38.cjs');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'world-pressure-'));
 try{html=proposal(tmp)}finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
const gameHash=sha(html);
a.equal(gameHash,host?'7345555884c00c750f1c2a7841dc14c16faf66c13014c0a525c70bef1d1d4b9f':'cd063c4b3cd0e0212b3437053189dad9c88cd59aa1641c475163ef95c9afc224');
const file=path.join(__dirname,'production-pressure31.cjs');
const src=fs.readFileSync(file,'utf8');
a.equal(sha(src),'72216f1b24af25776cc681ce0d7d040b658562b0408482edaa2c6c47f68e2ed6');
const stub=src.slice(src.indexOf('const url='),src.indexOf('async function run()'));
const api=require('node:vm').compileFunction("'use strict';\n"+stub+'\nreturn {storage,travel,status:()=>phase}',
 ['require','assert','html','fs'],{filename:file})(require,a,html,fs);
const parts=process.argv.slice(2).filter(s=>s!=='--blocks'&&s!=='--host39');
a(parts.length&&parts.every(s=>s==='--storage'||s==='--travel'));
(async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
   '--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   console.log('Isolated public HTML',gameHash,Buffer.byteLength(html),'bytes',browser.version());
   if(parts.includes('--storage'))await api.storage(browser);
   if(parts.includes('--travel'))await api.travel(browser);
   console.log('PASS no script errors or external requests.');
 }finally{await browser.close()}
})().catch(e=>{
 console.error('HALT',api.status(),e.name,e.stack?.match(/(?:pressure31|pressure38)\.cjs:\d+/g)?.slice(0,4));process.exitCode=1;
});
