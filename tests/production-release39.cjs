// Limit the release delta to the reviewed files. Reuse the original pinned
// public route, one isolated offline profile and the prior timing thresholds.
'use strict';
const a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const sha=x=>createHash('sha256').update(x).digest('hex');
const pinned=require('./pinned-android-html.cjs');
const file=path.resolve(__dirname,'../ANDND-Play.html'),html=fs.readFileSync(file,'utf8');
const candidate=process.argv.includes('--candidate');
const game=sha(html);
if(!candidate)a(pinned('0.39')===html);
const source=fs.readFileSync(path.resolve(__dirname,'../evidence/production/31/source39.sha256'),'utf8');
a(source.startsWith(game+'  ANDND-Play.html\n'));
const parts=pinned('0.38').split('\n;\n');
a.equal(parts.join('\n;\n').split('ANDND · 0.38').length-1,2);
for(const [index,name] of [[6,'renderer'],[19,'board3d'],[32,'minimap'],[33,'square-ui'],
  [37,'area-play'],[40,'area-store'],[44,'atlas'],[45,'area-ui']]){
 const script=fs.readFileSync(path.resolve(__dirname,'../game/'+name+'.js'),'utf8');
 a(source.includes(sha(script)+'  game/'+name+'.js\n'));
 parts[index]=script.replace('__AREA_VERSION__','0.39');
}
a(parts.join('\n;\n').replaceAll('ANDND · 0.38','ANDND · 0.39')===html);
console.log('PASS',candidate?'candidate':'signed','0.39',game,'eight reviewed modules, two version labels, no other game changes.');
const input=fs.readFileSync(path.join(__dirname,'production-workload.cjs'),'utf8');
a.equal(sha(input),'153d8ad6a103f69c208eaf72ffb26e2355d5c39725c20bea7893c5af85462da5');
const body=input.slice(0,input.indexOf('async function run()'))
 .replace(/^const \[apk,game\]=.*$/m,'');
const {audit,trace}=require('node:vm').compileFunction(body+'\nreturn {audit,trace}',['require','game'])(require,game);
const out=path.resolve(__dirname,'../evidence/production/31/trace39.json');
async function measure(){
 const {chromium}=require('playwright');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:[
   '--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 try{
   const page=await browser.newPage({isMobile:true,hasTouch:true,offline:true,viewport:{width:320,height:568}});
   const t=await trace(page,pathToFileURL(file).href);
   t.chromium=browser.version();
   return t;
 }finally{await browser.close()}
}
(async()=>{
 const cached=fs.existsSync(out);
 const current=cached?JSON.parse(fs.readFileSync(out,'utf8')):await measure();
 const prior=require('../evidence/production/29/trace38.json');
 const limits=require('../evidence/production/29/limits31.json');
 audit(current);
 a.equal(current.chromium,limits.chromium);
 a.equal(current.chromium,prior.chromium);
 a.equal(current.game,game);a.equal(prior.game,sha(pinned('0.38')));
 a.deepEqual(current.checkpoints.map(x=>x.sha),prior.checkpoints.map(x=>x.sha));
 if(!cached)fs.writeFileSync(out,JSON.stringify(current,null,2)+'\n',{flag:'wx'});
 console.log('PASS',cached?'recorded':'new','offline trace, 14 inputs, 13 matching checkpoints and 13 writes. Idle and hidden clears',current.idleClears,current.hiddenClears);
 const round=n=>Math.round(n*10)/10;
 for(const [key,{limit}] of Object.entries(limits.budget))
   console.log(key,round(prior[key]),'to',round(current[key]),'limit',round(limit),current[key]<=limit?'within':'above');
 console.log('HOLD one desktop Chromium sample per release. No phone measurement or production acceptance.');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
