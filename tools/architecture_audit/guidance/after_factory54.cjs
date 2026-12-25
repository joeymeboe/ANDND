// Journal verification and public selector review only. Never require any game or old module.
'use strict';
const A=require('assert/strict'),fs=require('fs'),{hash}=require('./policy.cjs');
const root='private/architecture-audit/',d=root+'5.4/',q=root+'4.1/',pins={};
const bytes=f=>{const b=fs.readFileSync(f);pins[f]=hash(b);return b},read=f=>JSON.parse(bytes(f)),lines=f=>bytes(f).toString().trim().split('\n').map(JSON.parse);
const {rows}=read(d+'ui/factory-review-v3.json'),approved={},journals={};
for(const batch of ['pack54','factory54']){
 const f=q+'operations-'+batch+'.jsonl',ops=lines(f),j=q+'application-'+pins[f]+'.jsonl';
 const verified=lines(j).filter(r=>r.state==='verified');
 A.equal(verified.length,ops.length);
 if(batch==='factory54')A.equal(pins[j],'d06cf10bc882c22d0562bb2020715dd2ef261cf0386bddb666cb6195434baafd');
 for(const r of ops){
  A(!approved[r.path]);A.equal(rows[r.path].projected,r.after);A.equal(rows[r.path].pin,r.before);
  A(verified.some(v=>v.id===r.id&&v.after===r.after));approved[r.path]=r.after;
 }
 journals[batch]=ops.length;
}
const m=read(d+'inventory/consumer-evidence.json'),desktop=read(d+'inventory/candidate.json').inventory;
const live=new Set([...m.client,...m.worker,...Object.keys(desktop)]);
const scan=new Set([...live,'campaign/game-runtime.cjs','campaign/offline/build-worker.cjs','campaign/offline/runtime/bundle.cjs','campaign/offline/release/stage.cjs','campaign/offline/release/candidate.cjs']);
for(const f of Object.keys(rows)){bytes(f);A.equal(pins[f],approved[f]||rows[f].pin,f);if(approved[f])A(!live.has(f))}
for(const x of ['forge63','import63r','exceptions71','playtesting70','compiler64','interpretation68']){
 const dir='campaign/'+x+'/';
 for(const p of fs.readdirSync(dir,{recursive:true}))if(/\.(?:c?js|py)$/.test(p)&&!p.includes('node_modules/')&&!p.includes('fixtures/'))scan.add(dir+p);
}
const dynamic=[],matches=[],absent=[];
for(const f of scan){
 if(!/\.(?:c?js|py)$/.test(f))continue;
 if(!fs.existsSync(f)){absent.push(f);continue} A.equal(fs.realpathSync(f),require('path').resolve(f));
 const txt=bytes(f).toString();
 for(const [i,line] of txt.split('\n').entries()){
  if(/^\s*(?:\/\/|#)/.test(line))continue;
  if(/\b(?:require(?:\.resolve)?|import|eval|importScripts|new Function|__import__|importlib\.import_module)\(\s*[^\s'"]|vm\.(?:runIn|compileFunction)/.test(line))dynamic.push([f,i+1]);
  for(const p of Object.keys(approved))if(line.includes(p)||line.includes(p.replace(/^(?:game|campaign)\//,'')))matches.push([f,i+1,p]);
 }
}
const reviewed={
 'game/build.cjs:61':'Syntax check of assembled source list',
 'campaign/game-runtime.cjs:24':'Fixed shared rules list wrapped as a classic script',
 'campaign/room-geometry43.cjs:27':'Author survey requests fixed package37 editor, no gameplay choice. Protected contents excluded.',
 'campaign/offline/build-worker.cjs:16':'Syntax check of bundled worker',
 'campaign/offline/runtime/bundle.cjs:113':'Read-only shared rule list through isolated fixed VM environment',
 'campaign/offline/release/stage.cjs:14':'Literal game-runtime, session-desktop40, dm-house43, session-zero44 and offline adapter names at all invocations. External prior stages not inspected.',
 'campaign/offline/release/stage.cjs:142':'Candidate worker evaluation in synthetic shell',
 'campaign/import63r/index.cjs:13':'Source digest only, fixed playtesting70 modules including registered'
};
for(const [f,line] of dynamic)A(reviewed[f+':'+line]||f==='campaign/exceptions71/adapters/__init__.py',f+':'+line);
A.deepEqual(absent,['campaign/offline/pack/bindings.cjs']);
const generated=bytes('campaign/offline/release/candidate.cjs').toString().split("desktop.set('campaign/offline/pack/bindings.cjs',`")[1].split('`);')[0];
A.equal(hash(generated),desktop[absent[0]]);
A(matches.every(([f,i,p])=>f==='campaign/forge63/stage.cjs'&&p==='game/world.js'&&bytes(f).toString().split('\n')[i-1].includes("'world.json'")));
const out={reviewed,distinctions:['exceptions71 Python require(condition) asserts claims, no import','world.json is data','bindings.cjs generated from indexed candidate template, digest verified','No active match to either excision batch. Protected editor and prior installed bytes excluded.'],task:'5.4',journals,approved,reviewed:Object.keys(rows).length,scan:scan.size,dynamic,matches,absent,pins};
console.log(journals,absent,dynamic,matches.slice(0,20),matches.length);
fs.writeFileSync(d+'ui/factory-post.json',JSON.stringify(out,null,1));
