'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {read,json,write,folder}=require('./prep-common.cjs');
const {hash}=require('../../campaign/offline/sync/common.cjs');
const policy=require('../architecture_audit/guidance/release.cjs');
const check=require('./proofs/check.cjs');
const saves={
 1:['private/barovia-open-world/implementation157/capture-input/deck.json','c1d09c669467ad1639b28a1a134103061aa37a60c552c9007e4f8edccc01b7a3'],
 3:['private/release163/view/run.json','186909776788e96824aba8c214ba72940b70e33d0b282224a260bf5285f6e1f7']
};
function choose(d){
 const changed=[...new Set([...Object.keys(d.files),...d.changes,...d.sourceChanges])];
 const movement=policy.movement(d);
 return {movement,changed,cases:['10x1x320-free-150',movement?'100x3x390-sticky-150':'10x1x390-sticky-150']};
}
// Cross-check new entry points on every build with the app recorder.
// Exercise the recorder and transport only when their inputs can change.
function diagnostics(d,out,capture){
 if(!d.sources?.['game/app-trace.js'])return;
 const files=['tests/diagnostics-coverage.cjs'],{changed}=choose(d);
 if(changed.some(f=>/app-trace|walk-debug|perf-delivery|session-zero44|zero-link44|house-offline|offline\/(?:worker|loading)|offline\/runtime\/entry/.test(f))){
  files.push('tests/diagnostics-input.cjs','tests/diagnostics-report.cjs');
  if(changed.some(f=>/perf-delivery|session-zero44|zero-link44|walk-debug/.test(f)))files.push('tests/performance-delivery.cjs');
 }
 const inputs=[...files,'tests/diagnostics-surfaces.json','tools/diagnostics-coverage.cjs','tools/performance-report.cjs'];
 const expected={client:d.artifacts['ANDND-Play.html'],worker:d.artifacts['house-worker.js'],
  checks:files,inputs:Object.fromEntries(inputs.map(f=>[f,hash(read(f))]))};
 if(capture){
  for(const file of files)require('node:child_process').execFileSync(process.execPath,[file],{stdio:'pipe'});
  write(out+'diagnostics.json',expected);
 }
 return expected;
}
async function capture(delta,out,cases=choose(delta).cases){
 const kit=await require('../architecture_audit/journey/fixture53.cjs').prepare();
 assert.equal(hash(kit.html),delta.artifacts['ANDND-Play.html']);
 assert.equal(hash(kit.worker),delta.artifacts['house-worker.js']);
 assert.equal(kit.pack.manifest.generation,delta.artifacts.generation);
 const inputs={};
 for(const kind of cases){
  const rate=kind.split('x')[1];
  inputs[rate]=read(...saves[rate]).toString();
 }
 fs.writeFileSync(out+'client.html',kit.html,{flag:'wx',mode:0o600});
 await require('./proofs/replay.cjs')(kit,out,cases,inputs);
}
const outbox=require('./proofs/outbox.cjs');
const tools=['tools/release/collect.cjs','tools/release/proofs/check.cjs','tools/release/proofs/replay.cjs',
 'tools/release/proofs/outbox.cjs','tests/room-journey.cjs','tools/architecture_audit/journey/fixture53.cjs'];
