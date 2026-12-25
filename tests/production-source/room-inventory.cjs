'use strict';
// Keep IDs, bindings and source frame pins in the private staging area.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {join}=require('../../campaign/room-inventory.cjs');
const {Area:A}=require('../../campaign/game-runtime.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const files=['regions','anchors','layout','citations','coverage'];
function inputs(){
 return Object.fromEntries(files.map(k=>[k,JSON.parse(fs.readFileSync(path.join(root,'production-source',k+'.json'),'utf8'))]));
}
try{
 process.umask(0o077);
 const d=inputs(),result=join(d),{count,catalog,queue}=result;
 const bad=[
   x=>x.anchors.revision='0'.repeat(64),
   x=>x.anchors.figures.pop(),
   x=>x.anchors.keys[1].id=x.anchors.keys[0].id,
   x=>x.anchors.figures[0].unit='wrong',
   x=>x.regions.regions.find(g=>g.blocked.length).blocked.pop(),
   x=>x.layout.units[0].source='stale',
   x=>x.regions.regions[0].authority='approved',
   x=>x.anchors.figures[0].kind='approved',
   x=>x.coverage.figures++
 ];
 for(const mutation of bad){
   const x=structuredClone(d);
   mutation(x);assert.throws(()=>join(x));
 }
 assert.deepEqual(join(inputs()),result);
 const file=path.join(root,'production-maps','review-'+catalog.revision+'.json');
 const serialized=A.canonical({catalog,queue});
 if(!fs.existsSync(file))fs.writeFileSync(file,serialized,{mode:0o600,flag:'wx'});
 assert.equal(fs.readFileSync(file,'utf8'),serialized);
 if(process.argv.includes('--refresh')){
   const active=path.join(root,'production-maps','regions.json');
   assert(fs.lstatSync(active).isFile());
   const bytes=fs.readFileSync(active,'utf8'),old=JSON.parse(bytes);
   // The only accepted upgrade adds review bindings. A decision about a
   // model, an altered key or an omitted binding needs separate review.
   assert(/^[0-9a-f]{64}$/.test(old.revision));
   assert.deepEqual(old.summary,catalog.summary);
   const rows=doc=>doc.regions.map(({bindings,...row})=>row);
   assert.deepEqual(rows(old),rows(catalog));
   for(const [i,r] of old.regions.entries())
     assert(r.bindings.every(b=>catalog.regions[i].bindings.includes(b)));
   if(old.revision!==catalog.revision){
     const prior=path.join(path.dirname(active),'regions-'+old.revision+'.json');
     if(!fs.existsSync(prior))fs.writeFileSync(prior,bytes,{mode:0o600,flag:'wx'});
     assert.equal(fs.readFileSync(prior,'utf8'),bytes);
     const draft=active+'.'+process.pid+'.new';
     fs.writeFileSync(draft,A.canonical(catalog),{mode:0o600,flag:'wx'});
     assert.deepEqual(join(inputs()),result);
     assert.equal(fs.readFileSync(active,'utf8'),bytes);
     fs.renameSync(draft,active);
   }
   assert.deepEqual(JSON.parse(fs.readFileSync(active,'utf8')),catalog);
   console.log('PASS private staging revision verified,',catalog.regions.flatMap(g=>g.bindings).length,'review bindings.');
 }
 console.log('PASS source-index SHA-256',A.hash(serialized));
 console.log('PASS',JSON.stringify(count));
 console.log('PASS',queue.leads.length,'review leads,',queue.places.length,'keys joined both ways,',bad.length,'rejected changes. No models approved or loaded. No live setup or player data.');
}catch{console.error('STOP source inventory mismatch. Recheck the private source handoff.');process.exitCode=1}

