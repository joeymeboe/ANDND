// Generate authentic old states and receipts using only the pinned public 0.23
// package. Execute its engine modules in an isolated realm, with no DOM,
// storage, network or access to Node. Never use the current HTML as the writer.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm'),crypto=require('node:crypto'),{inflateRawSync}=require('node:zlib');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const apk=path.resolve(__dirname,'../ANDND-0.23.apk');
const signed=fs.readFileSync(apk);
assert.equal(hash(signed),'2729a070de9701db2f877a8f66a0bf144d5857930de0acb379525755222f6ff4');
// The signed artifact has one pinned deflated document. Read its ZIP
// header in memory so the check never invokes an extractor or writes files.
const name='assets/ANDND-Play.html',header=signed.indexOf(name)-30;
assert.equal(signed.readUInt32LE(header),0x04034b50);
assert.equal(signed.readUInt16LE(header+8),8);
assert.equal(signed.readUInt16LE(header+26),name.length);
const offset=header+30+name.length+signed.readUInt16LE(header+28);
const html=inflateRawSync(signed.subarray(offset,offset+signed.readUInt32LE(header+18)),{maxOutputLength:16*1024*1024});
assert.equal(hash(html),'15b3cc9c47f803fda53c32fcc20abe2a107bc5c6569c7114ecc81d1659959a2b');
const chunks=html.toString('utf8').split('\n;\n');
// Frozen module locations only apply to the two fingerprints checked above.
assert.equal(chunks.length,46);
const engine=[1,2,5,10,11,12,17,18,20,21,33,34,35,36,37,39,40].map(i=>chunks[i]).join('\n;\n');
const old=vm.runInNewContext(engine+'\n;({Area,AreaPlay,AreaStore,Square,DMTactics,LockhouseMap,LockhouseStory})',
  {TextEncoder},{timeout:3000,contextCodeGeneration:{strings:false,wasm:false}});
