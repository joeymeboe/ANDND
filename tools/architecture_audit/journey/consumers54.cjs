// node --expose-internals tools/architecture_audit/journey/consumers54.cjs
// Static triage only. Never import the reviewed tests, their fixtures or archived executables.
'use strict';
const fs=require('node:fs'),A=require('node:assert/strict'),path=require('node:path').posix;
const parse=require('internal/deps/acorn/acorn/dist/acorn').parse;
const root='private/architecture-audit/',out=root+'5.4/inventory/',ui=root+'5.4/ui/';
const raw=f=>fs.readFileSync(f,'utf8'),json=f=>JSON.parse(raw(f)),hash=v=>require('node:crypto').createHash('sha256').update(v).digest('hex');
const read=n=>json(ui+n+'.json'),base=read('check-status').checks,extra=read('additional'),joined={...base,...extra};
const contract=json(root+'5.1/contracts.json'),bell=json(root+'5.4/code/bell-requirements.json'),supp=read('supplement');
A.deepEqual(Object.keys(joined).sort(),Object.keys({...contract.checkFindings,...bell.checks,...supp.checks}).sort());A.equal(Object.keys(joined).length,596);
const prior={...json(root+'5.2/inventory/check-map.json').sources,...json(out+'check-map.json').sources};
const pinned=json(out+'candidate.json').inventory,scope=json(out+'relevance.json');
const runtime=require('../../../campaign/game-runtime.cjs');let worker,workerDrift=null;
try{worker=require('../../../campaign/offline/runtime/bundle.cjs').graph()}catch(e){
 if(!/^(campaign|game)\/[\w./-]+$/.test(e.message))throw e;
 workerDrift=e.message;worker={sources:new Map(json(out+'runtime.json').files.map(k=>[k,true])),input:[]};
}
const graph=new Set([...worker.sources.keys(),...worker.input,'campaign/offline/worker.js','campaign/offline/runtime/entry.cjs']);
const build=raw('game/build.cjs'),scripts=new Set(['game/hero-pack.cjs','game/hero-styles.js','game/index.html','game/build.cjs']);
for(const block of [build.slice(build.indexOf('const edition2='),build.indexOf('const shared=')),build.slice(build.indexOf('const modules='),build.indexOf('const mine='))]){
 for(const m of block.matchAll(/'([a-z][a-z0-9/-]*)'/g))for(const suffix of ['js','css']){
   const id='game/'+m[1]+'.'+suffix;if(fs.existsSync(id))scripts.add(id);
 }
}
A(scripts.has('game/house-offline.js')&&scripts.has('game/session-ui.js')&&!scripts.has('game/area-play.js'));
const active=id=>graph.has(id)||scripts.has(id)||Object.hasOwn(pinned,id);
const safe=id=>/^(?:tests|campaign|game|android|tools)\/[\w./-]+$/.test(id)&&!id.split('/').some(x=>['private','..','.'].includes(x))&&fs.existsSync(id)&&fs.realpathSync(id)===process.cwd()+'/'+id&&fs.lstatSync(id).isFile();
const sources={},cache=new Map(),cut=new Set();
for(const index of ['4.3/action-history.jsonl','4.1/operations-inactive.jsonl','4.1/operations-defaults.jsonl','4.1/operations-final54.jsonl','4.1/operations-bell54.jsonl']){
 for(const line of raw(root+index).trim().split('\n')){const v=JSON.parse(line);if(v.phase==='gameplay'&&/^(?:game|campaign)\//.test(v.path)&&!active(v.path))cut.add(v.path)}
}
const owners=/^(?:campaign\/(?:autoplay-linked|dm-session40|room-session40|dm-decisions|production-world|player-migration|player37-play|expedition[-.])|game\/(?:bell-|wolf-|expedition65\/|pack-adventure66|dm-world|area-play|world7[234]-game))/;
const authors=/^campaign\/(?:production-source|autonomous63|interpretation68|compiler64|prose68r|mapmaking|atlas63|experiments|runtime64|tables68x)\//;
const consumerHint=/^(?:tests\/(?:world75-|.*recover|.*restore|.*upgrade|.*migration|.*backup|.*transport|.*user|.*delivery|.*capacity|.*android-|.*privacy|.*storage|.*slots|.*staging))/;
const operational=/^campaign\/(?:mapmaking\/v2\/release|content-packs\/(?:host|release)|offline\/release)\b/;
const walk=(n,f,p)=>{if(!n||typeof n!=='object')return;if(n.type)f(n,p);for(const [k,v] of Object.entries(n))if(k!=='loc'&&v&&typeof v==='object')walk(v,f,n)};
const prop=n=>n.computed?n.property?.value:n.property?.name;
const obsolete=/pool-road-preview|^andnd\.adventure\.1\.|production-world\.html|#(?:areaLane|pickPugilist|bellQuest|sqBoard|opening)|\b(?:Bell|SquareUI)\./;
const legacy=/\b(?:BellSave|BellLane|AreaUI|AreaVault|AreaStore|SquareGame|DMWorld|ExploreUI|Expedition65|PackAdventure66|AreaPlay\.(?:step|create|request|options)|Square\.(?:step|create|validate))\b/;
const consumer=/\b(DMConnect|HouseRuntime|SessionUI|HouseOffline|CampaignCatalog|HouseReports|LegacyRecovery|CampaignApp|RoomOrbit|CreatorUI|ZeroLink)\b/;
const release=/\b(?:release-audit\.py|apksigner|aapt2|zero-updates45|AndroidManifest\.xml|pinned-android-html\.cjs|release\.sh|publish\.py|ANDROID_SERIAL|ANDROID_HOME)\b/;
const archive=/(?:\bANDND-0\.\d+|\/release\d{2,3}[a-z]?\/|\b(?:OLD_APK|PRIOR_RULES|AVD31|PINNED_APK)\b|pinned-android-html\.cjs)/;
function inspect(id){
 if(cache.has(id))return cache.get(id);
 const a={links:[],active:[],other:[],removed:[],legacy:[],selectors:[],archive:[],release:[],dynamic:[],missing:[],gate:[],mode:[]};cache.set(id,a);
 if(!safe(id)){a.dynamic.push('path');return a}
 const src=raw(id);sources[id]=hash(src);
 const push=(k,s)=>{if(!a[k].includes(s))a[k].push(s)};
 const flag=(k,re,s,n)=>{if(re.test(s))push(k,n)};
 if(!/\.[cm]?js$/.test(id)){a.dynamic.push('non-JS');let i=0;for(const s of src.split('\n')){i++;if(/^\s*#/.test(s))continue;if(/Retired client cannot establish.*exit 1/.test(s)){push('gate',i);break}flag('release',release,s,i);flag('archive',archive,s,i);flag('legacy',legacy,s,i);if(/campaign\/production-source/.test(s))push('other','campaign/production-source/');for(const m of s.matchAll(/(?:^|\s)(tests\/[\w/-]+\.cjs)\b/g))if(safe(m[1]))push('links',m[1])}return a}
 let tree;
 try{tree=parse(src,{ecmaVersion:'latest',locations:true,sourceType:id.endsWith('.mjs')?'module':'script',allowReturnOutsideFunction:true})}catch{a.dynamic.push('syntax');return a}
 const aliases=new Map(),ignore=new Set(),strings=new Map(),loaders=new Set();
 const value=n=>n?.type==='Literal'?n.value:n?.type==='Identifier'?strings.get(n.name):n?.type==='BinaryExpression'&&n.operator==='+'&&typeof value(n.left)==='string'&&typeof value(n.right)==='string'?value(n.left)+value(n.right):null;
 for(const m of src.matchAll(/\b(\w+)=\w+=>require\(['"](?:\.\.\/)+campaign\/['"]\+\w+\+['"]\.cjs['"]/g))loaders.add(m[1]);
 const firstBody=tree.body.find(n=>!n.directive);
 if(firstBody?.type==='ThrowStatement')a.gate.push(firstBody.loc.start.line);
 if(/(?:path\.join|path\.resolve)\([^)]*['"]campaign['"]/.test(src))for(const m of src.matchAll(/\b(\w+)=\w+=>require\(path\.(?:join|resolve)\([^)]*['"]campaign['"]/g))loaders.add(m[1]);
 const named=n=>n?.type==='CallExpression'&&n.callee.name==='require'&&/\/game-runtime\.cjs$/.test(n.arguments[0]?.value);
 walk(tree,(n,p)=>{
  if(n.type==='VariableDeclarator'&&n.id.name&&n.init?.type==='Literal'&&typeof n.init.value==='string')strings.set(n.id.name,n.init.value);
  if(n.type==='VariableDeclarator'&&named(n.init)){
   if(n.id.type==='ObjectPattern')for(const t of n.id.properties)if(t.value?.name)aliases.set(t.value.name,t.key.name);
   if(n.id.name)aliases.set(n.id.name,'*');
  }
  if(n.params)for(const t of n.params)if(t.name)ignore.add(t.name);
 });
 const dep=(v,n)=>{
  if(typeof v!=='string'){push('dynamic','require');return}
  if(!v.startsWith('.'))return;
  const part=path.join(path.dirname(id),v),to=[part,part+'.js',part+'.cjs',part+'/index.js'].find(safe);
  if(!to){push(v.includes('private')?'dynamic':'missing',v.includes('private')?'private input':n);return}
  if((to.startsWith('tests/')||/^tools\/architecture_audit\/(code|journey)\//.test(to))&&/\.[cm]?js$/.test(to)){push('links',to);return}
  push(active(to)?'active':'other',to);
 };
 walk(tree,(n,p)=>{
  const l=n.loc.start.line;
  if(n.type==='CallExpression'){
   if(n.callee.name==='require')dep(value(n.arguments[0]),l);
   if(loaders.has(n.callee.name)&&typeof value(n.arguments[0])==='string')dep(path.relative(path.dirname(id),'campaign/'+value(n.arguments[0])+'.cjs'),l);
   const key=n.callee.name||prop(n.callee);
   if(['readFile','readFileSync','exec','spawn','spawnSync','eval','runInThisContext','runInNewContext','execFileSync','require.resolve'].includes(key))push('dynamic',key);
   if(n.callee.name==='assemble'&&n.arguments.length&&/\{\s*assemble\s*\}\s*=\s*require\(['"][./]+game\/build.cjs/.test(src))push('removed','assemble(options)@'+l);
  }
  if(n.type==='ImportDeclaration')dep(n.source.value,l);
  if(n.type==='MemberExpression'&&aliases.has(n.object.name)&&!ignore.has(n.object.name)){
   let obj=aliases.get(n.object.name),field=prop(n);
   if(obj==='*'){obj=field;field=p.type==='MemberExpression'&&p.object===n?prop(p):null}
   if(!obj)return;
   if(!Object.hasOwn(runtime,obj)||field&&['Area','Square','AreaPlay','DMLink','DMRules','Tactics'].includes(obj)&&!Object.hasOwn(runtime[obj],field))push('removed',obj+(field?'.'+field:'')+'@'+l);
   else if(field||obj==='createTactics')push('active','campaign/game-runtime.cjs#'+obj);
  }
  let s=n.type==='Literal'&&typeof n.value==='string'?n.value:n.type==='TemplateElement'?n.value.raw:n.type==='Identifier'?n.name:null;
  if(!s)return;
  if(/^Injected desktop client retired|^Retired client cannot establish/.test(s))push('gate',l);
  if(obsolete.test(s))push('legacy',l);
  if(/^#session-|^#session$/.test(s))push('selectors','session@'+l);
  if(s==='--shared'||s==='--current'||s==='--canonical')push('mode',s);
  if(s==='ANDND-Play.html'||s.includes('ANDND-Play.html'))push('dynamic','document');
  if(/^(?:[a-z0-9-]+ )+[a-z0-9-]+$/.test(s)&&/\b(?:bell-quest|wolf-rules|dm-world|area-play|expedition65)\b/.test(s))push('legacy',l);
  flag('release',release,s,l);flag('archive',archive,s,l);flag('legacy',legacy,s,l);
  const m=s.match(consumer);if(m)push('selectors',m[1]+'@'+l);
  for(const m of s.matchAll(/(?:^|\/)((?:game|campaign)\/[\w/-]+\.(?:js|cjs|json|css|html))(?:$|[\s'"])/g))if(active(m[1]))push('active',m[1]);else if(cut.has(m[1])||authors.test(m[1])||owners.test(m[1]))push('other',m[1]);
 });
 return a;
}
const map={},counts={};
for(const [id,j] of Object.entries(joined)){
 const queue=new Set([id]),entries=[],direct=inspect(id),pin=sources[id];
 A(pin,id);
 for(const k of queue){const a=inspect(k);for(const link of a.links)queue.add(link);entries.push([k,a])}
 const first=(key,pred=()=>true)=>{for(const [owner,a]of entries){const v=a[key].find(pred);if(v!==undefined)return [owner,v]}return null};
 const impact=first('active',v=>!['campaign/game-runtime.cjs','game/build.cjs','game/area.js','campaign/rules-expansion/record.cjs'].includes(v)&&!v.includes('#'));
 const selector=first('selectors'),common=first('active'),missing=first('removed'),legacyHit=first('legacy'),unresolved=first('missing'),artifact=first('archive'),delivery=first('release'),dynamic=first('dynamic');
 const excluded=first('other',v=>!operational.test(v)&&(cut.has(v)||owners.test(v))),authoring=first('other',v=>authors.test(v)),block=first('gate'),branch=first('mode');
 const local=scope[id],current=impact||selector,retired=legacyHit||missing||excluded||block;
 const operation=first('active',v=>v.includes('#')&&!['Area','AreaPlay','Square'].includes(v.split('#')[1]));
 const hold=local?.status==='open'||consumerHint.test(id);
 const blocked=block&&block[0]===id&&!branch&&id!=='tests/independent.sh';
 const appScope=!hold&&!branch&&!current&&!operation&&!artifact&&!delivery;
 const changed=[...queue].filter(p=>prior[p]&&prior[p]!==sources[p]);
 const app=entries.flatMap(([,a])=>a.active.map(v=>v.split('#')[0])).filter((v,i,t)=>t.indexOf(v)===i);
 const drift=app.filter(p=>prior[p]&&safe(p)&&prior[p]!==hash(raw(p)));
 const status=j.status||'open',pending=!['passed','superseded','unaffected'].includes(status)||!!j.source&&j.source!==pin;
 let kind=local?.status==='open'&&local.followup?.startsWith('5.5')?'release':
  blocked&&!hold?'unreachable':current&&retired?'mixed':current?'active':
  hold?'protected-review':branch?'conditional':
  authoring&&appScope?'content-review':
  (missing||excluded||block)&&appScope?'retired-dependency':
  retired?'retired-reference':delivery||artifact?'release-review':
  operation?'shared-api':common?'shared-helper':'uncertain';
 const evidence={impact,operation,excluded,authoring,block,branch,selector,missing,legacyHit,unresolved,artifact,delivery,dynamic,common};
 map[id]={status,pending,kind,source:pin,changed,drift,evidence:Object.fromEntries(Object.entries(evidence).filter(([,v])=>v)),helpers:queue.size-1,...local?{scope:local.followup||local.status}:{}};
 if(pending)(counts[kind]??=[]).push(id);
}
const missingByGroup={};
for(const [id,r]of Object.entries(map))if(r.pending){
 const q=r.evidence;
 const target=q.missing?.[1]?.split('@')[0]??q.excluded?.[1]??q.impact?.[1]??q.authoring?.[1]??q.selector?.[1]?.split('@')[0]??q.operation?.[1]??r.scope??'inspect';
 (missingByGroup[r.kind]??={})[target]??=[];missingByGroup[r.kind][target].push(id);
}
const report={workerDrift,total:Object.keys(map).length,open:Object.values(counts).reduce((n,a)=>n+a.length,0),counts:Object.fromEntries(Object.entries(counts).map(([k,v])=>[k,v.length])),inventory:{worker:graph.size,client:scripts.size,desktop:Object.keys(pinned).length,inspected:cache.size},join:hash(JSON.stringify(joined))};
report.groups=Object.values(missingByGroup).reduce((n,a)=>n+Object.keys(a).length,0);
fs.writeFileSync(out+'consumer-groups.json',JSON.stringify(missingByGroup,null,1)+'\n');
fs.writeFileSync(out+'consumer-map.json',JSON.stringify(map)+'\n');
fs.writeFileSync(out+'consumer-summary.json',JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(out+'consumer-evidence.json',JSON.stringify({sources,worker:[...graph].sort(),client:[...scripts].sort(),desktopPin:hash(raw(out+'candidate.json')),facts:Object.fromEntries(cache)})+'\n');
console.log(report)