function previous(n,d){
 const html=require('node:child_process').execFileSync('unzip',['-p','ANDND-0.'+(n-1)+'.apk','assets/ANDND-Play.html'],{maxBuffer:64*1024*1024});
 assert.equal(hash(html),d.prior['ANDND-Play.html']);
 return html.toString();
}
function recipe(n,d,html,getPrevious=previous){
 const {changed}=choose(d),a=d.artifacts,p=d.prior;
 if(d.runtimeChanged||d.changes.length||['house-worker.js','runtime','desktop','generation'].some(k=>a[k]!==p[k]))return null;
 let normalized=html.replace('ANDND · 0.'+n+"'",'ANDND · 0.'+(n-1)+"'")
  .replace("r[54]=Number('"+n+"')","r[54]=Number('"+(n-1)+"')");
 if(!changed.length)return hash(normalized)===p['ANDND-Play.html']?{name:'version'}:null;
 const file='game/perf-delivery.js';
 if(changed.length!==1||changed[0]!==file||!d.files[file])return null;
 const source=read(file,d.files[file]).toString();
 if(!outbox.settings(source)||!normalized.includes(source))return null;
 const prior=getPrevious(n,d),at=normalized.indexOf(source);
 const old=prior.slice(at,prior.length-(normalized.length-at-source.length));
 if(!outbox.settings(old)||old===source||hash(normalized.replace(source,()=>old))!==p['ANDND-Play.html'])return null;
 return {name:'outbox',settings:outbox.exercise(source)};
}
function inspect(n,delta,run){
 policy.identity(n);
 assert(/^run-[A-Za-z0-9]{6}$/.test(run));
 const base=policy.directory(n),dir=base+'auto/'+run+'/';
 const pins={},load=name=>{
  const raw=read(dir+name);pins[dir+name]=hash(raw);return raw;
 };
 const raw=read(base+'delta.json'),plan=read(base+'plan.json');
 assert.deepEqual(JSON.parse(raw),delta);
 assert.equal(hash(plan),delta.plan);
 assert.equal(JSON.parse(plan).code,n);
 assert.equal(JSON.parse(plan).inputs,delta.inputs);
 assert.deepEqual(json(base+'desktop/candidate.json').artifacts,delta.artifacts);
 const html=load('client.html');
 assert.equal(hash(html),delta.artifacts['ANDND-Play.html']);
 assert(html.includes('ANDND · 0.'+n+"'"));
 const {cases,movement}=choose(delta),results=[];
 const expected=diagnostics(delta,dir,false);
 if(expected)assert.deepEqual(JSON.parse(load('diagnostics.json')),expected,'Diagnostics inputs changed');
 for(const kind of cases){
  const row=JSON.parse(load(kind+'.json'));
  assert.equal(row.kind,kind);
  assert.equal([row.n,row.rate,row.width].join('x')+'-'+row.mode+'-150',kind);
  assert.equal(row.client,delta.artifacts['ANDND-Play.html']);
  assert.equal(row.worker,delta.artifacts['house-worker.js']);
  assert.equal(row.source,saves[row.rate][1]);
  const shots=row.mode==='free'?['walking','rest','stopped','cold']:['rest','cold'];
  assert.deepEqual(row.shots.map(s=>s.file),shots.map(s=>kind+'-'+s+'.png'));
  for(const {file,sha} of row.shots){
   const png=load(file);
   assert.equal(hash(png),sha);
   assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   assert.equal(png.readUInt32BE(16),row.width);
   assert.equal(png.readUInt32BE(20),row.width===320?700:844);
  }
  const result=check(row,movement);
  results.push({kind,fromRelease:result.fromRelease,firstFrame:result.onFirst,gap:result.gaps[0].ms,queue:result.queue,cold:result.cold});
 }
 return {n,run,delta:hash(raw),pins,tools:Object.fromEntries(tools.map(k=>[k,hash(read(__dirname+'/../../'+k))])),
  movement,results,recipe:recipe(n,delta,html.toString())};
}
function validate(n,delta,report){
 const file=policy.directory(n)+'auto/report.json';
 assert.deepEqual(json(file),report);
 const verified=inspect(n,delta,report.run);
 assert.deepEqual(report,verified,'Changed proof or checks');
 const {movement,recipe,pins}=verified;
 const summary='Offline 320 and 390 px journeys, Stop and cold restoration'+
  (movement?', including 100 steps and first-frame response':'')+(recipe?.name==='outbox'?', diagnostic queue persistence and retry':'')+'.';
 return {files:[file,...Object.keys(pins)],summary,movement,routine:!!recipe,
  reason:recipe?'Covered '+recipe.name+' update.':'Independent review needed for changed visuals or behavior outside automatic coverage.'};
}
async function collect(n){
 policy.identity(n);
 const base=policy.directory(n),dir=base+'auto/',file=dir+'report.json';
 const delta=json(base+'delta.json');
 if(fs.existsSync(file))return validate(n,delta,json(file));
 assert(!fs.existsSync(base+'review/build.json'),'Build already reviewed');
 folder(dir);
 const path=fs.mkdtempSync(dir+'run-');
 diagnostics(delta,path+'/',true);
 await capture(delta,path+'/');
 const report=inspect(n,delta,path.slice(dir.length));
 write(file,report);
 return validate(n,delta,report);
}
if(require.main===module){
 process.umask(0o077);
 process.env.ANDND_AUDIT_53='1';
 assert(process.argv.length===3&&/^[1-9]\d*$/.test(process.argv[2]));
 collect(+process.argv[2]).then(v=>console.log(JSON.stringify(v))).catch(e=>{
  console.error('Offline release proof failed. Inspect the private auto directory and check '+(e.stack?.match(/(?:collect|check|replay|outbox)\.cjs:\d+/)?.[0]||'candidate inputs')+'.');
  process.exitCode=1;
 });
}
module.exports={choose,recipe,capture,inspect,validate,collect};
