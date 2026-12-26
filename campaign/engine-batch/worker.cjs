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
// Both registered campaigns open the same fixed survey reader. Keep the
// narrow encounter list unchanged and permit only that reader for quests.
const {houseSources,houseMaps}=require('../playtesting70/inputs.json');
if(![...houseSources,...houseMaps].every(s=>typeof s==='string'&&/^[a-z]+$/.test(s)))throw Error('Invalid source list');
const registered=new Set([
  ...houseSources.map(k=>'private/campaigns/production-source/house/'+k+'43.json'),
  ...houseMaps.map(k=>'private/campaigns/production-maps/house43/'+k+'.json'),
  'private/campaigns/production-maps/intro.andnd'
]);
function publicPath(file,scope){
  const absolute=path.resolve(root,file),relative=path.relative(root,absolute);
  const allowed=scope==='quests'?registered.has(relative):scope==='encounters'&&surveys.has(relative);
  if(!allowed&&!/^(?:(?:game|campaign|evidence\/production)\/.*\.(?:js|cjs|json|ndjson|csv|md|sha256)|ROADMAP\.md)$/.test(relative)||
      fs.realpathSync(absolute)!==absolute)throw Error('Unexpected input to offline engine');
  return relative;
}
function fresh(inputs,scope){
  try{
    return Object.keys(inputs).length>0&&Object.entries(inputs).every(([key,digest])=>
      publicPath(key,scope)===key&&hash(read(path.join(root,key)))===digest);
  }catch{return false}
}
function collect(name){
  if(!Object.hasOwn(adapters,name))throw Error('Unknown builder');
  const files=new Map();
  function pin(file,content){
    const key=publicPath(file,name),sha=hash(content);
    if(files.has(key)&&files.get(key)!==sha)throw Error('Input changed during preview '+key);
    files.set(key,sha);
  }
  const capture=(file,...args)=>{
    if(typeof file!=='string')throw Error('Require named public inputs');
    publicPath(file,name);
    const value=read(file,...args);
    pin(file,value);
    return value;
  };
  fs.readFileSync=capture;
  let result;
  try{result=adapters[name]().build()}finally{fs.readFileSync=read}
  for(const file of Object.keys(require.cache))if(!files.has(path.relative(root,file)))pin(file,read(file));
  const inputs=Object.fromEntries([...files].sort(([a],[b])=>a<b?-1:a>b?1:0));
  if(!fresh(inputs,name))throw Error('Input changed during preview');
  return {node:process.version,inputs,rows:result.rows,summary:result.summary};
}
if(require.main===module){
  const {parentPort,workerData}=require('node:worker_threads');
  if(!parentPort)throw Error('Start the batch with run.cjs');
  parentPort.postMessage(JSON.stringify(collect(workerData)));
}
module.exports={adapters,root,hash,fresh};
