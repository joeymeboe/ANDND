'use strict';
// Cross-check current grant origins, decision owners and actual commands.
// Historical 43 pins remain immutable and carry no authorization here.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const K=require('../../../campaign/game-runtime.cjs').Characters.creator2;
const base='private/architecture-audit/5.4/';
const paths=['ui/grants','ui/executions','code/activation','code/technique-monk','code/technique-pugilist'];
const source=Object.fromEntries(paths.map(n=>[n+'.json',crypto.createHash('sha256').update(fs.readFileSync(base+n+'.json')).digest('hex')]));
const [grants,executions,openings,monk,pug]=paths.map(n=>JSON.parse(fs.readFileSync(base+n+'.json')));
for(const x of [grants,executions,monk,pug])assert.deepEqual(x.errors,[]);
assert.equal(executions.grants,source['ui/grants.json']);
const checkHead=(k)=>assert.match(k,/^[a-f0-9]{64}$/);
for(const seat of ['hero','ally'])for(const level of [1,5])for(const cls of Object.keys(K.classes)){
 const matches=grants.runs.filter(r=>r.cls===cls&&r.phase==='exploration'&&r.level===level&&r.seat===seat);
 assert.equal(matches.length,1);
 for(const key of ['before','saved','options'])checkHead(matches[0][key]);
}
for(const r of openings){
 const grant=grants.runs.find(x=>x.phase==='encounter'&&x.before===r.head&&x.cls===r.cls);
 assert(grant);assert(r.casts.length||['pugilist','tarocchi'].includes(r.cls));
 for(const c of r.casts)checkHead(c.head);
}
for(const id of ['martial-arts','flurry-of-blows','flurry-topple','flurry-disrupt','pug-topple','pug-shove','pug-drive','pug-push','pug-grapple','pug-clinch','pug-dash']){
 const row=[...monk.runs,...pug.runs].find(r=>r.id===id);
 assert(row);checkHead(row.after);assert.notEqual(row.head,row.after);
}
assert(executions.runs.length);
for(const r of executions.runs)assert(r.restored&&r.staleRefused);
console.log('Live grants, ordered party seats, current commands, cold restore, stale refusal and follow-up checks',grants.runs.length,executions.runs.length,openings.length);
console.log(JSON.stringify(source));
