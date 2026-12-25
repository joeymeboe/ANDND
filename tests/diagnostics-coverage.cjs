'use strict';
// Compare reviewable routing keys, never campaign content or generated values.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const {stages,reasons,owners,nativeOwners}=require('../tools/diagnostics-coverage.cjs');
const read=f=>fs.readFileSync(f,'utf8');
const build=read('game/build.cjs');
const modules=vm.runInNewContext(build.match(/const edition2=[^;]+;/)[0]+
 build.slice(build.indexOf('const release=true'),build.indexOf('const font='))+
 build.slice(build.indexOf('if(release)modules.splice'),build.indexOf('const scripts='))+'modules',{},{timeout:500});
const all=(source,re)=>[...new Set([...source.matchAll(re)].map(x=>x[1]))].sort();
const registry={};
for(const name of [...modules,'../campaign/offline/worker']){
 const file=name==='route-tree'?'game/route-tree-source.cjs':'game/'+name+'.js';
 const js=read(file).replace(/\/\* outside-client \*\/[\s\S]*?\/\* end-outside-client \*\//g,'');
 const surfaces=all(js,/\b(?:showPanel|show)\((?:other\?)?['"]([\w-]+)/g);
 if(name==='object-session')surfaces.length=0; // HUD item list, covered by panel open
 if(js.includes("'sessionCompanionSheet':'sessionJournal'"))surfaces.push('sessionJournal');
 const routes=all(js,/(?:\b(?:id|key|op|action|data\.op|m\.op)|\b(?:id|key)\.startsWith\()\s*(?:===|!==)?\s*['"]([\w-]+)/g);
 if(name==='../campaign/offline/worker'){
   // Inventory direct commands even when no separate guard names them.
   // Bound the scan to dispatch's switch and exclude nested case labels.
   const dispatch=js.match(/\bfunction\s+dispatch\s*\(\s*m\s*\)\s*\{\s*^([ \t]*)switch\s*\(\s*m\.op\s*\)\s*\{([\s\S]*?)^\1\}/m);
   assert(dispatch,'Worker command dispatch requires review');
   const indent=dispatch[2].match(/^([ \t]+)case\b/m)?.[1];
   assert(indent,'Worker command cases require review');
   const cases=all(dispatch[2],new RegExp(String.raw`^${indent}case\s+['"]([\w-]+)['"]\s*:`,'gm'));
   routes.push(...cases.filter(key=>!routes.includes(key)));
   routes.sort();
 }
 const controls=all(js,/\b(?:button|btn|round|nav|item)\(['"]([\w -]+)['"]/g);
 const events=all(js,/(?:\blisten\(|addEventListener\(|\blisten\(\w+,)\s*['"]([\w-]+)['"]/g);
 const callbacks=[...js.matchAll(/\bon(click|input|change|message|error|pointer\w+)\s*=/g)].map(m=>m[1]).sort();
 const hooks=all(js,/\bAppTrace\??\.(\w+)/g);
 registry[name]=Object.fromEntries(Object.entries({surfaces,routes,controls,events,callbacks,hooks}).filter(([,v])=>v.length));
}
const dir='android/src/io/joey/briarwick/';
const native={manifest:all(read('android/AndroidManifest.xml'),/<(?:activity|receiver|service|provider|action) android:name="([^"]+)"/g)};
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.java')).sort()){
 const source=read(dir+file);
 native[file]=all(source,/(?:@JavascriptInterface\s+public (?:synchronized )?\w+ |\b(?:protected|public) (?:void|boolean) (?=on[A-Z]|shouldOverride))([\w]+)\(/g);
}
native['UpdatePanel.java']=all(read(dir+'UpdatePanel.java'),/\bitem\(list,"([^"]+)"/g);
const actual={registry,native};
const file='tests/diagnostics-surfaces.json';
if(process.argv[2]==='--candidate')console.log(JSON.stringify(actual,null,1).replace(/\[\n[^\[]*?\]/g,x=>JSON.stringify(JSON.parse(x))));
else{
 const check=(groups,keys)=>{
   const mapped=groups.flatMap(row=>row.at(-1).split(' '));
   assert.deepEqual(mapped.sort(),keys.sort(),'Unclassified or duplicate module');
   for(const row of groups){
     for(const id of row[1])assert(stages[id],row[0]);
     if(row.length===4)assert(fs.existsSync('tests/'+row[2]+'.cjs'),row[2]);
   }
 };
 check(owners,Object.keys(registry));
 check(nativeOwners,Object.keys(native).filter(k=>k!=='manifest').map(k=>k.slice(0,-5)));
 assert.deepEqual(actual,JSON.parse(read(file)),'Unreviewed app routes. Run with --candidate and review the diff.');
 const trace=read('game/app-trace.js');
 for(const row of Object.values(registry))for(const screen of row.surfaces||[]){
   assert(trace.includes(screen+':')||screen==='sessionDM'&&trace.includes("startsWith('sessionDM')"),screen+' missing a classification');
 }
 for(const [key,obj,max] of [['stage',stages,96],['reason',reasons,63]])for(const id in obj)assert(+id<=max,key);
 console.log(Object.keys(registry).length,'client/worker modules,',Object.keys(native).length-1,'Android classes');
}
