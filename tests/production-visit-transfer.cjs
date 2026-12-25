// Create authentic saves with the pinned 0.24 offline engine, in memory.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm'),crypto=require('node:crypto'),{inflateRawSync}=require('node:zlib');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const apk=path.resolve(__dirname,'../ANDND-0.24.apk');
const signed=fs.readFileSync(apk);
assert.equal(hash(signed),'29bb58ca74cf713d4679d5f1f9b5d4ab066c6e10edd60312c97c4fb79c825104');
// The signed artifact has one pinned deflated document. Read its ZIP
// header in memory so the check never invokes an extractor or writes files.
const name='assets/ANDND-Play.html',header=signed.indexOf(name)-30;
assert.equal(signed.readUInt32LE(header),0x04034b50);
assert.equal(signed.readUInt16LE(header+8),8);
assert.equal(signed.readUInt16LE(header+26),name.length);
const offset=header+30+name.length+signed.readUInt16LE(header+28);
const html=inflateRawSync(signed.subarray(offset,offset+signed.readUInt32LE(header+18)),{maxOutputLength:16*1024*1024});
assert.equal(hash(html),'7358fccf4c800dd255c42e097b3cff05e2f534d719bd3043d4fa8a8f43673e45');
const chunks=html.toString('utf8').split('\n;\n');
// Frozen module locations only apply to the two fingerprints checked above.
assert.equal(chunks.length,46);
const engine=[1,2,5,10,11,12,17,18,20,21,33,34,35,36,37,39,40].map(i=>chunks[i]).join('\n;\n');
const current=vm.runInThisContext('(()=>{const module=undefined;'+engine+'\n;return {Area,AreaPlay,AreaStore,Characters,Square,DMTactics}})()');
const next=require('../campaign/game-runtime.cjs');
function issue(api,b,action){
 const {area:a,play:p}=b;
 const step=api.AreaPlay.step(a,p,api.AreaPlay.request(a,p,action));
 return api.AreaStore.inspect({...b,play:step},true);
}
async function transfer(src,dst,b){
 const data=await src.AreaStore.backup(b);
 assert(!src.AreaStore.needsPassword(data));
 const restored=await dst.AreaStore.restore(data,undefined,[b.area]);
 assert.deepEqual(restored,b);
 return restored;
}
async function exhaustedReentry(){
 const file='private/player-content/Pugilist-3.5.json';
 if(!fs.existsSync(file))return;
 const {Area:A,AreaPlay:P,Characters:C,Square:S,DMTactics:D}=current;
 const map=require('../campaign/square.json'),seed=10804,pack=A.parse(fs.readFileSync(file,'utf8'),65536,8);
 const area=A.read(A.pack({format:1,campaign:'beacon-watch',area:'quay',revision:1,rules:'5e-2014',
   title:'Beacon Watch',entry:'quay',places:[{id:'quay',name:'Watch post',text:'Look around.'}],
   items:[],people:[],routes:[],events:[],facts:[],clock:null,
   encounter:{at:'quay',label:'Explore the watch',map}}));
 let board=S.create(map,seed,pack.id,C.defaults(pack.id,pack));
 const step=cmd=>{board=S.step(map,board,cmd)};
 const tactic=intent=>step({kind:'tactic',actorId:board.battle.pending?.actorId||board.battle.active,intent});
 const act=action=>tactic({kind:'act',aim:{action}});
 step({kind:'wait'});step({kind:'engage'});
 for(let turn=0;turn<70&&board.battle;turn++){
   if(board.battle.pending)tactic({kind:'react',accept:true});
   else if(!D.owner(board))tactic({kind:'auto'});
   else if(board.actors.hero.fatigue){act('withdraw');break}
   else{
     if(!board.actors.hero.deep)act('dig');
     if(board.battle.units.hero.prone)act('stand');
     act('dodge');act('end');
   }
 }
 assert.equal(board.outcome,'withdrawal');assert.equal(board.actors.hero.fatigue,1);
 const play=P.create(area,{play:'b'.repeat(24),seed,rng:2}),prior={area,play,draft:'',board};
 const loaded=await transfer(current,next,prior);
 const commit=(api,b)=>{
   const d=api.DMTactics,ctx={actor:'hero',play:play.play,revision:board.revision};
   const p=d.propose(map,b.board,ctx,{text:'Engage Dire wolf'});
   const r=d.resolve(map,b.board,ctx,p,true);
   return api.AreaStore.advanceBoard(b,r.board,r.evidence);
 };
 const historic=await transfer(current,next,commit(current,prior));
 const corrected=await transfer(next,next,commit(next,loaded));
 const faces=x=>x.board.battle.rolls.filter(r=>r.actorId==='hero'&&r.kind==='initiative').map(r=>r.value);
 assert.equal(faces(historic).length,1);assert.equal(faces(corrected).length,2);
 assert.equal(faces(historic)[0],faces(corrected)[0]);
 assert.equal(corrected.board.battle.units.hero.initiative,Math.min(...faces(corrected))+C.profile(board.actors.hero).mods.dex);
 for(const b of [historic,corrected]){
   assert.deepEqual(next.AreaStore.fork(b).board,b.board);
   const corrupt=A.copy(b);
   corrupt.board.battle.rolls[0].value=0;
   assert.throws(()=>next.AreaStore.inspect(corrupt,true));
 }
 console.log('PASS pinned 0.24 exhausted re-entry retained its one die and suggestion. New re-entry spent two dice and took the lower face. Both survived file restore and fork.');
}
(async()=>{
   await exhaustedReentry();
   const a=current.Area.read(JSON.stringify(require('../game/ferry.json')));
   const start={area:a,play:current.AreaPlay.create(a,{play:'c'.repeat(24),seed:3,rng:2}),board:null,draft:''};
   const ask=text=>({verb:'converse',text}),v2=text=>({...ask(text),version:2});
   const climbing=issue(current,start,ask('I climb'));
   const pending=await transfer(current,next,climbing);
   assert(pending.play.pending);
   const cancelled=issue(next,pending,{verb:'cancel'});
   assert.equal(cancelled.play.at.hero,a.entry);
   const arrived=issue(next,pending,{verb:'confirm'});
   const first=issue(next,arrived,v2('Where am I?'));
   assert.match(first.play.history.at(-1).line,/^Bell loft\./);
   const original=issue(current,issue(current,climbing,{verb:'confirm'}),ask('Where am I?'));
   assert.match(original.play.history.at(-1).line,/^Back at Bell loft/);
   const upgraded=await transfer(current,next,original);
   assert.deepEqual(upgraded.play.history,original.play.history);
   const mixed=await transfer(next,next,issue(next,upgraded,v2('Where am I?')));
   assert.deepEqual(mixed.play.history.slice(0,3),original.play.history);
   assert.match(mixed.play.history.at(-1).line,/^Bell loft\./);
   const down=issue(next,mixed,v2('I climb down'));
   const confirmed=issue(next,await transfer(next,next,down),{verb:'confirm'});
   const home=await transfer(next,next,issue(next,confirmed,v2('Where am I?')));
   assert.match(home.play.history.at(-1).line,/^Back at Pier\./);
   const newer=await next.AreaStore.backup(home);
   await assert.rejects(current.AreaStore.restore(newer,undefined,[a]));
   await transfer(current,current,original);
   const disk=require('../campaign/autoplay-linked.cjs').memory();
   const old=current.AreaStore.open(disk);
   old.commit(current.AreaStore.add(old.data,original));
   const upgradedVault=next.AreaStore.open(disk);
   upgradedVault.commit(next.AreaStore.update(upgradedVault.data,mixed,'read'));
   const frozen=[disk.read(0),disk.read(1)];
   assert.throws(()=>current.AreaStore.open(disk),e=>e.newer===true);
   assert.deepEqual([disk.read(0),disk.read(1)],frozen);
   assert.deepEqual(next.AreaStore.open(disk).current,mixed);
   console.log('PASS older app refuses the newer generation and leaves both slots byte-identical. Current app reopens the right decision.');
   console.log('PASS 0.24 pending save → current reader. Cancellation kept original location. Confirmed first arrival greeted once.');
   console.log('PASS password-free files preserved all three legacy commands, mixed-version conversation, pending return and repeated visit.');
   console.log('PASS 0.24 rejected unsupported new commands on file import. The original file still loaded. No app, live data, device or service changed.');
})().catch(e=>{console.error(e);process.exitCode=1});
