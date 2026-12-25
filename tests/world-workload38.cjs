// Combined W5/W6 comparison. Read the signed HTML, alter only disposable
// copies, and keep the candidate digest separate from the signed reference.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{pathToFileURL}=require('node:url');
const sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const {chromium}=require('playwright');
const blocks=process.argv.includes('--blocks');
const preview=blocks||process.argv.includes('--preview');
const signed=process.argv.includes('--signed39');
a(!signed||!preview);
const dir=path.join(__dirname,'../evidence/production/29');
const base=require('./pinned-android-html.cjs')('0.38'),prior=require('../evidence/production/29/trace38.json');
a.equal(sha(base),prior.game);
const limits=require('../evidence/production/29/limits31.json');
const workload=fs.readFileSync(path.join(__dirname,'production-workload.cjs'),'utf8');
a.equal(sha(workload),'153d8ad6a103f69c208eaf72ffb26e2355d5c39725c20bea7893c5af85462da5');
function proposal(tmp){
 const parts=base.split('\n;\n');
 if(preview){
   a.equal(sha(parts[32]),'8c41d04f2b68ed7ba40e9597b63abec43f854d3f31537f8768aaab85f684bbc3');
   parts[32]=fs.readFileSync(path.join(__dirname,'../game/minimap.js'),'utf8');
   a.equal(sha(parts[32]),'53f6a6d44f68c1955512300c9fc8297d7526df6c2e3696a8467b274c87be58d8');
 }
 const files=[[6,'renderer.js'],[37,'area-play.js'],[40,'area-store.js']];
 if(blocks)files.push([33,'square-ui.js']);
 for(const [n,file] of files)fs.writeFileSync(path.join(tmp,file),parts[n],{flag:'wx',mode:0o600});
 for(const [name,pin] of [
  ...(blocks?[['blocks38','7c35f036dfed6dc34c9334000a95849147e87a29edfa28f30bcf6fc2f11b19f2']]:[]),
  ['prefix38','5c9628d21fbf24e969f9b3a50c2ad55f6c15795c7a62bafbddd723c5970833db'],
  ['replay38','3a9909bcb20752dba12d8782097e3b7bd977c4a482929ea948cbdc548fdfc115'],
  ['decode38','970469ee1064ec173ca81508a830a05e45f6e5a4db4b182f0264a254f9d2edec']
 ]){
   const file=path.join(dir,name+'.patch');
   a.equal(sha(fs.readFileSync(file)),pin);
   execFileSync('patch',['--silent','--batch','--forward','--fuzz=0','-p2','-i',file],{cwd:tmp,timeout:5000});
   if(name==='prefix38')a.equal(sha(fs.readFileSync(path.join(tmp,'renderer.js'))),'7b95d31944bede8caad27868f0bb45cd5e4727d83d59ab25a1c6f375fd6980c3');
 }
 for(const [n,file] of files)parts[n]=fs.readFileSync(path.join(tmp,file),'utf8');
 a.equal(sha(parts[37]),'de444bd3cd4e0dcb627147180af00ca315ad103ab247109266ffec5a6382c695');
 a.equal(sha(parts[40]),'31b85b51cb75761dfc2f608e1b910d446394144edd352a9d4b763ce87e585a11');
 if(blocks)a.equal(sha(parts[33]),'71ba54e3b189740c4709d329771551ef9d6eca4b94cae61cf675ae37d5004e13');
 console.log('Combined renderer SHA-256',sha(parts[6]));
 return parts.join('\n;\n');
}
async function sample(html,check,tmp){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
    ...(signed?['--disable-background-networking']:[]),'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 try{
   const file=path.join(tmp,'isolated.html');
   if(fs.existsSync(file))a.equal(sha(fs.readFileSync(file)),sha(html));
   else fs.writeFileSync(file,html,{flag:'wx',mode:0o600});
   const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
   const result=await check.trace(page,pathToFileURL(file).href);
   result.chromium=browser.version();
   if(preview||signed)return result;
   // Compare the candidate's two decoder branches only after the frozen workload.
   const code=html.split('\n;\n')[6].match(/  function decodeGeometry\(source\)\{[\s\S]+?\n  \}/)[0];
   await page.addScriptTag({content:code});
   const arms=await page.evaluate(async()=>{
     const src=worldGeometry(),native=Uint8Array.fromBase64;
     const first=Math.min(...sceneMeta.meshes.filter(m=>['hero','baker','wolf'].includes(m.name)).map(m=>m.first));
     const rows=[];
     try{
       for(const decoder of [native,undefined]){
         Uint8Array.fromBase64=decoder;
         for(const offset of [0,first*16]){
           const chunk=src.slice(offset/3*4),start=performance.now(),bytes=decodeGeometry(chunk),ms=performance.now()-start;
           const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
           rows.push({length:bytes.length,offset,hash,ms:Math.round(ms*100)/100});
         }
       }
     }finally{Uint8Array.fromBase64=native}
     return {rows,supported:typeof native==='function'};
   });
   a(arms.supported);
   const binary=fs.readFileSync(path.join(__dirname,'../game/scene.bin'));
   for(const row of arms.rows){
     a.equal(row.hash,sha(binary.subarray(row.offset)));a.equal(row.length,binary.length-row.offset);
   }
   a.deepEqual(arms.rows.map(r=>r.length),[8991696,1481088,8991696,1481088]);
   console.log('PASS equal source bytes, direct then fallback, full and actor-only ms',arms.rows.map(r=>r.ms));
   return result;
 }finally{await browser.close()}
}
module.exports={proposal};
async function run(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'world-workload-'));
 try{
   const html=signed?require('./pinned-android-html.cjs')('0.39'):proposal(tmp),game=sha(html);
   const output=path.join(dir,signed?'../31/trace39.json':blocks?'blocks38.json':preview?'preview38.json':'combined38.json');
   const program=workload.slice(0,workload.indexOf('async function run()'))
    .replace(/^const \[apk,game\].*$/m,'const game='+JSON.stringify(game)+';');
   const checks=require('node:vm').compileFunction(program+'\nreturn {trace,audit}',['require'])(require);
   const files=[output];
   if(signed&&process.argv.includes('--median'))files.push(path.join(dir,'trace39-b.json'),path.join(dir,'trace39-c.json'));
   if(blocks&&process.argv.includes('--median'))files.push(path.join(dir,'blocks38-b.json'),path.join(dir,'blocks38-c.json'));
   const rows=[];
   for(const file of files){
     const cached=fs.existsSync(file);
     if(signed&&file===output)a(cached);
     const t=cached?JSON.parse(fs.readFileSync(file,'utf8')):await sample(html,checks,tmp);
     checks.audit(t);a.equal(t.game,game);a.equal(t.chromium,limits.chromium);a.notEqual(t.game,prior.game);
     if(!cached)fs.writeFileSync(file,JSON.stringify(t,null,2)+'\n',{flag:'wx'});
     rows.push(t);
   }
   console.log(signed?'PASS signed 0.39':'PASS isolated combination',game,'14 inputs and 13 checkpoints and writes, zero idle and hidden clears per trace');
   for(const [key,{limit}] of Object.entries(limits.budget)){
     const values=rows.map(t=>t[key]),mid=values.slice().sort((a,b)=>a-b)[Math.floor(rows.length/2)];
     const round=x=>Math.round(x*100)/100;
     console.log(key,...values.map(round),'median',round(mid),'limit',round(limit),mid<=limit?'within':'above');
   }
   console.log('Max observed JS heap including restore',Math.max(...rows.flatMap(t=>[t.peakSampledHeapBytes,...t.checkpoints.map(c=>c.heapBytes)])));
   console.log('HOLD provisional desktop only. No hardware or process peak acceptance.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
if(require.main===module)run().catch(e=>{console.error(String(e.stack).slice(0,650));process.exitCode=1});