const copy=x=>JSON.parse(JSON.stringify(x));
const bytes=x=>hash(JSON.stringify(x));
function memory(rows=['','']){
 return {rows,read:i=>rows[i],write(i,old,text){
   if(rows.some((x,j)=>x!==old[j]))return false;
   rows[i]=text;return true;
 }};
}
function start(){
 const a=old.Area.read(old.Area.pack({...old.LockhouseStory,encounter:{at:'quay',label:'Enter the lockhouse',
   map:old.LockhouseMap,victoryFact:'power-restored'}}));
 const play=old.AreaPlay.create(a,{play:'7'.repeat(24),seed:1832,rng:2});
 const board=old.Square.create(a.encounter.map,play.seed,'wizard');
 return {area:a,play,board,draft:''};
}
function direct(rt,slot,cmd){
 const {board,area:{encounter:{map}}}=slot;
 const next=rt.Square.step(map,board,{...cmd,revision:board.revision});
 return rt.AreaStore.advanceBoard(slot,next);
}
const engage={kind:'engage'};
const withdraw={kind:'tactic',actorId:'hero',intent:{kind:'act',aim:{action:'withdraw'}}};
function guided(rt,slot,label){
 const {board,area:{encounter:{map}}}=slot,D=rt.DMTactics;
 const ctx={play:slot.play.play,actor:D.owner(board),revision:board.revision};
 if(label==='engage')label=D.view(map,board,ctx).choices.find(row=>row.label.startsWith('Engage ')).label;
 const p=D.propose(map,board,ctx,{text:label});assert.equal(p.kind,'proposal',label);
 const done=D.resolve(map,board,ctx,p,true);
 assert(done.accepted);
 return rt.AreaStore.advanceBoard(slot,done.board,done.evidence);
}
function recorded(slot){
 const V=old.AreaStore,disk=memory(),v=V.open(disk);
 v.commit(V.add(v.data,slot,'board'));
 assert.equal(bytes(V.open(disk).current),bytes(slot));
 return {rows:disk.rows,slot:copy(slot)};
}
function restored(rt,snapshot){
 const V=rt.AreaStore,disk=memory(snapshot.rows.slice());
 const expected=bytes(snapshot.slot);
 assert.equal(bytes(V.inspect(copy(snapshot.slot),true)),expected);
 const v=V.open(disk);assert(!v.recovered);
 assert.equal(bytes(v.current),expected);
 assert.deepEqual(disk.rows,snapshot.rows);
 return v.current;
}
function focus(slot,active){
 const b=slot.board,u=b.battle.units;
 assert.deepEqual(Array.from(b.actors.hero.slots),[4,3,1]);
 assert.equal(u.hero.focus,active?'invisibility':'');
 assert.equal(u.hero.invisible,active);assert.equal(u.ally.invisible,active);
 if(active){
   assert.equal(u.hero.focusTarget,'hero');assert.equal(u.hero.focusSecond,'ally');assert(u.hero.expires>b.battle.round);
 }
}
const beginning=direct(old,start(),engage);
const pending=guided(old,beginning,'Cast Invisibility on both');
focus(pending,true);
const states={before:recorded(pending)};
for(const kind of ['direct','guided']){
 const after=kind==='direct'?direct(old,pending,withdraw):guided(old,pending,'Withdraw');
 assert.equal(after.board.outcome,'withdrawal');
 assert.equal(after.tacticalLog.length,kind==='direct'?1:2);
 states[kind]=recorded(after);
 // A later receipt also forces verification of intervening direct steps.
 const reopened=guided(old,after,'engage');
 focus(reopened,false);
 states[kind+'Later']=recorded(reopened);
}
for(const [key,state] of Object.entries(states)){
 restored(old,state);
 console.log('WRITER',key,'0.23 revision',state.slot.board.revision,'receipts',state.slot.tacticalLog.length,'slot SHA-256',bytes(state.slot));
}
if(process.argv.includes('--writer-only'))process.exit(0);
const current=require('../campaign/game-runtime.cjs');
for(const kind of ['direct','guided']){
 const previous=restored(current,states[kind]);
 assert(!Object.hasOwn(previous.board,'concentration'));
 assert(!Object.hasOwn(previous.board.history.at(-1),'carry'));
 const restoredLater=restored(current,states[kind+'Later']);
 focus(restoredLater,false);
 const live=direct(current,previous,engage);
 focus(live,false);
 assert.deepEqual(live.board.actors,previous.board.actors);
 const altered=copy(states[kind+'Later'].slot);
 altered.tacticalLog.at(-1).receipt.draws++;
 assert.throws(()=>current.AreaStore.inspect(altered,true));
 console.log('PASS',kind,'old withdrawal and later guided receipt retained byte-identical slots. No revived spell. Altered receipt rejected.');
}
for(const kind of ['direct','guided']){
 const prior=restored(current,states.before);
 focus(prior,true);
 const ended=kind==='direct'?direct(current,prior,withdraw):guided(current,prior,'Withdraw');
 assert.equal(ended.board.outcome,'withdrawal');
 assert.equal(ended.board.history.at(-1).carry,1);
 assert.deepEqual(ended.board.concentration,{caster:'hero',spell:'invisibility',targets:['hero','ally'],left:599});
 const missing=copy(ended);
 delete missing.board.history.at(-1).carry;
 assert.throws(()=>current.AreaStore.inspect(missing,true));
 const cold=current.AreaStore.inspect(copy(ended),true);
 const next=direct(current,cold,engage);
 focus(next,true);
 assert.equal(next.board.battle.units.hero.expires-next.board.battle.round,599);
 assert(!Object.hasOwn(next.board,'concentration'));
 assert.deepEqual(next.board.actors,prior.board.actors);
 const loaded=current.AreaStore.inspect(copy(next),true);focus(loaded,true);
 assert.equal(bytes(loaded),bytes(next));
 console.log('PASS',kind,'0.23 pre-withdrawal save continued by live engine. Both targets and one spent slot survived withdrawal, re-entry and cold replay.');
}
