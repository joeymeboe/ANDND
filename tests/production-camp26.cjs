// Public route through actual elevated rooms, timed travel and the square encounter.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {Area:A,AreaPlay:P,Square:S,AreaStore:V,Characters:C}=require('../campaign/game-runtime.cjs');
const {engage,memory}=require('../campaign/autoplay-linked.cjs');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const hash=x=>require('node:crypto').createHash('sha256').update(x).digest('hex');
const html=process.env.TRAVEL_SOURCE==='1'?null:read(process.env.GAME_HTML||'ANDND-Play.html');
const copy=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const modules=list=>list.map(file=>{
 const code=read('game/'+file+'.js');
 if(html)a(html.includes(code),'Game build out of date for '+file);
 return code;
}).join('\n;\n');

console.log(html?'Public engine comparison, HTML SHA-256 '+hash(html):'Current modules only');

async function regional(){
 const code=modules(['spell-data','spell-practice','dm-rules','player-content','characters',
   'tactics-map','tactics','square-map','square','area','area-dm','dm-narrator','area-play','dm-tactics','area-store','dm-link']);

 const area=require('../campaign/regional-watch.cjs'),map=area.encounter.map;
 eq(area,A.read(read('examples/Post-Road-Watch.andnd')));
 const invalid=copy(area);delete invalid.digest;delete invalid.journey;
 a.throws(()=>A.read(A.pack(invalid)));
 const build={...C.defaults('wizard'),name:'Rowan'};
 const start='north.start',south='south.start',ticket='north.ticket';
 const disk=memory();let vault=V.open(disk);
 const play=P.create(area,{play:'6'.repeat(24),seed:7,rng:2,partyBuild:build});
 vault.commit(V.add(vault.data,{area,play,board:null,draft:''}));
 const r={get slot(){return vault.current},get s(){return vault.current.play},get board(){return vault.current.board},
   send(x){
     const b=S.step(map,this.board,{...x,revision:this.board.revision});
     vault.commit(V.update(vault.data,V.advanceBoard(this.slot,b),'board'));
   }};
 const rewind=[];
 function cold(label){
   const before=vault.data;
   vault=V.open(disk);a(!vault.recovered);eq(vault.data,before);
   V.inspect(r.slot,true);
   rewind.push([label,r.s.at.hero,r.s.elapsed,r.s.trip?.left||0]);
 }
 function act(verb,id){
   const cmd=P.request(area,r.s,id?{verb,id}:{verb});
   vault.send(cmd);
   const rev=vault.revision;vault.send(cmd);
   a.equal(vault.revision,rev);
 }
 function deny(verb,id){
   const original=vault.data;
   a.throws(()=>act(verb,id));a.equal(vault.data,original);
 }
 function at(here,time,fare){
   eq(r.s.at,{hero:here,ally:here});a.equal(r.s.elapsed,time);
   a.equal(r.s.owners[ticket],fare);a.notDeepEqual(r.s.positions.hero,r.s.positions.ally);
   a.equal(P.view(area,r.s).actor,build.name);a.equal(P.view(area,r.s).other,'Nell');
 }
 a(!P.view(area,r.s).encounter);
 a(!P.scene(area,r.s).links.some(l=>l.label.includes('bridge')));
 a(!P.view(area,r.s).actions.some(l=>l.label.includes('bridge')));
 deny('go','link.1');
 act('group');act('inspect','north.watch');act('take',ticket);at(start,0,'hero');
 act('go','north.climb');cold('loft');at('north.loft',0,'hero');
 act('go','link.2');cold('fare');act('cancel');at('north.loft',0,'hero');
 act('go','link.2');act('confirm');cold('lift');at('south.porch',45,null);
 deny('go','link.2');act('go','south.path');at(south,45,null);
 a(P.view(area,r.s).encounter);a.equal(vault.data.mode,'read');
 const board=S.create(map,r.s.seed,build.cls,build);
 vault.commit(V.update(vault.data,{...r.slot,board},'board'));
 function cross(id){
   r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'});
 }
 a.equal(engage(r),'victory');
 cross('enter');r.send({kind:'take'});if(r.board.walk)r.send({kind:'finish'});
 cross('ascend');cold('board-loft');
 a.equal(engage(r),'victory');
 cross('descend');cross('leave');a(S.complete(map,r.board));
 vault.commit({...vault.data,mode:'read'});cold('won');
 a.equal(r.s.cleared,true);a.equal(r.board.encounters,2);
 eq(r.s.history.filter(h=>h.action.verb==='victory').map(h=>h.audience),[['hero','ally']]);
 eq(r.s.known,{hero:['north.found','stable'],ally:['stable']});
 const settled=r.board,rounds=settled.effects.reduce((n,e)=>n+e.round,0);
 a(rounds>0);a.notDeepEqual(settled.actors.hero.slots,board.actors.hero.slots);
 eq(settled.heroBuild,r.s.partyBuild);
 console.log('Regional modules',hash(code),'area',area.digest,'format',area.format,'play',r.s.version);
 console.log('PASS one story vault, gated bridge withheld, grouped ascent, fare canceled then consumed once, two wins and one witnessed receipt.');
 a.equal(rounds,2);at(south,57,null);
 a.equal(r.s.battleSeconds,12);
 eq(r.s.history.filter(h=>h.action.verb==='battleTime').map(h=>h.action.clock),[1,1]);

 const interrupted=async()=>{
   act('camp','long');cold('rest-prompt');at(south,57,null);
   eq(r.board,settled);a(r.s.pending.label.includes('8 hours'));
   act('confirm');cold('rest-interrupt');at(south,60,null);
   a.equal(r.s.trip.left,28797);eq(r.s.scheduled.map(e=>e.id),['bell','merchant']);
   eq(r.board.actors,settled.actors);a.equal(r.board.history.at(-1).kind,'time');
   a.throws(()=>V.advanceBoard(r.slot,S.step(map,r.board,{kind:'select',actorId:'ally',revision:r.board.revision})));
   a.equal(r.board.history.at(-1).seconds,3);
   deny('switch');deny('go','link.1');deny('camp','long');deny('resumeCamp','short');
   eq(await V.restore(await V.backup(r.slot),undefined,[area]),r.slot);
   return r.slot;
 };
 act('camp','short');act('cancel');at(south,57,null);eq(r.board,settled);
 const old=await interrupted();
 act('breakCamp','long');at(south,60,null);eq(r.board.actors,settled.actors);a(!r.s.trip);
 act('camp','short');act('confirm');cold('short');at(south,3660,null);
 for(const id of settled.members)eq(r.board.actors[id],C.shortRest(settled.actors[id]));
 a.equal(r.board.history.at(-1).kind,'camp');a.equal(r.board.lastLong,undefined);
 console.log('PASS declined preview, interruption after 3 s and cancellation. Time kept, no early benefit. One full short rest and no Hit Dice spent.');
 // Return to the interrupt using only the exported play in a new local store.
 const restored=await V.restore(await V.backup(old),undefined,[area]);
 const backupDisk=memory();vault=V.open(backupDisk);vault.commit(V.add(vault.data,restored));
 const torn=V.open(backupDisk),next=P.request(area,r.s,{verb:'resumeCamp',id:'long'});
 const failed=V.open({read:backupDisk.read,write:()=>false});a.throws(()=>failed.send(next));
 eq(V.open(backupDisk).current,old);
 act('resumeCamp','long');at(south,28857,null);
 for(const id of settled.members)eq(r.board.actors[id],C.longRest(settled.actors[id]));
 eq(r.board.actors.hero.slots,board.actors.hero.slots);
 a.equal(r.board.lastLong,28857);a.equal(r.s.lastLong,28857);
 a.throws(()=>torn.send(next));deny('camp','long');
 eq(V.open(backupDisk).current,r.slot);
 eq(r.s.scheduled.map(e=>e.id),['bell','merchant','change']);
 const extra=S.step(map,r.board,{kind:'camp',duration:'short',at:r.s.elapsed,revision:r.board.revision});
 a.throws(()=>V.advanceBoard(r.slot,extra));a.throws(()=>V.inspect({...r.slot,board:extra},true));
 const malformed=copy(r.slot);malformed.play.history.at(-1).region.at++;
 a.throws(()=>V.inspect(malformed,true));
 act('go','link.1');act('confirm');at(start,28977,null);a.equal(r.board.history.at(-1).kind,'time');
 eq(r.s.scheduled.map(e=>e.id),['bell','merchant','change']);
 eq(V.open(backupDisk).current,r.slot);eq(V.fork(r.slot).board,r.board);
 eq(await V.restore(await V.backup(r.slot),undefined,[area]),r.slot);
 console.log('PASS completed 45 s lift, 12 s combat, 8 hours of rest with timed interruption and 120 s walk home = 28,977 s. Long-rest resources restored once, duplicate, race and changed receipts refused.');
 console.log('Cold checkpoints',JSON.stringify(rewind));
}
regional().catch(e=>{console.error(e.message.slice(0,370),e.stack?.split('\n').filter(l=>l.includes(' at ')).slice(-9));process.exitCode=1});
