'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {generation}=require('../../../campaign/offline/pack/index.cjs');
const dm=require('../../../campaign/dm-house43.cjs').open();
const engine=require('../../../campaign/offline/sync/engine.cjs').bind(dm,generation);
let raw=null,cp;
const store={read:()=>raw,write(p,prev,value){assert(raw===prev);raw=value}};
const phone=require('../../../campaign/offline/sync/phone.cjs').open({store,dm,generation});
const operation=n=>n.toString(16).padStart(32,'0');
const rows=[];
function save(label,f){
 const {play,seed,partyBuild}=f.input;
 cp??=phone.commit({op:'new',campaign:'mine',play,width:390,operation:operation(1),draft:partyBuild,seed});
 while(cp.revision<f.commands.length){
  const n=cp.revision,{stamp}=engine.inspect(cp),{advance}=f.state.play.history[n];
  cp=phone.commit({op:'choose',play,width:390,operation:operation(n+2),stamp,choice:f.commands[n],routine:0,...advance?{advance}:{}});
 }
 assert(cp.snapshot.head===f.dm.head(f.state));
 const file='private/architecture-audit/5.4/inventory/'+label+'.json';
 fs.writeFileSync(file+'.tmp',raw,{mode:0o600,flag:'wx'});fs.renameSync(file+'.tmp',file);
 rows.push({label,revision:cp.revision,size:Buffer.byteLength(raw),digest:cp.digest});console.log(label,cp.revision,raw.length);
}
const route=require('../code/route54.cjs');
if(process.argv[2]==='--vials'){
 const f=route.lab(7);
 raw=fs.readFileSync('private/architecture-audit/5.4/inventory/vials.json','utf8');
 cp=phone.checkpoint(f.input.play);assert(cp.snapshot.head===f.dm.head(f.state));
 for(let i=1;;i++){
  const a=f.offers().find(a=>a.label.startsWith('Drink unknown potion'));
  if(!a)break;
  f.act(a);save('potion'+i,f);
 }
}else{
 route.finish(7,save);
 fs.writeFileSync('private/architecture-audit/5.4/inventory/checkpoints.json',JSON.stringify(rows));
}
