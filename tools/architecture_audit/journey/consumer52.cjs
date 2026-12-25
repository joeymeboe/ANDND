'use strict';
// Offline acceptance harness. Only the trust root in the disposable copy is
// replaced. No project approval, real desktop, release tool or key is used.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {deflateSync,crc32}=require('node:zlib'),{spawnSync}=require('node:child_process');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const json=JSON.stringify;
function png(width,scene){
 const num=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
 function chunk(kind,data){
  const body=Buffer.concat([Buffer.from(kind),data]);
  return Buffer.concat([num(data.length),body,num(crc32(body))]);
 }
 const height=2*width,pixels=Buffer.alloc(height*(width+1),scene);
 for(let y=0;y<height;y++)pixels[y*(width+1)]=0;
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',Buffer.concat([num(width),num(height),Buffer.from([8,0,0,0,0])])),
  chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
function run(){
 const root=fs.realpathSync(fs.mkdtempSync(path.join(require('node:os').tmpdir(),'andnd-policy52-')));
 const project=path.resolve(__dirname,'../../..'),tests=[];
 const file=id=>{const p=path.resolve(root,id);assert(p.startsWith(root+path.sep));return p};
 const write=(id,v)=>{const p=file(id);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,v)};
 const original=id=>fs.readFileSync(path.join(project,id),'utf8');
 const yes=(name,f)=>{f();tests.push({name,expected:'allow',actual:'allow'})};
 const no=(name,f,re)=>{assert.throws(f,re);tests.push({name,expected:'refuse',actual:'refuse'})};
 const saved=process.env.ANDND_AUDIT_53;delete process.env.ANDND_AUDIT_53;
 try{
  const tools='tools/architecture_audit/guidance/',audit='private/architecture-audit/',approval=audit+'5.5/';
  const c={contracts:{movement:{}},capability:{move:{group:'action',authority:'movement'}},
   checkFindings:{'tests/path.cjs':['movement'],'tests/other.cjs':['storage']},findings:[{id:'walk'}]};
  const contract=hash(json(c));
  write(audit+'5.1/contracts.json',json(c));
  const supplement={base:contract,checks:{'tests/extra.cjs':{findings:[1]}},union:3};
  const extension=hash(json(supplement));
  write(audit+'5.4/code/bell-requirements.json',json(supplement));
  write('tests/extra.cjs','// additional consumer');
  const extra={checks:{'tests/probe.cjs':{findings:[17]}},union:4};
  write(audit+'5.4/ui/supplement.json',json(extra));
  write('tests/probe.cjs','// supplemental desktop consumer');
  write(tools+'gate.cjs',original(tools+'gate.cjs')
    .replace(/const additions='[0-9a-f]{64}'/,"const additions='"+hash(json(extra))+"'")
    .replace(/const extension='[0-9a-f]{64}'/,"const extension='"+extension+"'").replace(/const contract='[0-9a-f]{64}'/,"const contract='"+contract+"'"));
  for(const id of [tools+'policy.cjs','android/publish.py','android/check-artifact.py','campaign/mapmaking/v2/release/catalog.cjs'])write(id,original(id));
  write('tools/handoffs/sample.py','# synthetic');write('game/path.js','// synthetic');
  write('tests/path.cjs','// sampled');write('tests/other.cjs','// separate');
  write('android/AndroidManifest.xml','<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="io.joey.briarwick" android:versionName="8.9" android:versionCode="89"/>');
  // Model the native inspector at the final dry-run boundary only.
  write('tests/release-audit.py','def inspect(apk, tools):\n    return (89, "8.9")\n');
  // Empty synthetic catalog after withdrawal. Isolate physical registrations.
  write('campaign/room-build/visibility/index.cjs','module.exports={}');
  write('campaign/mapmaking/v2/floor-audit.cjs','exports.transfers=()=>({issues:[]})');
  write('campaign/dm-house-crossings43.cjs','module.exports={}');
  write('campaign/combat-space.cjs','exports.read=()=>({})');
  const gate=require(file(tools+'gate.cjs')),C=require(file('campaign/mapmaking/v2/release/catalog.cjs'));
  const index={},trust={},publish=()=>{write(approval+'decisions.json',json(index));write(tools+'trust.json',json(trust))};
  const seed=hash('test'),base=gate.current();
  const owners={movement:{owner:'path',digest:seed,consumers:{street:'path',house:'path'}}};
  function proof(bytes){const id=hash(bytes);write(approval+'proofs/'+id,bytes);return id}
  const record=id=>proof(json({id,observed:'synthetic',verified:true}));
  const full=gate.full({...c,checkFindings:{...c.checkFindings,'tests/extra.cjs':[1],'tests/probe.cjs':[17]}}),entries=(v,fn)=>Object.fromEntries(Object.entries(v).map(([id,x],i)=>[id,fn(id,x,i)]));
  const item=(id,criterion)=>({status:'passed',criterion,proof:record(id)});
  const body={owners,entitlements:entries(full.entitlements,(id,authority)=>({authority,status:'usable',proof:record(id),
   action:'walk',offer:'walk',executed:'walk',control:'walk',expected:seed,persisted:seed,resumed:seed})),
   checks:entries(full.checks,item),journeys:entries(full.journeys,item),
   screens:entries(full.screens,(id,criterion,i)=>({status:'passed',actualClient:true,inspected:true,criterion,proof:proof(png(Number(id.split('/')[0]),i+1))}))};
  Object.assign(body.checks['tests/other.cjs'],{status:'unaffected',reason:'Unchanged independent reader'});
  function approve(scope,artifacts={},request={}){
   const plan={scope,inputs:base,author:'synthetic-writer',reviewer:'synthetic-reviewer',owners,...full,artifacts};
   const bytes=json({...plan,...body,review:'Synthetic consumer fixture only',approved:true});
   const receipt=hash(bytes);write(approval+'receipts/'+receipt+'.json',bytes);
   const decision={contract,requirements:plan,receipt,selection:hash(json(request))};
   if(scope.startsWith('handoff/'))decision.handoffProof=request.proof;
   index[scope]=decision;trust[scope]=hash(json(decision));publish();
  }
  const gateAt=(stage,request)=>gate.requireGate(stage,request);
  for(const stage of ['assembly','worker']){
   approve(stage);yes('authorized early '+stage+' without future outputs',()=>gateAt(stage));
  }
  const hand={task:'component',writer:'synthetic-writer',reviewer:'synthetic-reviewer',manifest:base,proof:hash('version and checks')};
  approve('handoff/component',{},hand);
  yes('independent handoff consumes scoped receipt',()=>gateAt('handoff',hand));
  no('stale handoff checks',()=>gateAt('handoff',{...hand,proof:seed}),/Stale handoff/);
  const client='ANDND-Play.html',apk='ANDND-8.9.apk',target='private/zerotier44/release89a/campaign/session-zero44.cjs';
  const zip=spawnSync('python3',['-I','-c',`import zipfile,sys,io
b=io.BytesIO()
with zipfile.ZipFile(b,'w') as z:
 for name in ('ANDND-Play.html','house-worker.js'):
  z.writestr(zipfile.ZipInfo('assets/'+name),b'synthetic')
sys.stdout.buffer.write(b.getvalue())`],{cwd:root,env:{PATH:process.env.PATH}});
  assert.equal(zip.status,0);
  write(client,'synthetic client');write(apk,zip.stdout);write(target,'// synthetic service');
  const artifact=id=>({[id]:hash(fs.readFileSync(file(id)))});
  approve('package',artifact(client));yes('package consumes client proof',()=>gateAt('package'));
  write(client,'changed');no('changed client',()=>gateAt('package'),/Changed output/);write(client,'synthetic client');
  approve('publish',artifact(apk));
  const publisher=()=>spawnSync('python3',['-B',file('android/publish.py'),'--publish',file(apk),'--dry-run'],
    {cwd:root,encoding:'utf8',env:{PATH:process.env.PATH,HOME:root,ANDROID_HOME:file('sdk')}});
  yes('publisher consumes selected APK proof in dry run',()=>{const r=publisher();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/DRY RUN/)});
  write(apk,Buffer.concat([zip.stdout,Buffer.from('changed')]));
  const denied=publisher();assert.notEqual(denied.status,0);
  assert.match(denied.stderr,/CalledProcessError:.*gate\.cjs.*publish/);
  no('publisher refuses changed APK',()=>gateAt('publish',{file:apk,sha:artifact(apk)[apk]}),/Different signed package/);
  write(apk,zip.stdout);
  const stage=['release88a','release89a'];
  approve('stage',{},stage);
  yes('reviewed desktop stage request',()=>gateAt('stage',stage));
  no('changed stage argument',()=>gateAt('stage',[...stage,true]),/Different deployment/);
  const select={from:'release88a',to:'release89a'};
  approve('select',artifact(target),select);yes('approved desktop selection',()=>gateAt('select',select));
  no('different desktop target',()=>gateAt('select',{...select,to:'release90'}),/Different deployment/);
  write(target,'changed');no('changed desktop',()=>gateAt('select',select),/Changed output/);write(target,'// synthetic service');
  const dir=file('fixtures/catalog'),rooms={one:seed},expected=C.hash(rooms),head=C.hash({});
  const reset=()=>{write('fixtures/catalog/current.json',json({version:2,head:expected,previous:head,rooms}));write('fixtures/catalog/indexes/'+head+'.json','{}')};
  const selection={directory:dir,expected,head};reset();
  approve('catalog',{},selection);
  yes('catalog writer consumes reviewed withdrawal',()=>assert.equal(C.publish(dir,{one:null},{one:null},expected).head,head));
  reset();no('catalog decision cannot authorize rollback',()=>C.rollback(dir,expected),/No independent decision/);
  approve('rollback',{},selection);
  yes('catalog rollback consumes reviewed target',()=>assert.equal(C.rollback(dir,expected).head,head));
  const held=approval+'proofs/'+body.checks['tests/other.cjs'].proof;
  const prior=fs.readFileSync(file(held));write(held,'changed');
  no('changed reused unaffected proof',()=>gateAt('package'),/unverified/);
  fs.unlinkSync(file(held));no('missing proof',()=>gateAt('package'),/ENOENT/);write(held,prior);
  const screen=body.screens['320/arrival'],valid=screen.proof;
  screen.proof=proof(png(320,1).subarray(0,25));approve('package',artifact(client));
  no('truncated image with reviewed byte locator',()=>gateAt('package'),/unverified screens/);
  screen.proof=valid;approve('package',artifact(client));
  index.package.requirements.author='changed';publish();
  no('changed untrusted decision',()=>gateAt('package'),/Unpinned/);
  write('game/path.js','// changed');no('changed source versus receipt',()=>gateAt('select',select),/Stale review/);
  return tests;
 }finally{
  if(saved===undefined)delete process.env.ANDND_AUDIT_53;else process.env.ANDND_AUDIT_53=saved;
  fs.rmSync(root,{recursive:true,force:true});
 }
}
module.exports={run};
if(require.main===module)console.log(json(run()));
