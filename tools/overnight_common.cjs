'use strict';
// Join independent proof axes with a specific release, never infer a pass
// on a different axis or substitute a desktop fixture for an app route.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(__dirname,'../evidence/production/spells/overnight');
const version=Number(process.argv[2]);
a(Number.isSafeInteger(version)&&version>=94,'Choose a reviewed release number');
const get=x=>JSON.parse(fs.readFileSync(path.join(root,x+'.json'),'utf8'));
const index=get('common/index'),access=get('access'+version+'/results');
const basic=get('common-access/results'),extra=get('common-access/extended');
const recovery=get('common-recovery/coverage'),interrupt=get('common-interrupt/coverage');
const sources=new Map(),paid=new Map(index.inventory.entries.map(r=>[r.id,r]));
for(const src of [basic,extra,recovery])a.equal(index.edition,src.edition);
a.equal(access.summary.appVersion,version);a.deepEqual(access.summary.holds,[]);
a.equal(paid.size,479);
function record(id,file,key){
 a(paid.has(id)&&!sources.has(id)&&recovery.rows[id].concentration,id);
 if(key)a(paid.get(id).cases[key.slice(id.length+1)]&&key.startsWith(id+'/'));
 sources.set(id,file);
}
for(const [id,r] of Object.entries(recovery.rows))if(r.evidence.focusRemoved)record(id,'common-recovery');
for(const name of ['common-removal','common-removal-next']){
 for(const [id,r] of Object.entries(get(name+'/coverage').covered))record(id,name,r.key);
}
for(const r of get('common-removal-last/coverage').rows)record(r.id,'common-removal-last',r.key);
const classes=new Map();
for(const r of [...basic.routes,...extra.routes]){
 a.equal(r.rank,paid.get(r.id).level);
 a.deepEqual(r.pair.map(x=>x.actor),['hero','ally']);
 classes.set(r.id,(classes.get(r.id)??0)+1);
}
const rows={},levels=Array.from({length:8},(_,level)=>({level,ids:0,cases:0,paths:0,removal:0,interrupt:0,listed:0,early:0}));
for(const h of access.registry){
 const {id,rank}=h,r=recovery.rows[id],w=paid.get(id),t=levels[rank];
 a(!rows[id]&&w&&classes.has(id));a.equal(w.level,rank);a.equal(r.level,rank);
 a.equal(r.total,Object.keys(w.cases).length);a(Object.values(w.cases).every(Boolean));
 const pre=interrupt.prior.includes(id),now=interrupt.covered[id];
 a.equal(pre,!!r.evidence.interrupt);
 a.equal(+pre+Number(!!now),Number(r.long>0));
 if(now)a(now.key.startsWith(id+'/')&&w.cases[now.key.slice(id.length+1)]);
 a.equal(r.concentration,sources.has(id));
 const listed=h.listed.length>0,early=['creation','award-2'].includes(h.status);
 t.ids++;t.paths+=classes.get(id);t.cases+=r.total;t.removal+=Number(r.concentration);
 t.interrupt+=Number(r.long>0);t.listed+=Number(listed);t.early+=Number(early);
 rows[id]={level:rank,paths:classes.get(id),cases:r.total,release:sources.get(id)??null,
  interrupt:pre?'common-recovery':now?'common-interrupt':null,
  house:h.status,listed:h.listed,independentComparison:!!r.evidence.comparison};
}
const total=Object.fromEntries(Object.keys(levels[0]).slice(1).map(k=>[k,levels.reduce((n,t)=>n+t[k],0)]));
a.deepEqual([total.ids,total.cases,total.paths,total.removal,total.interrupt],[479,12378,1734,212,91]);
a.equal(total.listed,access.summary.inventory);
console.log(JSON.stringify({version,reader:access.summary.version,edition:index.edition,total,levels,rows},null,1));
