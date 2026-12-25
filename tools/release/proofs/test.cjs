'use strict';
process.umask(0o077);
process.env.ANDND_AUDIT_53='1';
const {capture}=require('../collect.cjs');
const {folder,json}=require('../prep-common.cjs');
const out='private/release-v2/proof/';
folder(out);
const delta=json('private/release165/delta.json');
if(process.argv[2]==='capture'){
 const run=require('node:fs').mkdtempSync(out+'run-')+'/';
 console.log(run);
 capture(delta,run,process.argv[3]==='long'?['100x3x390-sticky-150']:process.argv[3]==='short'?['10x1x390-sticky-150']:undefined).catch(e=>{console.error(e.message.slice(0,800));process.exitCode=1});
}
else {
 const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
 const {inspect,validate,choose,recipe,collect}=require('../collect.cjs');
 const {read,write}=require('../prep-common.cjs');
 const {hash}=require('../../../campaign/offline/sync/common.cjs');
 const [first,short,retry]=process.argv.slice(2);
 for(const run of [first,short,retry])assert(/^run-[A-Za-z0-9]{6}$/.test(run));
 const root=process.cwd(),dir=fs.mkdtempSync(out+'joint-');
 const base='private/release165/',run='run-sample',target=base+'auto/'+run+'/';
 const source=read('game/perf-delivery.js').toString();
 const html=read(out+first+'/client.html').toString();
 const before=html.replace("ANDND · 0.165'","ANDND · 0.164'").replace("r[54]=Number('165')","r[54]=Number('164')");
 const d={...delta,files:{},sourceChanges:[],changes:[],assetChanges:['ANDND-Play.html'],
  prior:{...delta.artifacts,'ANDND-Play.html':hash(before)}};
 const tuned=source.replace('limit=6','limit=5').replace('delay=2000','delay=3000').replaceAll('retry=4000','retry=5000');
 const cases=choose(d).cases;
 assert(!choose(d).movement);
 assert(choose(delta).movement);
 const unknown={...d,sourceChanges:['game/menu.js']};
 assert(!recipe(165,unknown,html));
 assert(!recipe(165,d,html+' '));
 const mixed={...d,sourceChanges:['game/menu.js','game/walk-debug.js']};
 assert(choose(mixed).movement&&!recipe(165,mixed,html));
 const tests=[];
 for(const r of [first,retry]){
  const row=json(out+r+'/100x3x390-sticky-150.json');
  const check=require('./check.cjs');
  const stats=check(row,false);
  tests.push({run:r,worstGap:stats.gaps[0].ms});
  if(stats.gaps[0].ms>=50)assert.throws(()=>check(row,true),/frame gap/);
 }
 for(const kind of choose(delta).cases)require('./check.cjs')(json(base+'trace/final/'+kind+'.json'));
 fs.mkdirSync(dir+'/'+target,{recursive:true});
 fs.mkdirSync(dir+'/'+base+'desktop');
 fs.mkdirSync(dir+'/game');
 fs.writeFileSync(dir+'/game/perf-delivery.js',tuned);
 for(const name of ['delta.json','plan.json','desktop/candidate.json'])fs.copyFileSync(base+name,dir+'/'+base+name);
 fs.writeFileSync(dir+'/'+target+'client.html',html);
 for(const [index,kind] of cases.entries()){
  const from=out+[first,short][index]+'/';
  assert.equal(hash(read(from+'client.html')),hash(html));
  for(const name of fs.readdirSync(from).filter(s=>s.startsWith(kind)))fs.copyFileSync(from+name,dir+'/'+target+name);
 }
 process.chdir(dir);
 const changes={...d,files:{'game/perf-delivery.js':hash(tuned)},sourceChanges:['game/perf-delivery.js']};
 assert.deepEqual(recipe(165,changes,html.replace(source,()=>tuned),()=>before),{name:'outbox',settings:{limit:5,delay:3000,retry:5000}});
 write(base+'delta.json',d);
 const report=inspect(165,d,run);
 write(base+'auto/report.json',report);
 const result=validate(165,d,report);
 assert(result.routine&&!result.movement);
 assert.throws(()=>validate(165,d,{...report,routine:true}));
 const file=target+cases[0]+'.json',raw=read(file);
 for(const change of [r=>r.cold.rev++,r=>r.worker='stale',r=>r.shots.pop(),r=>r.logs.errors.push('test')]){
  const row=JSON.parse(raw);change(row);write(file,row);
  assert.throws(()=>inspect(165,d,run));
 }
 fs.writeFileSync(file,raw);
 const shot=target+cases[0]+'-cold.png';
 fs.renameSync(shot,shot+'.held');
 assert.throws(()=>validate(165,d,report));
 fs.renameSync(shot+'.held',shot);
 collect(165).then(reused=>{
  assert.deepEqual(reused,result);
  process.chdir(root);
  write(dir+'/fixture.json',{syntheticPrior:true,tests,results:report.results,result});
  console.log(JSON.stringify({dir,tests,results:report.results}));
 });
}
