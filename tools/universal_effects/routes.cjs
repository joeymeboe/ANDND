// #74.1.1. Text and AST only. No project module, build, fixture or embedded code is executed.
// node --expose-internals tools/universal_effects/routes.cjs [--write]
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {parse,version}=require('internal/deps/acorn/acorn/dist/acorn');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const data='evidence/production/universal-effects/r1/1.1/';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const ordered=o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]));
function safe(name) {
 const f=path.resolve(root,name);
 assert(f.startsWith(root+'/')&&fs.realpathSync(f)===f&&fs.lstatSync(f).isFile(),name);
 return fs.readFileSync(f);
}
// Same frozen, exclusion-reviewed inputs as the coordinator's passive journal check.
const raw=safe('private/universal-effects-r1/automation-checks/baseline.json');
assert.equal(sha(raw),'f10ff812b1448e240cc353479baeed4e2b78c5b24a6cb307baea114e0fba4984','Reconcile exclusion review first');
const {sources,digest}=JSON.parse(raw);
const inputs={},texts=new Map(),problems=[],edges=[],dynamic=[],pins={},owners={},roots={},core=new Set();
const add=(from,to,kind,line=0)=>edges.push({from,to,kind,...(line?{line}:{})});
function take(name) {
 assert(Object.hasOwn(sources,name)&&!name.split('/').some(s=>['private','..','.',''].includes(s)),name);
 if(texts.has(name))return texts.get(name);
 const bytes=safe(name);
 assert.equal(sha(bytes),sources[name],'Source changed: '+name);
 inputs[name]=sources[name];
 texts.set(name,bytes.toString('utf8'));
 return texts.get(name);
}
const json=p=>JSON.parse(take(p));
const names=Object.keys(sources).sort();
const app='game/build.cjs',studio='tools/studio/assets.cjs',rules='campaign/game-runtime.cjs';
const dir='campaign/offline/',build=dir+'build-worker.cjs',bundle=dir+'runtime/bundle.cjs';
const candidate=dir+'release/candidate.cjs',entry=dir+'runtime/entry.cjs',pack=dir+'pack/compile.cjs';
const host='campaign/session-zero44.cjs',desktop='campaign/session-desktop40.cjs';
const native='android/src/io/joey/briarwick/',runner='tools/release/runner.py';
function register(name,paths) {
 assert(!roots[name]);roots[name]=paths;
 for(const p of paths)take(p);
}
function links(from,files,kind) {
 take(from);
 for(const p of files){take(p);add(from,p,kind)}
}
register('release',['release','android/build.sh',candidate]);
register('studio',['app/build.gradle',studio]);
register('phone',[native+'MainActivity.java','game/campaign-app.js']);
register('worker',[dir+'worker.js',entry]);
register('desktop',['campaign/andnd-zerotier.service',host]);
register('authoring',['campaign/character-build/index.cjs','campaign/spell-build/compile.cjs',
 'campaign/catalog66/index.cjs','campaign/compiler64/gameplay67.cjs',pack]);
register('control',['android/publish.py',native+'Replaced.java',native+'UpdatePanel.java']);
// Isolation tags only. These files enter the digest map, never the parser or loader.
const recoveryOnly=['campaign/session-backup40.cjs',...['retention','retention-backup','owner-backup','host']
 .map(n=>'campaign/content-packs/'+n+'.cjs')].sort();
const metadataOnly=new Set([...recoveryOnly,dir+'release/stage.cjs','tools/automation_checks/effect.py']);
for(const file of metadataOnly){
 const fingerprint=sha(safe(file));
 assert.equal(fingerprint,sources[file],file);
 inputs[file]=fingerprint;
}
roots.recoveryOnly=recoveryOnly;
roots.provenanceOnly=[dir+'release/stage.cjs','tools/automation_checks/effect.py'];
links('release',[runner],'launcher');
links(runner,['tools/release/collect.cjs','tools/release/desktop.cjs','tools/release/review.cjs',
 'tools/release/signed.py','android/release.sh',dir+'release/rescue.py'],'release-control');
