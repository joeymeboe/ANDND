'use strict';
// node tests/movement-ownership.cjs [--package] [--apk FILE] [--desktop ROOT]
// Default is source only. --package assembles the release inputs in memory.
// No saved campaign, runtime database, deployment or signing operation.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=id=>fs.readFileSync(path.join(root,id),'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
const args=process.argv.slice(2);
let apk,desktop,pack=false;
while(args.length){
  const a=args.shift();
  if(a==='--apk'){apk=path.resolve(args.shift());pack=true}
  else if(a==='--desktop')desktop=path.resolve(args.shift());
  else if(a==='--package')pack=true;
  else throw Error('Unknown argument '+a);
}
// Use the local parser when installed, otherwise Node's own bundled Acorn.
// Only the embedded parser is evaluated, never the program being audited.
function parser(){
  try{return require('acorn')}catch{
    const src=process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'];
    assert(src,'Acorn is required for source ownership checks');
    const mod={exports:{}};
    new Function('exports','module',src)(mod.exports,mod);
    return mod.exports;
  }
}
const acorn=parser(),owner='campaign/dm-house-crossings43.cjs';
const worker='campaign/offline/worker.js',desktopId='campaign/session-desktop40.cjs';
const client=['minimap','session-ui','house-offline','room-travel','room-mesh'].map(x=>'game/'+x+'.js');
const core=[owner,desktopId,'campaign/room-house43.cjs',...['dm-house43','room-walk','combat-space','encounter-turns',
 'dm-house-return43','dm-house-incidents43','dm-house-fittings43','connected-floors',
 'continuous-space','unified-route'].map(x=>'campaign/'+x+'.cjs')];
const pins=JSON.parse(read('campaign/offline/runtime/reader41.json'));
for(const [id,row] of Object.entries(JSON.parse(read('campaign/offline/runtime/reader53.json')))){
 assert.deepEqual(row.before,pins[id]??null,id+' original reader mismatch');
 pins[id]=row.sha256;
}
const names=new Set([...Object.keys(pins).filter(p=>p.endsWith('js')),...core,...client,worker,
  'campaign/offline/build-worker.cjs','campaign/offline/runtime/bundle.cjs',
  'campaign/offline/runtime/entry.cjs','game/build.cjs',
  ...['phone','engine','common','desktop'].map(x=>'campaign/offline/sync/'+x+'.cjs')]);
