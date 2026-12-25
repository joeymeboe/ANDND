'use strict';
// One fresh worker per adapter. Capture direct data reads (including VM scripts)
// and CommonJS modules. No interception in the game or in the parent process.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const adapters=Object.freeze({
  classGrowth:()=>require('./classGrowth.cjs'),classPowers:()=>require('./classPowers.cjs'),
  characters:()=>require('./characters.cjs'),magic:()=>require('./magic.cjs'),
  preferences:()=>require('./preferences.cjs'),spells:()=>require('./spells.cjs'),
  quests:()=>require('./quests.cjs'),encounters:()=>require('./encounters.cjs')
});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=fs.readFileSync;
// The explicit encounter preview may read these immutable authoring inputs
// through the normal digest-checked House loaders. No player stores, journals
// or other private files can be used, even by a modified snapshot.
const surveys=new Set([
  ...['profiles','rules','inventory','conditions','perception'].map(k=>'private/campaigns/production-source/house/'+k+'43.json'),
  ...['full','proximity','fittings'].map(k=>'private/campaigns/production-maps/house43/'+k+'.json')
]);
function publicPath(file,encounters=false){
  const absolute=path.resolve(root,file),relative=path.relative(root,absolute);
  if(!(encounters&&surveys.has(relative))&&!/^(?:(?:game|campaign|evidence\/production)\/.*\.(?:js|cjs|json|ndjson|csv|md|sha256)|ROADMAP\.md)$/.test(relative)||
      fs.realpathSync(absolute)!==absolute)throw Error('Unexpected input to offline engine');
  return relative;
}
function fresh(inputs,encounters=false){
  try{
    return Object.keys(inputs).length>0&&Object.entries(inputs).every(([key,digest])=>
      publicPath(key,encounters)===key&&hash(read(path.join(root,key)))===digest);
  }catch{return false}
}
function collect(name){
  if(!Object.hasOwn(adapters,name))throw Error('Unknown builder');
  const files=new Map(),encounters=name==='encounters';
  function pin(file,content){
    const key=publicPath(file,encounters),sha=hash(content);
    if(files.has(key)&&files.get(key)!==sha)throw Error('Input changed during preview '+key);
    files.set(key,sha);
  }
  const capture=(file,...args)=>{
    if(typeof file!=='string')throw Error('Require named public inputs');
    publicPath(file,encounters);
    const value=read(file,...args);
    pin(file,value);
    return value;
  };
  fs.readFileSync=capture;
  let result;
  try{result=adapters[name]().build()}finally{fs.readFileSync=read}
  for(const file of Object.keys(require.cache))if(!files.has(path.relative(root,file)))pin(file,read(file));
  const inputs=Object.fromEntries([...files].sort(([a],[b])=>a<b?-1:a>b?1:0));
  if(!fresh(inputs,encounters))throw Error('Input changed during preview');
  return {node:process.version,inputs,rows:result.rows,summary:result.summary};
}
if(require.main===module){
  const {parentPort,workerData}=require('node:worker_threads');
  if(!parentPort)throw Error('Start the batch with run.cjs');
  parentPort.postMessage(JSON.stringify(collect(workerData)));
}
module.exports={adapters,root,hash,fresh};
