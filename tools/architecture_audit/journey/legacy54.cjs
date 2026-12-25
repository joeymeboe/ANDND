'use strict';
const A=require('node:assert/strict'),{fixtures}=require('../../../private/architecture-audit/4.1/inert.json');
global.Area=require('../../../campaign/game-runtime.cjs').Area;
const {legacy,exportSlot}=require('../../../game/legacy-recovery.js');
const {sheets}=require('../../../private/architecture-audit/5.4/inventory/prepared.json').data.local.snapshot.state.play;
const prefix='andnd.expedition65',id='1'.repeat(32),k=prefix+'.run.1.'+id;
for(const f of fixtures)for(const custom of [false,true]){
 const world=structuredClone(f),looks={};
 if(custom)world.party.forEach((a,i)=>a.sheet=sheets[i?'ally':'hero']);
 const digest=Area.hash(JSON.stringify({world,looks})),raw=JSON.stringify({world,looks,digest});
 const records=new Map([[k,raw],[k+'.previous','{'],['andnd.backup.73.'+prefix+'.'+id,'c:'+digest],['other',null]]);
 const storage={length:records.size,key:i=>[...records.keys()][i],getItem:key=>{A.notEqual(key,'other');return records.get(key)}};
 const rows=legacy(storage);
 A.equal(rows.length,2);const [a,b]=rows;
 A(a.valid&&!a.link&&a.backup==='conflict');A(!b.valid&&b.previous);
 A.match(a.reason,!custom?/Missing original/:f.commands.length?/cannot be replayed/:/cannot be verified/);
 A.equal(exportSlot(k,storage),raw);A.equal(exportSlot(k+'.previous',storage),'{');
 A.throws(()=>exportSlot('other',storage));records.set(k,raw.replace(digest,'0'.repeat(64)));
 A(!legacy(storage)[0].valid);
}
console.log(JSON.stringify({oldShapes:2,syntheticSheets:2,conflict:true,previousMalformed:true,damaged:true,foreignRefused:true,playAdopted:false}));
// Exercise the actual phone-side pending marker and separate desktop backup.
// Only synthetic envelopes are supplied. A stored receipt grants no play permission.
async function backups(){
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const peer='a'.repeat(64);const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-legacy-'));
 try{
  const store=require('../../../campaign/party73-sync.cjs').open(root);
  const db=new Map(),storage={get length(){return db.size},key:i=>[...db.keys()][i],getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
  let next,interrupted=true,ready; const tick=()=>new Promise(r=>{ready=r;next()});
  const sync=new Function('localStorage','setTimeout',fs.readFileSync('game/party73-sync.js','utf8')+';return Party73Sync')(storage,cb=>{next=cb;ready?.();return 1});
  sync.attach(()=>true,async q=>{const r=store.handle(peer,q);if(interrupted&&r.state==='stored'){interrupted=false;throw Error('interrupt')}return r});
  const mark='andnd.backup.73.'+prefix+'.'+id;
  const make=commands=>{
   const world={...fixtures[0],commands},looks={padding:'x'.repeat(23000)},digest=Area.hash(JSON.stringify({world,looks}));
   const raw=JSON.stringify({world,looks,digest});
   db.set(k,raw);sync.observe({storage:prefix,id,raw});return raw;
  };
  const initial=make([]);await tick();A.equal(db.get(mark)[0],'p');await tick();A.equal(db.get(mark)[0],'s');
  const extended=make(fixtures[1].commands);await tick();A.equal(db.get(mark)[0],'s');
  make([]);await tick();A.equal(db.get(mark)[0],'c');
  const files=fs.readdirSync(root);A.equal(files.length,2);
  for(const file of files)A(fs.readFileSync(path.join(root,file),'utf8')===(file.endsWith('.previous')?initial:extended));
  const fetch=(branch,exchange=q=>store.handle(peer,q))=>require('../../../game/legacy-recovery.js').readBackup(k,branch,exchange,storage);
  A.equal((await fetch('current')).raw,extended);
  A.equal((await fetch('previous')).raw,initial);
  await A.rejects(fetch('other'));
  await A.rejects(fetch('current',q=>store.handle('b'.repeat(64),q)));
  for(const change of [{branch:'previous'},{run:'c'.repeat(32)},{v:2},{sha:'0'.repeat(64)},{storage:'andnd.adventure.1.bad'}]){
   await A.rejects(fetch('current',q=>({...store.handle(peer,q),...change})));
  }
  await A.rejects(fetch('current',q=>({...store.handle(peer,q),chunk:'AA=='})));
  A.equal(db.get(k),initial);
  db.delete(k);A(legacy(storage)[0].missing);
  A.equal((await fetch('current')).raw,extended);A(!db.has(k));
  db.set(k+'.previous',initial);
  A(legacy(storage)[0].previous&&legacy(storage)[0].backupEligible);
  const changed=require('../../../game/legacy-recovery.js').readBackup(k+'.previous','current',q=>{
   const r=store.handle(peer,q);
   if(!q.offset)fs.utimesSync(path.join(root,files.find(f=>!f.endsWith('.previous'))),1,1);
   return r;
  },storage);
  await A.rejects(changed);
  console.log(JSON.stringify({chunks:true,retry:true,previous:true,conflict:true,identity:true,branch:true,stale:true,markerOnly:true}));
 }finally{fs.rmSync(root,{recursive:true,force:true})}
}
backups().catch(e=>{console.error(e.message.slice(0,80));process.exitCode=1});
