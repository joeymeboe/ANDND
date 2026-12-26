// Node 22, offline. Optional argument is a directory with the two extracted
// reference assets from a reviewed APK. No package or signing access required.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ANDND source test '));
const out=path.join(temp,'generated assets'),source=path.join(temp,'source');
const html='ANDND-Play.html',worker='house-worker.js';
const read=name=>fs.readFileSync(path.join(out,name),'utf8');
const inputs=new Set();
function trace(){
 const original=fs.readFileSync;
 try{
  fs.readFileSync=function(file,...args){
   const rel=path.relative(root,file).split(path.sep).join('/');
   assert(/^(?:game\/|campaign\/|tools\/studio\/|android\/AndroidManifest\.xml$)/.test(rel),rel);
   inputs.add(rel);
   return original.call(this,file,...args);
  };
  require('./assets.cjs').generate(out);
 }finally{fs.readFileSync=original}
}
try{
 trace();
 assert(inputs.has('game/hero-assets.js'),'Missing hero asset registry in portable inputs');
 assert(inputs.has('game/hero-equipment.js'),'Missing live equipment projection in portable inputs');
 assert.deepEqual(fs.readdirSync(out).sort(),[html,worker]);
 const reference=read(html),original=read(worker);
 if(process.argv[2])for(const name of [html,worker]){
   assert(fs.readFileSync(path.join(process.argv[2],name)).equals(fs.readFileSync(path.join(out,name))),name+' differs from reviewed baseline');
 }
 for(const rel of inputs){
   const dest=path.join(source,rel);
   fs.mkdirSync(path.dirname(dest),{recursive:true});
   fs.copyFileSync(path.join(root,rel),dest);
 }
 const build=()=>execFileSync(process.execPath,['tools/studio/assets.cjs',out],{cwd:source,stdio:'pipe'});
 fs.rmSync(out,{recursive:true});
 build();
 assert(read(html)===reference&&read(worker)===original,'Isolated build differs');
 fs.appendFileSync(path.join(source,'game/hero-assets.js'),'\n/* studio-registry-check */');
 build();
 const appearance=fs.readFileSync(path.join(source,'game/hero-appearance.js'),'utf8');
 const gear=fs.readFileSync(path.join(source,'game/hero-equipment.js'),'utf8');
 assert(read(html).includes(['/* studio-registry-check */',gear,appearance].join('\n;\n'))&&read(worker)===original,
   'Hero registry edit missing or loaded out of order');
 fs.appendFileSync(path.join(source,'game/campaign.css'),'\n/* studio-edit-check */');
 build();
 assert(read(html).includes('/* studio-edit-check */')&&read(worker)===original,'Stale client or changed reader');
 fs.appendFileSync(path.join(source,'campaign/offline/worker.js'),'\n// studio-worker-check\n');
 build();
 assert(read(worker).includes('// studio-worker-check'),'Stale reader');
 fs.unlinkSync(path.join(source,'game/Cinzel.ttf'));
 assert.throws(build,/Cinzel\.ttf/);
 console.log('Verified',inputs.size,'portable files, isolated rebuild, registry, client and worker edits, missing font refusal'+(process.argv[2]?', APK parity':''));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
