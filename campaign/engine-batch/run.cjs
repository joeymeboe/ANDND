'use strict';
// Desktop authoring only. Each named snapshot is immutable and has no game authority.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Worker}=require('node:worker_threads');
const {parseArgs}=require('node:util');
const {adapters,root,hash,fresh}=require('./worker.cjs');
const {report,validate,byId}=require('./report.cjs');
const defaultStore=path.join(root,'private','engine-batch');
// The detailed class jobs overlap the general character inventory. They
// remain opt-in, as does the separate private encounter preview.
const names=Object.keys(adapters).filter(name=>!['encounters','classGrowth','classPowers'].includes(name));
const snapshotName=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/.test(s);
function destination(store,name){
  assert(snapshotName(name),'Use a simple lowercase batch name');
  return path.join(store,name);
}
function read(store,name){
  const dir=destination(store,name),file=path.join(dir,'snapshot.json');
  assert(fs.realpathSync(file)===file&&fs.realpathSync(path.join(dir,'SHA256SUMS'))===path.join(dir,'SHA256SUMS'),
    'Expected a local snapshot');
  const raw=fs.readFileSync(file);
  const pin=fs.readFileSync(path.join(dir,'SHA256SUMS'),'utf8').split('\n')[0];
  assert.equal(pin,hash(raw)+'  snapshot.json','Snapshot changed, use intact evidence');
  const {version,parts}=JSON.parse(raw);
  assert.equal(version,1);
  for(const [engine,part] of Object.entries(parts)){
    assert(Object.hasOwn(adapters,engine));
    validate(engine,part);
  }
  return parts;
}
function save(store,name,archive,results){
  const dir=destination(store,name);
  fs.mkdirSync(store,{recursive:true,mode:0o700});
  assert(fs.realpathSync(store)===store,'Expected local directory');
  // The exclusive directory is also the lock. Seal the snapshot last, so
  // interruptions cannot leave a readable, partially written baseline.
  fs.mkdirSync(dir,{mode:0o700});
  const files={'snapshot.json':archive,'summary.json':results.summary,'queue.json':results.groups,
    'delta.json':results.delta,'impact.json':results.links,'progression.json':results.growth};
  const sums=[];
  for(const [key,value] of Object.entries(files)){
    if(value===null)continue;
    const bytes=JSON.stringify(value,null,key==='snapshot.json'?0:2)+'\n';
    fs.writeFileSync(path.join(dir,key),bytes,{flag:'wx',mode:0o600});
    sums.push(hash(bytes)+'  '+key);
  }
  fs.writeFileSync(path.join(dir,'SHA256SUMS'),sums.join('\n')+'\n',{flag:'wx',mode:0o600});
}
async function worker(name){
  const text=await new Promise((resolve,reject)=>{
    const task=new Worker(path.join(__dirname,'worker.cjs'),{workerData:name});
    let result;
    task.once('message',message=>{result=message});
    task.once('error',reject);
    task.once('exit',code=>code||!result?reject(Error('Builder terminated')):resolve(result));
  });
  const part=validate(name,JSON.parse(text));
  part.rows.sort(byId);
  return part;
}
function reusable(part){
  const scope=part&&['encounters','quests'].find(id=>Object.hasOwn(part.inputs,'campaign/engine-batch/'+id+'.cjs'));
  return !!part&&part.node===process.version&&fresh(part.inputs,scope);
}
async function run({only=names,saveAs,from,target=5,store=defaultStore,build=worker}={}){
  assert([5,12,20].includes(target),'Invalid diagnostic level target');
  assert(only.length&&only.every(n=>Object.hasOwn(adapters,n))&&new Set(only).size===only.length,'Check builder selection');
  if(saveAs!==undefined)assert(!fs.existsSync(destination(store,saveAs)),'Use a fresh batch name');
  const previous=from===undefined?{}:read(store,from);
  const parts={},failed={},rebuilt=[],reused=[];
  const completed=await Promise.all(only.map(async name=>{
    try{
      if(reusable(previous[name]))return {name,part:previous[name],cached:true};
      return {name,part:validate(name,await build(name))};
    }catch(error){return {name,error:String(error.message||error).slice(0,320)}}
  }));
  // For concurrent work, do not pin results compiled against different file
  // generations in one pass. Fail only the affected engine.
  for(const {name,part,error,cached} of completed){
    if(error){failed[name]=error;continue}
    if(!reusable(part)){failed[name]='Inputs changed during the batch. Rebuild this engine.';continue}
    parts[name]=part;
    (cached?reused:rebuilt).push(name);
  }
  const results=report(parts,previous,target);
  const summary={version:1,from:from??null,only,rebuilt,reused,failed,
    builders:results.summary,issueGroups:results.groups.length,
    progression:results.growth?.summary??null,
    spellJoin:results.links?{joinedWith:results.links.owners,changed:results.links.impacts.length,
      missing:results.links.dangling.length,withoutEffectPolicy:results.links.unrepresented.length}:null,
    metrics:Object.fromEntries(Object.entries(parts).map(([name,p])=>[name,p.summary]))};
  results.summary=summary;
  if(saveAs!==undefined)save(store,saveAs,{version:1,parts},results);
  return results;
}
async function main(){
  const {values:v}=parseArgs({options:{only:{type:'string'},save:{type:'string'},from:{type:'string'},
    target:{type:'string'},help:{type:'boolean'}}});
  if(v.help)return console.log('node campaign/engine-batch/run.cjs [--only '+Object.keys(adapters).join(',')+'] [--save NAME] [--from NAME] [--target 5|12|20]');
  const {summary:s}=await run({only:v.only?.split(','),saveAs:v.save,from:v.from,target:Number(v.target??5)});
  console.log(JSON.stringify(s,null,2));
  if(Object.keys(s.failed).length||s.spellJoin?.missing||s.spellJoin?.withoutEffectPolicy)process.exitCode=1;
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1});
module.exports={run,read,reusable,defaultStore};
