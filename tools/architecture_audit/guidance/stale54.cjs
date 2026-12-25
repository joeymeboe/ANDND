'use strict';
// Proposed applicability only. Never execute an archived entry or restore its inputs.
const fs=require('fs'),path=require('path').posix,A=require('assert/strict'),{hash}=require('./policy.cjs');
const p='private/architecture-audit/',base=p+'5.4/',dest=base+'ui/applicability/';
fs.mkdirSync(dest,{recursive:true});
const read=file=>JSON.parse(fs.readFileSync(file+'.json')),registry=read(base+'ui/registry'),map=read(base+'inventory/consumer-map'),crit=read(base+'ui/criteria'),additional=read(base+'ui/additional');
const old={};for(const line of fs.readFileSync(p+'2.3/aliases.jsonl','utf8').split('\n'))if(line){
 const r=JSON.parse(line);if(!r.parent&&/^(tests|game|campaign)\//.test(r.path))old[r.path]=r.sha256;
}
const proofs={},uncertain={};
function add(id,reason,observed,links,anchors=[],replacement){
 const source=hash(fs.readFileSync(id)),criterion=(crit[id]||additional[id]).criterion;
 A(registry.tests.open.includes(id)&&!proofs[id]&&observed&&reason&&map[id].source===source,id);
 const proofFile=dest+hash(id)+'.json',status=replacement?'superseded':'unaffected';
 const item={id,source,verified:true,observed,criterion,anchors,links,scope:'Applicability review only. No historical execution or approval.'};
 if(replacement)A(registry.tests.passed.includes(replacement));
 fs.writeFileSync(proofFile,JSON.stringify(item,null,1));
 proofs[id]={source,criterion,status,reason,proofFile,proof:hash(fs.readFileSync(proofFile)),...(replacement?{replacement}:{})};
}
function closure(file,seen={}){
 if(seen[file])return seen;
 if(!old[file]||!/^((campaign|game|tests)\/[A-Za-z0-9._/-]+)\.(?:c?js|json)$/.test(file)||!fs.existsSync(file)||fs.realpathSync(file)!==path.resolve(file))throw Error('unverified input '+file);
 const text=fs.readFileSync(file,'utf8');seen[file]=hash(text);
 if(seen[file]!==old[file])throw Error('affected '+file);
 if(file.endsWith('.json'))return seen;
 if(/\b(?:eval|Function|Worker|execFileSync|import|fetch|readFileSync|readFile|createRequire|child_process|process\.env|process\.argv)\b/.test(text))throw Error('dynamic '+file);
 for(const m of text.matchAll(/\brequire\b/g)){
  const name=/^require\s*\(\s*['"]([^'"]+)['"]\s*\)/.exec(text.slice(m.index))?.[1];
  if(!name||!name.startsWith('.')&&!/^node:(assert(\/strict)?|crypto|util|path|test|buffer|os)$/.test(name))throw Error('computed '+file);
  if(name.startsWith('.'))closure(path.join(path.dirname(file),name),seen);
 }
 return seen;
}
for(const id of registry.tests.open){
 if(!['retired-dependency','retired-reference','mixed','uncertain','content-review','unreachable'].includes(map[id].kind))continue;
 try{
  const deps=closure(id,{});
  if(!/\.cjs$/.test(id)||!Object.keys(deps).length)continue;
  const owners=Object.keys(deps).slice(1,4).join(', ');
  if(!owners)continue;
  add(id,'No changed dependency in the pre-removal source closure for '+id+' through '+owners+'. Existing independent data or rules checks keep their original scope.','All '+Object.keys(deps).length+' local source digests match the pre-removal inventory. Local imports use literal paths and this subset has no file reader or generated loader.',deps);
 }catch(e){uncertain[id]=e.message}
}
// These are specific fixed readers or refused selectors. Their callers and every
// independent accessibility, transport, save and rendering requirement stay open.
const exact={
 'production-stride26.cjs':["('0.26')",'The draw clock belongs to the exact signed 0.26 controller and cannot select current motion code.'],
 'production-actor-sheet26.cjs':['signed26.log','The sheet renderer requires the exact 0.26 game hash and embedded original scene mesh. It measures the archived role signatures only.'],
 'production-light28.cjs':['signed28.log','Contrast is measured only on the signed 0.28 scene. A supplied file must have the same digest. Current visibility is a separate requirement.'],
 'world-board38.cjs':["('0.38')",'The input-to-submission benchmark uses the 0.38 pinned board and the frozen trace38 replay. It cannot execute the current renderer.'],
 'world-replay38.cjs':['replay38.patch','Only two extracted signed 0.38 sections receive a digest-bound experimental patch in a temporary directory. Current replay, reserved operations and corruption controls remain separate.'],
 'legacy-page.cjs':['throw Error(\'Retired client','The former page helper now throws before loading any artifact. Each dependent test still needs an independent disposition.'],
 'legacy-ui.sh':['exit 1','The archive-only wrapper terminates before any archived UI fixture runs. No player requirement can be satisfied by invoking it.'],
 'legacy06/run.sh':['exit 1','The 0.6 archive wrapper stops before starting the old quest, size or combat probes. It cannot select gameplay or certify the current build.'],
 'production-dm-browser.sh':['exit 1','The signed 0.41 standalone Ask DM browser launcher stops before extracting a page. Authenticated Ask DM, consent and interrupted request checks remain separate.'],
 'client64.cjs':['Injected desktop client retired','The local serve function rejects before the injected draft player loads. No comparison against shared mobile actions, imports, switching or recovery is inferred.'],
 'minimap-fixture.cjs':["pin('0.35')",'This fixture factory patches the 0.35 shell with the retired Square host. It owns no standalone player checks. Its focus, input and camera consumers keep separate coverage.'],
 'area-lib.cjs':['Retired fixture dependency','This helper supplies static data and memory rows only. Requests for the removed Area and tactical command interfaces explicitly throw before a negative assertion. Its individual consumers are not exempt.']
};
for(const [name,[anchor,reason]] of Object.entries(exact)){
 const id='tests/'+name;A(registry.tests.open.includes(id));
 const lines=fs.readFileSync(id,'utf8').split('\n'),at=lines.findIndex(x=>x.includes(anchor));A(at>=0,id);
 const refs={};for(const dep of ['tests/pinned-android-html.cjs','tests/production-dm-releases.cjs']){
  if(lines.some(l=>l.includes('pinned-android-html.cjs')))refs[dep]=hash(fs.readFileSync(dep));
 }
 if(name==='area-lib.cjs'){
   const lib=require('../../../tests/area-lib.cjs');
   for(const k of ['AreaPlay','AreaStore','AreaDM','DMTactics'])A.throws(()=>lib[k],/Retired fixture dependency/);
   const d=lib.disk();A(d.write(0,['',''],'ok'));A(!d.write(1,['',''],'stale'));A.equal(d.read(0),'ok');
 }
 add(id,reason,reason+' Source anchor '+(at+1)+' in '+id+'. Scope limited to selector or fixed input.',refs,[{line:at+1,anchor}]);
 delete uncertain[id];
}
fs.writeFileSync(base+'ui/applicability.json',JSON.stringify(proofs,null,1));fs.writeFileSync(base+'ui/applicability-open.json',JSON.stringify(uncertain,null,1));console.log('Scope proposals',Object.keys(proofs).length);