links('android/release.sh',['android/build.sh','android/publish.py'],'package-control');
links('android/build.sh',[candidate,'android/AndroidManifest.xml'],'package');
links('app/build.gradle',[studio,'android/AndroidManifest.xml'],'studio-source');
for(const parent of ['app/build.gradle','android/build.sh']){
 links(parent,names.filter(f=>f.startsWith(native)&&f.endsWith('.java')||f.startsWith('android/res/')),'native-source-pool');
}
links('campaign/andnd-zerotier.service',[host],'deployed-counterpart-only');
links('campaign/catalog66/index.cjs',names.filter(f=>f.startsWith('campaign/adventures/')),'catalog-input');
links('campaign/spell-build/compile.cjs',names.filter(f=>/^campaign\/dm-spell-[^/]+\.json$/.test(f)),'possible-data');
const one=(p,re)=>{const match=take(p).match(re);assert(match,'unrecognized recipe '+p+' '+re);return match[1]};
const quoted=s=>Array.from(s.matchAll(/'([.\w/-]+)'/g),m=>m[1]);
const words=s=>s.trim().split(/\s+/);
// Closed list grammar for the current two recipes. No eval or import of a recipe.
function insert(a,at,names){assert(a.includes(at));a.splice(a.indexOf(at),0,...names)}
const client=quoted(one(app,/const modules=\[([\s\S]*?)\];/));
assert(/const release=true,expanded=true,withClasses=true;/.test(take(app)));
const editor=quoted(one(app,/const edition2=\[([\s\S]*?)\];/));
editor.splice(0,1,...quoted(one(app,/k==='creator-origins'\?\s*\[([^\]]+)\]/)));
insert(client,'house-choices43',editor);
for(const m of take(app).matchAll(/modules\.splice\(modules\.indexOf\('([\w-]+)'\),0,(.*?)\);/g))
 insert(client,m[1],quoted(m[2]));