// These exact left sides and right sides are non-party records. Changes
// to the expression or additional copies require a new review.
const exceptions=[
 ['campaign/combat-space.cjs','Object.assign(Square.connected(base,graph),{place:graph.place,label:graph.label,token:graph.token})','map methods'],
 ['campaign/encounter-placement.cjs','Object.assign(map,{place:graph.place,token:graph.token,label:graph.label,length:graph.length,footprint,fits})','map methods'],
 ['campaign/dm-house-incidents43.cjs','Object.assign(s.npc[key],{place:places[0],places,origins})','NPC encounter record'],
 ['campaign/spell-build/integration/overnight-exchange.cjs','Object.assign(units[seat],{place:f.place,maxHp:r.p.maxHp-b.drain,ac:r.p.ac,conditions:[]})','spell exchange snapshot'],
 ['campaign/spell-build/integration/overnight-exchange.cjs','Object.assign(units[target],{place:f.place,maxHp:w.maxHp,resist:p.resist,immune:p.immune,conditions:[]})','spell exchange snapshot'],
 ['game/minimap.js','pose.position=projectTravel(pose.position,path,d)','drawing transform with local floor height'],
 ['game/minimap.js','pose.position=[pose.position[0]+Math.cos(angle)*side,pose.position[1]+Math.sin(angle)*side,pose.position[2]]','drawing offset'],
 ['campaign/dm-house-board43.cjs','f.place=b.result?space.grid(f,grid).place(b.units.guardian):s.members[s.actor].place','battle focus'],
 ['campaign/dm-house-incidents43.cjs','entry.place=plan.from','NPC pursuit record'],
 ['campaign/spell-engine/controlled.cjs','next.place=current.place','spell fixture'],
 ['campaign/spell-levels/5/animate-objects.cjs','original.position=u.position','animated object'],
 ['campaign/spell-levels/5/animate-objects.cjs','original.place=u.place','animated object'],
 ['campaign/spell-rulings/bursts.cjs','u.position=staged.world.units[id].position','spell target'],
 ['campaign/spell-world/movement.cjs','u.position={...to}','spell target'],
 ['campaign/spell-world/space.cjs','next.units[id].place=place','spell map'],
 ['campaign/spell-world/space.cjs','next.units[id].position={q:position.q,r:position.r,z:position.z??0}','spell map'],
 ['game/room-travel.js','actor.position=points.at(-1)','display pose']
];
const retired=new Set(['floorCursor','pathCursor','landingFrame','submitPassage','textPassage','submitWalk','onward']);
for(const id of ['campaign/encounter-turns.cjs','campaign/unified-route.cjs','game/square-map.js'])assert(!/while\s*\(\s*(?:open|queue|pending)\.length/.test(read(id)),id+' competing route loop');
const physical=new Set(['position','place']);
function audit(id,src){
  const issues=[],counts={},used=new Set(),constants=new Map();
  const warn=(n,msg)=>issues.push(id+':'+n.loc.start.line+' '+msg);
  const text=n=>src.slice(n.start,n.end);
  const count=k=>counts[k]=(counts[k]??0)+1;
  function value(n){
    if(!n)return;
    if(n.type==='Literal')return n.value;
    if(n.type==='Identifier')return constants.get(n.name);
    if(n.type==='TemplateLiteral'&&!n.expressions.length)return n.quasis[0].value.cooked;
    if(n.type==='BinaryExpression'&&n.operator==='+'){
      const a=value(n.left),b=value(n.right);
      if(typeof a==='string'&&typeof b==='string')return a+b;
    }
  }
  const key=n=>n?.computed?value(n.property??n.key):(n?.property??n?.key)?.name??n?.key?.value;
  function write(n,field,fn){
    if(!physical.has(field))return;
    const expr=text(n);
    if(id===owner&&fn==='locate'&&['member.position=at','member.place=place'].includes(expr)){
      count(field);return;
    }
    const ex=exceptions.find(([file,code])=>
      file===id&&expr===code);
    if(ex&&!used.has(ex)){used.add(ex);return}
    warn(n,'unowned '+field+' write in '+(fn||'module'));
  }
  function target(n,t,fn){
    if(!t)return;
    if(t.type==='MemberExpression'){
      write(n,key(t),fn);
      if(t.object.type==='MemberExpression'&&key(t.object)==='position')write(n,'position',fn);
    }
    if(t.type==='ArrayPattern')for(const x of t.elements)target(n,x,fn);
    if(t.type==='ObjectPattern')for(const p of t.properties)target(n,p.value??p.argument,fn);
    if(t.type==='AssignmentPattern')target(n,t.left,fn);
  }
  function walk(n,parent,fn){
    if(!n?.type)return;
    if(n.type==='VariableDeclarator'&&parent.kind==='const'&&n.id.type==='Identifier'){
      const k=value(n.init);
      if(typeof k==='string')constants.set(n.id.name,k);
    }
    if(/Function/.test(n.type)){
      fn=n.id?.name??parent.id?.name??key(parent)??'<anonymous>';
      if(fn==='locate'&&id===owner)count('locate');
      if(fn==='walk'&&id===worker)count('walk');
      if(['passage','floorCursor','pathCursor','submitPassage','submitWalk'].includes(fn)||
         id===worker&&['loadReturn','prepareNext','prepared','cross','resuming'].includes(fn))
        warn(n,'retired handler '+fn);
    }
    if(n.type==='Identifier'&&retired.has(n.name))warn(n,'retired hook '+n.name);
    if(n.type==='AssignmentExpression')target(n,n.left,fn);
    if(n.type==='UpdateExpression'||n.type==='UnaryExpression'&&n.operator==='delete')target(n,n.argument,fn);
    if(n.type==='NewExpression'&&['Worker','SharedWorker'].includes(n.callee.name??key(n.callee))){
      const current=id===worker?'new Worker(location.href,{name:syncName})':
        id==='game/house-offline.js'?"new Worker('/house-worker.js')":
        id==='game/room-mesh.js'||id==='worker shell'?"new Worker('/house-worker.js',{name:'andnd-room-clips-1'})":null;
      if(text(n)!==current)warn(n,'unapproved worker entry');
      count('workerEntry');
    }
    if(n.type==='CallExpression'){
      const method=key(n.callee),a=n.arguments;
      if(n.callee.name==='importScripts'||method==='importScripts'||
         method==='register'&&text(n.callee.object).includes('serviceWorker'))warn(n,'dynamic worker entry');
      if(method==='assign')for(const obj of a.slice(1))for(const p of obj.properties??[])write(n,key(p),fn);
      if(method==='defineProperty'||text(n.callee)==='Reflect.set')write(n,value(a[1]),fn);
      if(['step','go'].includes(method)&&text(n.callee.object).endsWith('world'))warn(n,'retired movement call');
      if(method==='submitRoute')count('submitRoute');
    }
    if(n.type==='Property'&&key(n)==='op'){
      if(value(n.value)==='walk')count('walkCommand');
      if(value(n.value)==='passage'||n.value.type==='ConditionalExpression'&&
         [n.value.consequent,n.value.alternate].some(p=>value(p)==='passage'))warn(n,'retired passage command');
    }
    if(n.type==='SwitchCase'&&value(n.test)==='passage'||
       n.type==='BinaryExpression'&&[n.left,n.right].some(p=>value(p)==='passage')&&
       [n.left,n.right].some(p=>['mode','op','command'].includes(p.name??key(p))))warn(n,'retired passage dispatch');
    for(const child of Object.values(n)){
      if(Array.isArray(child))for(const x of child)walk(x,n,fn);
      else if(child?.type)walk(child,n,fn);
    }
  }
  walk(acorn.parse(src,{ecmaVersion:'latest',locations:true,allowHashBang:true}),null,'');
  if(id==='campaign/room-walk.cjs'&&/graph\.weighted|path\.length\s*>\s*64|queue\.push/.test(src))
    issues.push(id+' alternate search or path cap');
  if(id==='campaign/connected-floors.cjs'&&/crossings\.version\(|path\.length\s*>\s*64/.test(src))
    issues.push(id+' version fallback or path cap');
  const expected=id===owner?['locate','position','place']:id===worker?['walk']:
    id==='game/minimap.js'?['submitRoute']:id==='game/session-ui.js'?['walkCommand']:[];
  if([worker,'game/room-mesh.js','game/house-offline.js'].includes(id))expected.push('workerEntry');
  for(const k of expected)if(counts[k]!==1)issues.push(id+' expected one '+k+', got '+(counts[k]??0));
  return issues;
}
const results=[],report={sources:names.size};
for(const id of names)results.push(...audit(id,read(id)));
// Mutate copies of current files in memory, including the disconnected
// case. Run the same scanner and require a new diagnostic at that line.
const negative=[
 [owner,"function accidental(state,at){ const hero=state.members.hero, k='pos'+'ition'; hero[k]=at }",'unowned position write'],
 [worker,"function stale(message){ switch(message.command.op){case 'passage':return message.command.choice} }",'retired passage dispatch']
];
for(const [id,addition,reason] of negative){
  const original=read(id),line=original.split('\n').length+1;
  assert(audit(id,original+'\n'+addition).some(issue=>issue.startsWith(id+':'+line+' '+reason)),'Missed '+reason);
}
report.negativeControls=negative.length;
assert(!/readerRoot|previous\.push|release\d+[a-z]?['"]|dm-session40|room-session40/.test(read(desktopId)),'Alternate reader in the live service');
const deployed=[...core,'game/house-members.js','game/tactics-map.js','campaign/dm-house-board43.cjs','campaign/house-board-data.cjs','campaign/game-runtime.cjs','game/room-travel.js','game/square-map.js'];
const emitted=id=>id==='campaign/house-board-data.cjs'?
  "'use strict';\nmodule.exports=require('./offline/pack/bindings.cjs').session;\n":
  id===desktopId?read(id).replaceAll("path.resolve(__dirname,'../private","path.resolve(__dirname,'../../.."):read(id);
report.desktop=hash(deployed.map(emitted).join('\n'));
const {Square}=require('../campaign/game-runtime.cjs');
assert.deepEqual(Object.keys(Square).sort(),['connected','map'],'Unexpected square adventure export');
const retiredFiles=['square','area-play','area-dm','dm-narrator','area-store','dm-tactics'].map(n=>'game/'+n+'.js')
  .concat(['dm-session40','dm-encounter40','room-session40','room-board40','session-return40'].map(n=>'campaign/'+n+'.cjs'));
for(const file of retiredFiles){
  assert(!Object.hasOwn(pins,file),'Demo remains in runtime pins');
  if(desktop)assert(!fs.existsSync(path.join(desktop,file)),file+' in deployment');
}
assert(!/Square\.(?:create|step|replayStep)\(/.test(read('game/house-members.js')));
if(desktop){
  for(const entry of fs.readdirSync(path.join(desktop,'game'),{recursive:true})){
    if(!/\.(?:js|cjs|html)$/.test(entry))continue;
    const file='game/'+entry;
    assert(Object.hasOwn(pins,file)||file==='game/content-packs/compat.js','Unexpected desktop executable '+file);
  }
  for(const id of deployed){
    const file=path.join(desktop,id);
    assert.equal(hash(fs.readFileSync(file)),hash(emitted(id)),id+' stale desktop source');
  }
  report.desktopCompared=deployed.length;
}
function once(source,part,id){
  const at=source.indexOf(part);
  assert(at>=0&&at===source.lastIndexOf(part),'Missing or duplicated '+id);
}
if(pack){
  const html=require('../game/build.cjs').assemble();
  const bundle=require('../campaign/offline/runtime/bundle.cjs');
  const graph=bundle.graph(),runtime=bundle.assemble(graph);
  const script=require('../campaign/offline/build-worker.cjs').build();
  const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length,1,'Extra client entry point');
  for(const id of client)once(scripts[0][1],read(id),id);
  let rest=scripts[0][1];
  for(const id of client)rest=rest.replace(read(id),'');
  results.push(...audit('client assembly',rest));
  once(script,read(worker),worker);
  once(script,runtime,'worker runtime');
  for(const id of core)assert(graph.sources.has(id),'Missing worker factory '+id);
  // Recheck adapters after compilation, including factories whose source
  // can differ from the editable copy. Static JSON is not executable input.
  for(const [id,compiled] of graph.sources){
    if(id.endsWith('.json')||id==='campaign/game-runtime.cjs')continue;
    if(!names.has(id)||compiled!==read(id))results.push(...audit(id,compiled));
  }
  for(const id of retiredFiles)assert(!graph.input.has(id),'Demo in worker graph');
  assert(!/Square\.(?:create|step|replayStep)\(/.test(script),'Old square runtime');
  assert.equal(graph.sources.get('game/room-travel.js'),read('game/room-travel.js'));
  const shell=script.replace(runtime,'').replace(read(worker),'').replace(read('game/room-travel.js'),'');
  results.push(...audit('worker shell',shell));
  const rules=graph.sources.get('campaign/game-runtime.cjs');
  results.push(...audit('compiled rules',rules));
  assert(!/case\s+['"]passage['"]\s*:/.test(rules),'Retired passage dispatch in worker rules');
  for(const dep of graph.omitted)if(/^(?:campaign|game)\/[^/]*(?:movement|travel|walk|crossings|unified-route|continuous-space)/.test(dep))
    results.push('Missing worker dependency '+dep);
  report.packaged={html:hash(html),worker:hash(script),factories:graph.sources.size};
  if(apk){
    const unzip=(...a)=>execFileSync('unzip',a,{maxBuffer:128*1024*1024});
    const assets=unzip('-Z1',apk).toString().split('\n').filter(s=>/^assets\/.*\.(js|html?|mjs|cjs)$/i.test(s));
    assert.deepEqual(assets.sort(),['assets/ANDND-Play.html','assets/house-worker.js']);
    for(const [file,expected] of [[assets[0],html],[assets[1],script]])
      assert.equal(hash(unzip('-p',apk,file)),hash(expected),'Stale APK '+file);
    report.apkAssets=assets.length;
  }
}
if(results.length)throw Error(results.join('\n'));
console.log(JSON.stringify(report));
