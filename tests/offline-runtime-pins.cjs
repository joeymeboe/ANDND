'use strict';
// Compare verified source pins, including the original Reader 41 table,
// against a disposable candidate. Do not import the historical deployment.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict'),sha=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const root=path.resolve(__dirname,'..');
require('../campaign/offline/release/candidate.cjs').isolated(({tree:release})=>{
const B=require('../campaign/offline/runtime/bundle.cjs'),g=B.graph();
const reviewed=require('../campaign/offline/runtime/reader41.json');
const scope=fs.readFileSync(path.join(root,'evidence/production/spells/overnight/exchange-live/allowlist.json'));
assert.equal(sha(scope),'89acec991bb091029d71ea2821b6f886e9773fabe2d810cae8b7ffd869b5cc15');
const allow=JSON.parse(scope),files=new Set([...g.sources.keys(),...g.input]);
const original=require('../evidence/production/death-house-offline/r2/chat2/unfiltered-before.json');
const inherited=Object.keys(reviewed).filter(id=>reviewed[id].edits);
assert.equal(inherited.length,8);
for(const id of inherited)assert(allow.includes(id));
for(const id of allow)assert(files.has(id),id);
const host=id=>!id.includes('/offline/');
const legacy=[...files].filter(host);
const trim=(s,id)=>id==='campaign/session-desktop40.cjs'?s.split('// The Android document bridge')[0]:s;
for(const id of legacy){
 const file=path.join(release,id);
 const v=reviewed[id],patch=require('../campaign/offline/runtime/reader53.json')[id];
 if(patch)assert.equal(patch.before,v??null);
 assert.equal(sha(trim(B.reviewedSource(id),id)),patch?.sha256??v?.sha256??v,id);
 assert.equal(fs.realpathSync(file),file);
 assert.equal(sha(trim(B.reviewedSource(id),id)),sha(trim(fs.readFileSync(file,'utf8'),id)),id);
}
for(const id of g.omitted)assert(!fs.existsSync(path.join(release,id)),id);
const removed=original.files.filter(id=>host(id)&&!files.has(id));
const absent=removed.filter(id=>!fs.existsSync(path.join(release,id)));
const reach=Object.values(g.imports['campaign/spell-build/routes.cjs']).filter(id=>g.omitted.has(id));
const result={task:'42.1.1',baseline:'Reader 41 with reviewed source changes',workerBytes:Buffer.byteLength(B.assemble(g)),workerSha256:sha(B.assemble(g)),
 beforeModules:original.modules,modules:g.sources.size,reviewedFiles:legacy.length,exchangeMatched:allow.length,
 inherited,absent:absent.length,absentSpell:absent.filter(id=>id.includes('spell-')).length,
 absentOther:absent.filter(id=>!id.includes('spell-')),unreachable:removed.filter(id=>!absent.includes(id)),
 absentLazy:g.omitted.size,absentRoutes:reach.length};
// Exercise one approved and one unavailable lazy factory in a test-only
// copy of the worker loader. Neither probe runs in the actual signed source.
const key='campaign/offline/pack/read.cjs';
g.imports[key].routes='campaign/spell-build/routes.cjs';
g.sources.set(key,g.sources.get(key)+`
 const rules=require('routes').entries;
 function get(id){return rules.find(r=>r.id===id).load()}
 if(!get('fire-bolt'))throw Error('missing approved module');
 let failed=false;
 try{get('booming-blade')}catch(e){failed=e.message==='Offline session unavailable'}
 if(!failed)throw Error('unreviewed lazy import');
`);
const shell={};vm.compileFunction(B.assemble(g),['globalThis'])(shell);
assert(shell.HouseRuntime);
result.lazy='fire-bolt loaded and absent booming-blade module refused';
console.log(JSON.stringify(result,null,2));
 }).catch(error=>{console.error(error.stack.split('\n').slice(0,6).join('\n'));process.exitCode=1});