insert(client,'hero-appearance',['hero-assets','hero-equipment']);
const css=quoted(one(app,/\['campaign',([\s\S]*?)\]\.map\(n=>read\(n\+'\.css'/));
css.unshift('campaign');
const dev=words(one(studio,/const scripts=`([^`]+)`/)),devCss=words(one(studio,/const styles=`([^`]+)`/));
function compare(name,a,b){
 if(JSON.stringify(a)!==JSON.stringify(b))problems.push({name,kind:'ordered recipe mismatch',a,b});
}
compare('scripts',client,dev);compare('styles',css,devCss);
for(const [src,scripts,styles] of [[app,client,css],[studio,dev,devCss]]){
 links(src,scripts.flatMap(n=>n==='route-tree'?['game/route-tree-source.cjs']:n==='room-hero'?
 ['game/hero-pack.cjs','game/hero-styles.js','game/room-hero.js']:['game/'+n+'.js']),'client-order');
 links(src,styles.map(n=>'game/'+n+'.css'),'style-order');
 links(src,['game/index.html','game/Cinzel.ttf','game/Cinzel-OFL.txt','game/campaign-sky.svg',
 'android/AndroidManifest.xml','campaign/adventures/mine/manifest.json','campaign/shared-world/mine-data.json'],'embed');
}
links('game/hero-pack.cjs',['game/scene.json','game/scene.bin'],'extract-mesh');
const shared=quoted(one(rules,/const files=\[([^\]]+)\]/));
shared.push(...quoted(one(rules,/files\.push\(([^)]+)\)/)));
insert(shared,'creator-rules',quoted(one(rules,/files\.splice\(files\.indexOf\('creator-rules'\),0,([^)]+)\)/)));
links(rules,shared.map(n=>'game/'+n+'.js'),'runtime-order');
const a=dir+'runtime/reader41.json',b=dir+'runtime/reader53.json',base=json(a),delta=json(b);
const adapters=quoted(one(bundle,/const adapters=\{([^}]+)\}/)).filter(n=>n.endsWith('.cjs'));
assert.equal(adapters.length,6);
for(const f of [...new Set([...Object.keys(base),...Object.keys(delta)])].sort()){
 const active=delta[f]??base[f],text=take(f);
 const expected=typeof active==='string'?active:active.sha256;
 const hash=f===desktop?sha(text.slice(0,text.indexOf('// The Android document bridge'))):inputs[f];
 const kind=adapters.includes(f)?'pack-adapter':hash===expected?(f===desktop?'prefix':'raw'):
   active.source===hash&&active.edits?'patch-required':'pin-drift';
 pins[f]={kind,manifest:delta[f]?b:a,...(base[f]?.edits?{editRecipe:true}:{})};
 if(['patch-required','pin-drift'].includes(kind)||delta[f]&&(base[f]??null)!==delta[f].before)
   problems.push({name:f,kind:'inspect '+kind+' and predecessor'});
 add(delta[f]?b:a,f,'registered-'+kind);
}
const extras=words(one(candidate,/const extras=`([^`]+)`/)).map(n=>'campaign/'+n+'.cjs');
extras.push(...quoted(one(candidate,/extras\.push\(([^)]+)\)/)));
links(candidate,extras,'staged-extra');
links(bundle,adapters,'substituted-by-pack');
links(bundle,quoted(one(bundle,/for\(const id of \[([^\]]+)\]\)add\(id\)/)),'factory-root');
links(bundle,['game/area.js'],'inline-hash');
links(bundle,quoted(one(bundle,/const offline=new Set\(\[([^\]]+)\]/)).map(n=>dir+n+'.cjs'),'offline-input');
for(const source of [build,studio]){
 const recipe=source===build?one(source,/const source=\[([\s\S]*?)\]\.join/):one(source,/const js=\[([\s\S]*?)\]\.join/);
 const files=Array.from(recipe.matchAll(/\b(read|game|offline)\('([.\w/-]+)'\)/g),
  m=>path.posix.normalize((m[1]==='game'?'game/':dir)+m[2]));
 links(source,files,'worker-order');
}
compare('worker-files',...[build,studio].map(s=>edges.filter(e=>e.from===s&&e.kind==='worker-order').map(e=>e.to)));
// Trace dependencies out of the approved roots. Record edges before resolving them.
// A catalog registration, require inside a guarded branch and actual execution are distinct.
const selectors=[],external=[],parsed=new Set(),dataOnly=[],deferred=new Set();
const pattern=/^(?:campaign|game|tools\/(?:release|studio|architecture_audit\/guidance))\//;
const extension=/\.[cm]?js$/;
function getLocal(file,value,kind,line){
 if(value.startsWith('node:')){core.add(value);return}
 if(!value.startsWith('.')){external.push({file,line,kind,ref:value});return}
 const local=path.posix.normalize(path.posix.join(path.posix.dirname(file),value));
 const found=[local,local+'.js',local+'.json',local+'/index.js'].filter(p=>Object.hasOwn(sources,p));
 if(found.length!==1||!pattern.test(found[0])){
  problems.push({file,line,kind:'outside current static scope',ref:value});return;
 }
 const target=found[0];
 if(metadataOnly.has(target)){
  problems.push({file,line,kind:'blocked reference to isolated input',target});
  return;
 }
 take(target);add(file,target,kind,line);
}
function token(n){
 if(n?.type==='Identifier')return n.name;
 if(n?.type==='ThisExpression')return 'this';
 if(n?.type==='MemberExpression')return token(n.object)+(n.computed?'[]':'.'+n.property.name);
 return '?';
}
const boundary=/(?:^|\.)(?:readFile(?:Sync)?|read|writeFile(?:Sync)?|renameSync|openSync|importScripts|eval|Function|runIn\w+Context|Worker|load|bindFiles|postMessage|spawn(?:Sync)?|execFile(?:Sync)?)$/;
const variants=/\b(?:legacy\w*|readerVersion|edition\w*|priorReader|priorRules|revision|version|compatibility|creator|prior|historical\w*|usePrimary|extended|campaign|[\w.]+\.board|[\w.]+\.unified|[\w.]+\.reader)\b/i;
function scan(file){
 const text=take(file),ast=parse(text,{ecmaVersion:'latest',sourceType:file.endsWith('.mjs')?'module':'script',locations:true,allowHashBang:true,allowReturnOutsideFunction:file.endsWith('.cjs')});
 function walk(n,scope,guard,parent){
  if(!n?.type)return;
  const line=n.loc.start.line;
  if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(n.type)){
   scope=n.id?.name||parent?.id?.name||parent?.key?.name||scope+'@'+line;
  }
  if(['IfStatement','ConditionalExpression','SwitchStatement','LogicalExpression'].includes(n.type)){
   const test=n.test||n.discriminant||n.left;
   if(variants.test(text.slice(test.start,test.end)))selectors.push({file,line,scope,type:n.type});
   guard=line;
  }
  if(['ImportDeclaration','ImportExpression','ExportAllDeclaration','ExportNamedDeclaration'].includes(n.type)&&n.source){
   if(typeof n.source.value==='string')getLocal(file,n.source.value,'import',line);
   else dynamic.push({file,line,scope,kind:'computed-import'});
  }
  if(n.type==='CallExpression'||n.type==='NewExpression'){
   const name=token(n.callee),arg=n.arguments[0],v=arg?.type==='Literal'?arg.value:undefined;
   if(['require','require.resolve','module.require'].includes(name)){
    if(typeof v==='string')getLocal(file,v,guard?name+'-guarded':name,line);
    else dynamic.push({file,line,scope,kind:'computed-require'});
   }else if(boundary.test(name)||name.endsWith('[]')){
    dynamic.push({file,line,scope,kind:name.endsWith('[]')?'computed-call':name});
   }
  }
  for(const child of Object.values(n)){
   if(Array.isArray(child)){for(const c of child)if(c?.type)walk(c,scope,guard,n)}
   else if(child?.type)walk(child,scope,guard,n);
  }
 }
 walk(ast,'module',0,null);
}
for(const file of texts.keys()){
 if(!extension.test(file))continue;
 // Unloaded test and diagnostic runners are outside this graph. Never use require on them.
 if(!pattern.test(file)||/(^|\/)(?:tests?|fixtures?|examples?)\//.test(file)){deferred.add(file);continue}
 scan(file);parsed.add(file);
}
const checkedText=(f,anchor)=>{
 const text=take(f),at=text.indexOf(anchor);
 assert(at>=0,'Recheck '+f+' anchor '+anchor);
 return text.slice(0,at).split('\n').length;
};
const prefix={g:'game/',c:'campaign/',j:native,o:dir,s:dir+'sync/',u:'tools/release/'};
function filename(tag){
 if(!tag.includes(':'))return tag;
 const [k,f]=tag.split(':');
 assert(prefix[k]);
 return prefix[k]+f+({g:'.js',c:'.cjs',j:'.java',o:'.js',s:'.cjs',u:'.cjs'})[k];
}
const routeFile='tools/universal_effects/routes-map.json';
const journeys=JSON.parse(safe(routeFile));
for(const [route,record] of Object.entries(journeys)){
 assert(record.authority&&record.review&&record.steps.length>1);
 record.steps=record.steps.map(([tag,anchor])=>{
  const file=filename(tag);
  const line=checkedText(file,anchor);
  assert(!extension.test(file)||parsed.has(file),'Unmapped module '+file);
  return {file,line,anchor};
 });
 for(let i=1;i<record.steps.length;i++){
  const x=record.steps[i-1],y=record.steps[i];
  add(x.file,y.file,'route:'+route,x.line);
 }
}
// Detect unclassified producer changes, even in files that are only represented by data.
const catalogs=names.filter(n=>/^tools\/engine_registry\/catalog\/[^/]+\.json$/.test(n));
const records=catalogs.flatMap(json);
const registry=records.map(row=>{
 const found=new Set();
 for(const glob of row.sources){
  assert(!/[?\[]/.test(glob),'Unsupported catalog wildcard');
  const pieces=glob.split('*').map(x=>x.replaceAll('.','\\.'));
  const re=new RegExp('^'+pieces.join('.*')+'$');
  for(const f of names)if(re.test(f))found.add(f);
 }
 const matched=[...found].filter(f=>Object.hasOwn(inputs,f)).sort();
 for(const f of matched)(owners[f]??=[]).push(row.id);
 return {id:row.id,total:found.size,inGraph:matched,outside:[...found].filter(f=>!Object.hasOwn(inputs,f)).sort()};
});
const nodeIds=Object.keys(inputs).sort(),graph={},kindSummary={};
for(const name of nodeIds){
 graph[name]={owners:(owners[name]||[]).sort(),inputs:[],consumers:[],
  ...(recoveryOnly.includes(name)?{scope:'recovery-only, isolated, no live reachability inferred'}:
    metadataOnly.has(name)?{scope:'provenance only'}:{})};
 if(!parsed.has(name))dataOnly.push(name);
}
for(const [i,e] of edges.entries()){
 graph[e.from].inputs.push(i);graph[e.to].consumers.push(i);
 kindSummary[e.kind]=(kindSummary[e.kind]||0)+1;
}
const noOwner=nodeIds.filter(f=>!owners[f]?.length);
const overlaps=nodeIds.filter(f=>owners[f]?.length>1);
const workerSet=new Set(edges.filter(e=>e.kind==='factory-root').map(e=>e.to));
const redirects=[...adapters,'campaign/session-journal40.cjs','campaign/session-rule-preferences.cjs'];
const workerUnknown=[];
for(const f of workerSet)for(const i of graph[f].inputs){
 const e=edges[i];
 if(!/^require|^runtime-order|^import/.test(e.kind)||redirects.includes(e.to))continue;
 if(e.from===desktop&&(e.to==='campaign/dm-desktop.cjs'||e.line>checkedText(desktop,'// The Android document bridge')))continue;
 if(pins[e.to]||edges.some(x=>x.to===e.to&&x.kind==='offline-input'))workerSet.add(e.to);
 else workerUnknown.push(e);
}
// Join the observed desktop manifest to public pins without reading any historical code.
const assemblyPath='evidence/production/universal-effects/r1/coordination/assembly.json';
const record=safe(assemblyPath),proof=JSON.parse(record);
assert.equal(proof.snapshot.baseline,digest);
assert.equal(proof.snapshot.matches,0);
for(const [f,hash] of Object.entries(proof.reviewedInputs))assert.equal(inputs[f],hash,'Unmatched review input '+f);
const patched=Object.keys(pins).filter(f=>pins[f].kind==='patch-required').sort();
assert.deepEqual(patched,Object.keys(proof.excludedRecipes).sort());
for(const file of patched){
 const observed=proof.excludedRecipes[file];
 assert(observed.witnessed&&observed.source===inputs[file]&&observed.emitted===base[file].sha256&&!delta[file]);
}
const desktopSources=[...new Set([...Object.keys(pins),...extras])].filter(f=>!adapters.includes(f)).sort();
assert.equal(desktopSources.length,proof.sources);
const generated=[...adapters,...['bindings.cjs','compile.cjs','content.bin','content.json'].map(n=>dir+'pack/'+n)].sort();
assert.deepEqual(generated,proof.generated);
assert.deepEqual(Object.keys(proof.otherTransforms).sort(),['campaign/dm-desktop.cjs',desktop,host].sort());
assert.equal(desktopSources.length+generated.length,proof.outputs);
for(const f of metadataOnly)assert.equal(graph[f].consumers.length+graph[f].inputs.length,0,'Unexpected link '+f);
const holds={
 'producer':'Eight edited spell inputs. No generated code materialized. Reconcile injected desktop and worker transformations separately.',
 'release':'Retained executable selectors in desktop diagnostics and prior APK comparison. Never run this route before isolation.',
 'resolution':'Separate incident board/group dispatch, per-campaign actions and version-dependent restore. One resolution authority remains unproven.',
 'inventory':'Static references include branches that may not ship. Unknown external inputs, indirect calls, and ownership conflicts require 1.4 disposition.',
 'performance':'No equivalent current physical profile. Do not freeze new budgets from these static observations.'
};
const out={
 'inputs.json':ordered(inputs),
 'routes.json':{task:'1.1',snapshot:digest,acorn:version,staticOnly:true,approved:false,
  scope:'Source references and selector gates. No execution or permission to reuse. Route links encode handoffs, not import order.',
  roots,journeys,holds,issues:problems,transforms:pins,external,core:[...core].sort(),deferred:[...deferred].sort(),
  desktopEvidence:{record:assemblyPath,sha256:sha(record),sourcesExpectedByRecipe:desktopSources,generated,
   scope:'Names and counts from static selectors against coordinator receipt. No deployed bytes or runtime observation.'},
  worker:{reachableBeforeRewrites:[...workerSet].sort(),redirects,unregisteredBeforeRewrites:workerUnknown},
  counts:{files:nodeIds.length,parsed:parsed.size,records:records.length,selectors:selectors.length,dynamic:dynamic.length,
   edges:edges.length,kinds:kindSummary,withoutRegistryOwner:noOwner.length,overlapping:overlaps.length}},
 'edges.json':{index:'Zero-based edge numbers. Input edges lead to dependencies or next handoffs, consumers reverse the direction.',graph,edges},
 'review.json':{noOwner,overlaps,registry,nonJs:dataOnly,selectors,dynamic}
};
const write=process.argv[2]==='--write';
assert.equal(process.argv.length,write?3:2);
for(const [name,object] of Object.entries(out)){
 const file=path.join(root,data,name);
 const lines=name==='edges.json'||name==='review.json'?JSON.stringify(object):JSON.stringify(object,null,2);
 const bytes=Buffer.from(lines+'\n');
 if(write){
  assert.equal(fs.realpathSync(path.dirname(file)),path.dirname(file));
  const temp=file+'.tmp-'+process.pid;
  fs.writeFileSync(temp,bytes,{flag:'wx'});fs.renameSync(temp,file);
 }else assert(sha(safe(data+name))===sha(bytes),'Stale evidence '+name);
}
console.log(JSON.stringify({files:nodeIds.length,parsed:parsed.size,edges:edges.length,registered:Object.keys(pins).length,
 worker:workerSet.size,redirects:redirects.length,unknown:workerUnknown.length,issues:problems.length,
 journeys:Object.keys(journeys).length,selectors:selectors.length,dynamic:dynamic.length,external:external.length,
 catalog:registry.length,noOwner:noOwner.length,overlaps:overlaps.length,inputDigest:sha(safe(data+'inputs.json'))}));
