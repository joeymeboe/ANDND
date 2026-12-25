'use strict';
// Build on the desktop only. Compile public source into static factories.
// No data, file system access, VM or dynamic code loading in the worker.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
// The ordinary stage-spells reader inherits eight public implementations.
// Match the reviewed bytes, never the extra authoring branches. Deltas are
// [zero-based line, deletion count, released lines] against a pinned source.
// No release directory, running service or authoring tree is needed at build time.
const pins=require('./reader41.json'),review=require('./reader53.json');
const sha=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const offline=new Set(['pack/worker','pack/read','pack/format','sync/phone','sync/common','sync/engine','sync/reports']
 .map(name=>'campaign/offline/'+name+'.cjs'));
const root=path.resolve(__dirname,'../../..');
const adapters={
 'campaign/shared-world/data.cjs':'world',
 'campaign/dm-house-sources43.cjs':'sources',
 'campaign/room-geometry43.cjs':'geometry',
 'campaign/room-fittings43.cjs':'fittings',
 'campaign/mapmaking/v2/release/catalog.cjs':'catalog',
 'campaign/house-board-data.cjs':'session'
};
function check(x,msg){if(!x)throw Error(msg||'Unsupported worker dependency')}
function read(id){
 check(/^(campaign|game)\/[\w./-]+\.(?:js|cjs|json)$/.test(id)&&!id.split('/').some(x=>['private','..','.'].includes(x)),id);
 const file=path.join(root,id);
 check(fs.realpathSync(file)===file,id);
 let source=fs.readFileSync(file,'utf8');
 if(offline.has(id))return source;
 const delta=review[id],pin=delta?.sha256||pins[id];
 if(delta)check((pins[id]??null)===delta.before,id);
 check(Object.hasOwn(pins,id)||Object.hasOwn(review,id),'Unreviewed worker input '+id);
 if(id==='campaign/session-desktop40.cjs'){
  // The stage's deployment paths differ only in the omitted service tail.
  const stop=source.indexOf('// The Android document bridge');
  check(stop>0&&sha(source.slice(0,stop))===pin,id);
  return source;
 }
 if(typeof pin==='string'){check(sha(source)===pin,id);return source}
 if(sha(source)===pin.sha256)return source;
 check(sha(source)===pin.source,'Review changed spell input '+id);
 const lines=source.split('\n');
 for(const [at,count,add] of pin.edits.slice().reverse())lines.splice(at,count,...add);
 source=lines.join('\n');
 check(sha(source)===pin.sha256,'Released spell mismatch '+id);
 return source;
}
function replace(s,a,b){
 check(s.includes(a),'Runtime source changed: '+a);
 return s.replace(a,()=>b);
}
function desktop(){
 let s=read('campaign/session-desktop40.cjs');
 const stop=s.indexOf('// The Android document bridge');
 check(stop>0);
 s=s.slice(0,stop)+'\nmodule.exports={open};';
 s=replace(s,"const path=require('node:path');",'');
 s=replace(s,"const {gzipSync}=require('node:zlib');",'');
 s=replace(s,"const {mailbox}=require('./dm-desktop.cjs');",'');
 const start=s.indexOf('  function dmSnapshot('),end=s.indexOf('  return {creator,active,handle,dmSnapshot,',start);
 check(start>0&&end>start);
 s=s.slice(0,start)+s.slice(end).replace('handle,dmSnapshot,warm','handle,warm');
 // Reuse the desktop's post-choice projection verbatim. Sync has already
 // applied the operation. Do not apply it again just to show dice and cues.
 const a=s.indexOf('    const confirmed=state.play.pending'),b=s.indexOf('    return view;',a);
 check(a>0&&b>a);
 const code=replace(replace(s.slice(a,b),'store.commit(play,current.revision,q.operation,snapshot,guard);',''),
   'limits,step,routine,prefs);','limits,step,routine,prefs,checked);');
 s=replace(s,'limits,stride=false,routine=false,prefs){','limits,stride=false,routine=false,prefs,checked){');
 s=replace(s,'const {state,v}=inspect(play,record,prefs);','const {state,v}=checked||inspect(play,record,prefs);');
 // Reuse the same derived ledger as sync. Every supplied copy still has
 // to match. Advancement and sheet checks apply once per frozen state.
 s=replace(s,'function reader(store,dm,world,policy)','const checkedMembers=new WeakSet();\nfunction reader(store,dm,world,policy)');
 s=replace(s,`    const api=effects.bind({play,edition:dm.revision,rules:dm.rules},header=>dm.resolve(state,header));
    const steps=dm.steps(state);
    valid(Array.isArray(steps)&&steps.length===revision&&(!revision||steps.at(-1).head===dm.head(state)));
    const ledger=saved===undefined?api.rebuild(steps):api.restore(saved,steps);`,`
    const ledger=dm.verifiedEffects(state);
    valid(ledger.play===play&&ledger.revision===revision&&
      (saved===undefined||require('node:util').isDeepStrictEqual(saved,ledger)));
    if(checkedMembers.has(state))return ledger;`);
 s=replace(s,'    return ledger;\n  }\n  let recent=null;',
   '    checkedMembers.add(state);\n    return ledger;\n  }\n  let recent=null;');
 // A projection opens a short-lived desktop session. Retain the successful
 // party proof across those sessions only for identical creation inputs.
 s=replace(s,'function reader(store,dm,world,policy)','let provenParty;\nfunction reader(store,dm,world,policy)');
 s=replace(s,'valid(P.canBuild(area,draft,values));',`
      const same=require('node:util').isDeepStrictEqual;
      if(!provenParty||provenParty.dm!==dm||!same(draft,provenParty.draft)||!same(values,provenParty.values)){
        valid(P.canBuild(area,draft,values));
        provenParty={dm,draft:structuredClone(draft),values:structuredClone(values)};
      }`);
 // Only the runtime's synchronous projection adapter supplies this proof.
 // Preserve desktop-only party, advancement and ability checks. Roll tables
 // are keyed by the original reader state, before preference projection.
 s=replace(s,'const source=JSON.stringify(s.state),draft=',`
    const proof=store.verified?.(record,prefs);
    const source=proof?null:JSON.stringify(s.state),draft=`);
 s=replace(s,'let state=dm.restore(recent?.source===source?recent.state:s.state,s.head);',
   'let state=proof?.original??dm.restore(recent?.source===source?recent.state:s.state,s.head);');
 s=replace(s,'const v=active&&prefs?.values.quickRitual===true?dm.view(state,1):dm.view(state);',
   'const v=proof?.view??(active&&prefs?.values.quickRitual===true?dm.view(state,1):dm.view(state));');
 s=replace(s,'const {state}=inspect(play,current);',
   'const state=store.verified?.(current,prefs)?.original??inspect(play,current).state;');
 s=replace(s,'  return {creator,active,handle,warm',`
  function project(q,current,record,graphics,orbit,stride,routine,dice,prefs){
    const {play,width}=q,{snapshot}=record,limits=zeroTier;
    const {state,v}=inspect(play,current,prefs);
    const checked=inspect(play,record,prefs),next=checked.state;
    valid(current.revision+1===record.revision&&next.play.history.at(-1).id===q.choice);
    ${code}
    return view;
  }
  return {creator,active,handle,project,warm`);
 s=replace(s,'return {handle,longResume,dmSnapshot,',`return {project:(q,prior,next,...args)=>attach(
    editions.get(dm.revision).project(q,prior,next,...args,next.prefs),next.prefs,zeroTier),handle,longResume,dmSnapshot,`);

 const pos=s.indexOf('  function dmSnapshot(play,routine=false)');
 check(pos>0);
 return s.slice(0,pos)+s.slice(s.indexOf('  return {project:',pos)).replace('longResume,dmSnapshot,','longResume,');
}
function rules(input){
 const id='campaign/game-runtime.cjs',module={};
 const env={'node:vm':{runInThisContext:s=>s},'node:path':path.posix,
  'node:fs':{readFileSync:file=>{file=path.posix.normalize(file);check(file.startsWith('game/'));input.add(file);return read(file)}}};
 vm.runInNewContext(read(id),{module,__dirname:'campaign',require:n=>env[n]});
 check(typeof module.exports==='string'&&module.exports.endsWith('})()'));
 // A single trip used to rebuild the original character from editor choices
 // dozens of times. Reuse a *validated* profile only for the exact complete
 // actor including gear, advancements and resources. Give callers their own
 // copy, since some consumers decorate it. Never key by character ID alone.
 const compiled=replace(module.exports,'function profile(a,tactical=false){',`
  const checkedProfiles=[],sameSheet=require('node:util').isDeepStrictEqual;
  function profile(a,tactical=false){
    const known=checkedProfiles.find(row=>row.tactical===tactical&&sameSheet(a,row.sheet));
    if(known)return structuredClone(known.result);
    const result=checkProfile(a,tactical);
    checkedProfiles.unshift({tactical,sheet:structuredClone(a),result:structuredClone(result)});
    if(checkedProfiles.length>6)checkedProfiles.pop();
    return result;
  }
  function checkProfile(a,tactical){`);
 return 'module.exports='+compiled+';';
}
function graph(){
 const sources=new Map(),imports={},nodes=new Set(),input=new Set(),omitted=new Set();
 function add(id){
  if(sources.has(id))return;
  if(id.startsWith('node:')){nodes.add(id);return}
  if(Object.hasOwn(adapters,id)||['campaign/session-journal40.cjs','campaign/session-rule-preferences.cjs'].includes(id))return;
  // Keep registration metadata intact. A lazy import missing on the
  // released desktop has no factory or fallback to the working tree.
  if(!Object.hasOwn(pins,id)&&!Object.hasOwn(review,id)&&!offline.has(id)){omitted.add(id);return}
  let src=id==='campaign/game-runtime.cjs'?rules(input):id==='campaign/session-desktop40.cjs'?desktop():
   id.endsWith('.json')?'module.exports='+JSON.stringify(JSON.parse(read(id)))+';':read(id);
  // Only the installed worker owns a persistent, authenticated replay
  // cache. The desktop always constructs its own independent reader.
  if(id==='campaign/dm-house43.cjs')
   src=replace(src,'function open(){return reader(new WeakMap())}',
     'function open(records=new WeakMap()){return reader(records)}');
  // Signed point adoption belongs only to the private installed reader.
  // Reconstitute the append index, never trust a journal-provided ledger.
  if(id==='campaign/session-effects43.cjs'){
   src=replace(src,'  return Object.freeze({create:()=>publish(empty()),append,rebuild,restore,project});',`
  function adopt(ledger,tip){
    check(ledger.format===1&&ledger.play===play&&ledger.edition===edition&&
      ledger.rules===rules&&ledger.revision===tip.revision&&hash(ledger.chain));
    const index=new Map();
    for(let r=tip;r.prev;r=r.prev){
      check(!index.has(r.head));
      index.set(r.head,true);
    }
    for(const {cause,target,kind,revision} of ledger.events){
      check(integer(revision,1,tip.revision)&&key(cause)&&key(target));
      index.set(cause+'/'+target,{kind,revision});
    }
    return publish({ledger,index});
  }
  function extend(ledger,missing){
    check(trusted.has(ledger));
    const work={ledger:{...ledger,events:ledger.events.slice(),actors:structuredClone(ledger.actors)},
      index:new Map(trusted.get(ledger))};
    for(let i=missing.length-1;i>=0;i--)record(work,missing[i]);
    return publish(work);
  }
  return Object.freeze({create:()=>publish(empty()),append,rebuild,restore,project,adopt,extend});`);
  }
  if(id==='campaign/dm-house43.cjs'){
   // Skip empty log transitions without dropping any effect evidence.
   src=replace(src,'cache.set(state,{head,prev,revision:play.revision,',
     `cache.set(state,{head,prev,logPrev:prev&&(prev.rows.length||require('./combat-feedback.cjs').reported(prev.rows))?prev:prev?.logPrev,revision:play.revision,`);
   src=replace(src,'c.prev&&c.revision>since;c=c.prev','c?.prev&&c.revision>since;c=c.logPrev');
   // A signed ancestor may be older than the normal hot window. Append
   // its contiguous suffix with one copy of the ledger and its index.
   src=replace(src,'while(base&&!derived.has(base)&&missing.length<8)', 'while(base&&!derived.has(base))');
   src=replace(src,'for(let i=missing.length-1;i>=0;i--)ledger=chain.api.append(ledger,missing[i]);',
     'ledger=missing.length===1?chain.api.append(ledger,missing[0]):chain.api.extend(ledger,missing);');
   src=replace(src,'}else ledger=chain.api.rebuild(steps(state));',
     '}else ledger=chain.api.rebuild(missing.slice(0,-1).reverse());');
   src=replace(src,'  function verifiedEffects(state){',`
  function adoptEffects(state,tip,saved){
    const play=state.play.play,chain={};
    chain.api=require('./session-effects43.cjs').bind(
      {play,edition:revision,rules},header=>resolve(chain.active,header));
    const ledger=chain.api.adopt(saved,tip);
    derived.set(tip,{ledger,chain});
    if(derived.size>10)derived.delete(derived.keys().next().value);
  }
  function verifiedEffects(state){`);
   src=replace(src,'gameLog:guard(gameLog),catalog:', 'adoptEffects,gameLog:guard(gameLog),catalog:');
  }
  if(id==='campaign/combat-feedback.cjs'){
   // Some turns have only a display event. Preserve their position and
   // replacement markers without changing even an empty authoritative row.
   src=replace(src,'module.exports={timeline,read,step,grouped,turn,skip,blurb};',`
function capture(rows){
 if(!reports.has(rows)&&!rows.some(row=>replaced.has(row)))return null;
 return {events:structuredClone(reports.get(rows)??[]),hidden:rows.flatMap((row,i)=>replaced.has(row)?[i]:[])};
}
function prime(rows,{events,hidden}){
 if(!Array.isArray(events)||!Array.isArray(hidden))throw Error();
 for(const i of hidden){
   if(!Number.isInteger(i)||!rows[i])throw Error();
   replaced.add(rows[i]);
 }
 reports.set(rows,structuredClone(events));
}
module.exports={timeline,read,step,grouped,turn,skip,blurb,capture,prime,reported:rows=>reports.has(rows)};`);
  }
  if(id==='campaign/roll-public.cjs'){
   src=replace(src,'module.exports={reroll,healing,observe,present,checkResult};',`
function capture(state){
 return {prompt:prompts.has(state),result:results.get(state)??null};
}
function prime(state,{prompt,result}){
 if(typeof prompt!=='boolean'||prompt&&(!state.play.pending||result!==null))throw Error();
 if(prompt)prompts.add(state);
 if(result!==null){
   const checked=packet(result.dice,result.total);
   if(!checked||checked.modifier!==result.modifier)throw Error();
   results.set(state,structuredClone(checked));
 }
}
module.exports={reroll,healing,observe,present,checkResult,capture,prime};`);
  }
  // Expose the reviewed control filter and mesh encoder only inside the
  // signed reader. The fast path joins after sight and camera selection.
  if(id==='campaign/room-build/delivery/index.cjs')
   src=replace(src,'Object.freeze({create});','Object.freeze({create,controls});');
  if(id==='campaign/room-orbit-furnished.cjs')
   src=replace(src,'module.exports={create};','module.exports={create,scene};');
  if(id==='campaign/room-orbit.cjs')
   src=replace(src,'module.exports={tiles,encode,attach};','module.exports={tiles,encode,attach,xyz};');
  if(id==='campaign/room-build/visibility/index.cjs'){
   // Only the installed pack supplies these deeply frozen objects. Review
   // the static pair once per identity, never cache observer permissions.
   src=replace(src,'function fingerprint(registered,scene) {',`
    const verifiedRooms=new WeakMap();
    function fingerprint(registered,scene){
      const prior=verifiedRooms.get(scene);
      if(prior&&prior.registered===registered)return prior.pin;
      const pin=computePin(registered,scene);
      if(Object.isFrozen(registered)&&Object.isFrozen(scene))verifiedRooms.set(scene,{registered,pin});
      return pin;
    }
    function computePin(registered,scene){`);
   src=replace(src,'function scenery(scene,visible) {',`
    const fixtures=new WeakMap();
    function scenery(scene,visible){
      if(!Object.isFrozen(scene))return readFurniture(scene,visible);
      let stock=fixtures.get(scene);
      if(!stock){
        const layer={lights:[],pieces:[]};
        stock={layer,rows:readFurniture(scene,layer)};
        fixtures.set(scene,stock);
      }
      visible.lights=stock.layer.lights.slice();
      visible.pieces=stock.layer.pieces.slice();
      return stock.rows;
    }
    function readFurniture(scene,visible){`);
  }
  if(id==='campaign/mapmaking/v2/runtime/index.cjs'){
   src=replace(src,'function open(dm,lookup){','function open(dm,lookup,direct){');
   src=replace(src,'views.set(visible,orientation);',
    'if(direct&&connected&&result.walk&&!capture)return direct(request,result,width,orientation);\n      views.set(visible,orientation);');
  }
  if(src.includes("require('node:fs')")){
   check(/^campaign\/dm-spell-(lists|staff|wands)\.cjs$/.test(id),id);
   src=replace(src,"fs=require('node:fs'),",'');
   src=src.replace(/require\.resolve\('\.\/(dm-spell-(?:grants|printings|staff|conditions)\.json)'\)/g,(_,name)=>{
    const file='campaign/'+name;input.add(file);return JSON.stringify(read(file));
   }).replaceAll('fs.readFileSync(','Buffer.from(');
  }
  check(!/\brequire\.resolve|\brequire\(\s*[^'"\s)]|\beval\(|\bnew Function\(|\bimportScripts\(|\bprocess\.|\bprivate\//.test(src),id);
  sources.set(id,src);
  imports[id]={};
  for(const [,key] of src.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)){
   const dep=key.startsWith('.')?path.posix.join(path.posix.dirname(id),key):key;
   imports[id][key]=dep;add(dep);
  }
 }
 for(const id of ['campaign/session-desktop40.cjs','campaign/dm-house43.cjs','campaign/room-house43.cjs','campaign/offline/pack/worker.cjs','campaign/offline/pack/read.cjs','campaign/offline/sync/phone.cjs'])add(id);
 return {sources,imports,nodes,input,omitted};
}

function assemble({sources,imports,nodes}){
 const shims=require('./shims.cjs'),entry=require('./entry.cjs');
 const available=shims(()=>{}).modules;
 for(const node of nodes)check(Object.hasOwn(available,node),node);
 const area=read('game/area.js');
 const sha=area.slice(area.indexOf('const K=[0x428a'),area.indexOf('/* outside-client */'));
 const bytes=replace(sha,'encoder.encode(text)','text');
 const factories=[...sources].map(([id,s])=>JSON.stringify(id)+':function(module,exports,require,Buffer){\n'+s+'\n}');
 return `(()=>{'use strict';
 ${bytes}
 const factories={${factories.join(',\n')}};
 globalThis.HouseRuntime=(${entry})(factories,${JSON.stringify(imports)},${JSON.stringify(adapters)},${shims},hash);
})();\n`;
}
function build(){return assemble(graph())}
module.exports={graph,assemble,build,reviewedSource:read,adapters:Object.freeze(adapters)};
