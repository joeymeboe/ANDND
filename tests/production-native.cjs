// Run via tests/production-native.py. Temporary fixtures only.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V,area}=require('./area-lib.cjs');
const root=path.resolve(__dirname,'..');
const pack=fs.readFileSync(path.join(root,'examples/lantern-player.json'),'utf8');
function write(file,text){fs.writeFileSync(file,text,{flag:'wx',mode:0o600})}
const read=file=>fs.readFileSync(file,'utf8');
function deliver(id,file){
 const script=read(id+'.script');
 assert(/^window\.areaDocument\?\.\('[a-z]+','ok',AreaDisk\.take\(\d+\)\)$/.test(script));
 let value;
 const window={areaDocument(key,status,text){assert.equal(key,id);assert.equal(status,'ok');value=text}};
 vm.runInNewContext(script,{window,AreaDisk:{take:()=>read(file)}});
 return value;
}
async function main(){
 if(process.argv[2]==='prepare'){
   const b=V.fresh(area);
   for(let i=0;i<870;i++)b.play=P.step(area,b.play,P.request(area,b.play,{verb:'consult',text:'木'.repeat(300)}));
   b.play=P.step(area,b.play,P.request(area,b.play,{verb:'consult',text:'I climb'}));
   assert(b.play.pending);
   const bytes=await V.backup(b);
   assert.equal(JSON.parse(bytes).backup,3);
   assert.equal(JSON.parse(bytes).encoding,'gzip');
   assert.equal(V.needsPassword(bytes),false);
   write('backup.json',bytes);write('expected.sha',A.hash(A.canonical(b)));
   write('pack.json',pack);
   return;
 }
 assert.equal(process.argv[2],'verify');
 const text=deliver('pack','picked.json');
 assert.equal(text,pack);
 const {C,Content}=vm.runInNewContext(['spell-data','player-content','characters'].map(f=>
   fs.readFileSync(path.join(root,'game',f+'.js'),'utf8')).join('\n;\n')+'\n;({C:Characters,Content:PlayerContent})',{Area:A});
 const packData=Content.read(text);
 const selected=Content.select(packData,'wizard',{class:'keeper',subclass:'lens',race:'reedfolk',subrace:'reedhill',
   background:'courier',feat:'endurance',item:'mantle',spell:'gleam'});
 const actor=C.create({...C.defaults(),skills:['Investigation','History'],custom:selected});
 assert.equal(actor.custom.options.length,8);
 assert.equal(C.profile(actor).bonusSpell.id,'pack-lantern-1-gleam');
 const restore=deliver('restore','returned.json');
 assert.equal(restore,read('backup.json'));
 const b=await V.restore(restore,undefined,[area]);
 assert.equal(A.hash(A.canonical(b)),read('expected.sha'));
 assert.equal(b.play.pending.action.verb,'go');
 console.log('PASS picker text → eight choices and bonus spell. Compressed password-free file → native readback → matching JS state including pending choice at decision',b.play.revision+'.');
}
main().catch(err=>{console.error(err.stack);process.exitCode=1});
