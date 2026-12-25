'use strict';
// #41.1.4 and #42. Compare journal.read() values in memory. No database
// connection, writes, replay, or filtering of fields inside a snapshot.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const {list,fields}=require('../campaign/rules-expansion/record.cjs');
const check=b=>{if(!b)throw Error('Checkpoint comparison held')};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const supplementary=['actor','place','actions','pending','paused','encounter','sheet','advance',
  'journal','facts','bag','people','items','outcome','grouped','together','rulePreferences',
  'ruleEffects','rollPrompt','aiming','areaAim'];
function observe(record,view){
  check(record.revision===view.revision&&view.actor===record.snapshot.state.play.actor&&Array.isArray(view.actions));
  const decision=Object.fromEntries(supplementary.filter(k=>Object.hasOwn(view,k)).map(k=>[k,view[k]]));
  return {...record,decision:structuredClone(decision)};
}
// A snapshot is JSON data only. Reject values JSON.stringify would silently
// change or drop. Preserve array order and multiplicity down to each die.
function canonical(x){
  if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
  if(typeof x==='number'){
    check(Number.isFinite(x)&&!Object.is(x,-0));
    return JSON.stringify(x);
  }
  check(typeof x==='object');
  if(Array.isArray(x)){
    list(x,0,Number.MAX_SAFE_INTEGER);
    return '['+x.map(canonical).join(',')+']';
  }
  const keys=Object.keys(x).sort();
  fields(x,keys);
  return '{'+keys.map(key=>JSON.stringify(key)+':'+canonical(x[key])).join(',')+'}';
}
function digest(record){
  check(Number.isSafeInteger(record?.revision)&&record.revision>=0&&record.snapshot?.state?.play);
  return hash(canonical(record));
}
function difference(a,b,path=''){
  if(Object.is(a,b))return null;
  if(a===null||b===null||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))
    return {path,kind:'changed'};
  const keys=Array.isArray(a)?Array.from({length:Math.max(a.length,b.length)},(_,i)=>String(i)):
    [...new Set([...Object.keys(a),...Object.keys(b)])].sort();
  for(const key of keys){
    const at=path+'/'+key.replaceAll('~','~0').replaceAll('/','~1');
    if(!Object.hasOwn(a,key))return {path:at,kind:'added'};
    if(!Object.hasOwn(b,key))return {path:at,kind:'missing'};
    const item=difference(a[key],b[key],at);
    if(item)return item;
  }
  return null;
}
function duplicate(record){
  const seen=new Set();
  for(const [i,event] of (record.snapshot.effects?.events??[]).entries()){
    check(typeof event.id==='string');
    if(seen.has(event.id))return {path:'/snapshot/effects/events/'+i,kind:'duplicate-effect'};
    seen.add(event.id);
  }
  return null;
}
function compare(a,b){
  const left=digest(a),right=digest(b);
  const firstDifference=duplicate(a)??duplicate(b)??(left===right?null:difference(a,b));
  return {equal:!firstDifference&&left===right,left,right,firstDifference};
}
module.exports={observe,digest,compare};

function sample(){
  // Fixed synthetic controls. Unknown new state fields also participate.
  const fs=require('node:fs'),path=require('node:path');
  const root=path.resolve(__dirname,'../private/death-house-playthrough/r1');
  const build=JSON.parse(fs.readFileSync(path.join(root,'1.1/build.json')));
  const file=path.join(root,'1.2/routes.json'),routes=JSON.parse(fs.readFileSync(file));
  check(routes.version===1&&['A','B'].every(name=>{
    const plan=routes.routes[name];
    return plan.reader===build.revision&&plan.rules===build.rules&&build.versions.some(x=>x.html===plan.build.html);
  }));
  const plain={revision:2,snapshot:{state:{play:{actor:'hero',dice:1,history:[{id:'a'},{id:'b'}],
    sheets:{hero:{slots:[1,0]},ally:{slots:[0,1]}},members:{hero:{seen:[1]},ally:{seen:[]}}}},
    effects:{events:[{id:'e1',audience:['hero']},{id:'e2',audience:['ally']}]}}};
  const view={revision:2,actor:'hero',actions:[{id:'c'}],rulePreferences:{revision:1}};
  const start=observe(plain,view),copy=structuredClone(start);
  const cases=[];
  function test(name,change,kind=null){
    const next=structuredClone(start);
    change(next);
    const result=compare(start,next);
    check(result.equal===(kind===null)&&(result.firstDifference?.kind??null)===kind);
    check(result.equal===(result.left===result.right));
    cases.push({name,equal:result.equal,firstDifference:result.firstDifference});
  }
  test('equal',()=>{});
  test('object key order',x=>{x.snapshot=Object.fromEntries(Object.entries(x.snapshot).reverse())});
  test('spent slot',x=>x.snapshot.state.play.sheets.hero.slots[0]--,'changed');
  test('duplicate event',x=>x.snapshot.effects.events.push(x.snapshot.effects.events[0]),'duplicate-effect');
  test('ordered history',x=>x.snapshot.state.play.history.reverse(),'changed');
  test('lost witness',x=>x.snapshot.state.play.members.hero.seen.pop(),'missing');
  test('new field',x=>{x.snapshot.state.play.extra=true},'added');
  test('changed die cursor',x=>x.snapshot.state.play.dice++,'changed');
  test('missing offer',x=>x.decision.actions.pop(),'missing');
  test('rule revision',x=>x.decision.rulePreferences.revision++,'changed');
  check(eq(start,copy)&&compare(plain,structuredClone(plain)).equal);
  const report={version:1,reader:build.revision,rules:build.rules,routes:hash(fs.readFileSync(file)),
    comparator:hash(fs.readFileSync(__filename)),algorithm:'SHA-256 of UTF-8 canonical JSON, sorted object keys and ordered arrays',
    input:'journal.read(play) for the same committed play. Compare equal revisions across recovery.',
    volatile:[],supplementary,projection:'observe(record, view) adds only the listed current decision fields when present.',
    controls:cases};
  const out=path.join(root,'1.4');
  fs.mkdirSync(out,{recursive:true,mode:0o700});
  const info=fs.lstatSync(out);
  check(fs.realpathSync(out)===out&&info.isDirectory()&&info.uid===process.getuid()&&!(info.mode&0o077));
  const temp=path.join(out,'compare.json.'+process.pid);
  fs.writeFileSync(temp,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
  fs.renameSync(temp,path.join(out,'compare.json'));
  console.log('PASS',cases.length,'synthetic checks,',cases.filter(c=>!c.equal).length,'differences, zero snapshot exclusions.');
}
if(require.main===module)try{sample()}catch{
  console.error('HOLD checkpoint controls');process.exitCode=1;
}
