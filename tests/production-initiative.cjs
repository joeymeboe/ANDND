// #16 W5–W8. The public Floodgate fixture and a disposable in-memory vault.
// Load the engine only after verifying its sources against the frozen game.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.resolve(root,f),'utf8');
const html=read(process.env.INITIATIVE_HTML||'ANDND-Play.html');
const sha=crypto.createHash('sha256').update(html).digest('hex');
assert.equal(sha,process.env.INITIATIVE_HASH||'7358fccf4c800dd255c42e097b3cff05e2f534d719bd3043d4fa8a8f43673e45');
const files=['spell-data','spell-practice','dm-rules','player-content','characters','tactics-map','tactics','square-map','square','area','area-dm','dm-narrator','area-play','dm-tactics','area-store','dm-link'];
for(const file of files)assert(html.includes(read('game/'+file+'.js')),file);
for(const file of ['map','story'])assert(html.includes(JSON.stringify(JSON.parse(read('campaign/lockhouse-'+file+'.json')))));
const {Square:S,AreaPlay:P,AreaStore:V,Characters:C}=require('../campaign/game-runtime.cjs');
const {memory,floodgate,engage}=require('../campaign/autoplay-linked.cjs');
const {start}=require('../campaign/autoplay.cjs');
const area=floodgate(),map=area.encounter.map;
console.log('Frozen HTML',sha,'public Floodgate',area.digest);
const coord=u=>[u.q,u.r];
const who=['hero','ally'];
const profile=a=>[a.hp,a.slots,a.potions,a.wind,a.surge];
const closing=s=>P.options(area,s).filter(x=>x.verb==='finish').map(x=>x.id).sort();
const fact=area.encounter.victoryFact;
function trial(lead,seed=7){
 const disk=memory();let v=V.open(disk);
 v.commit(V.add(v.data,{area,play:start(area,seed),board:null,draft:''}));
 const actors=new Set(),reactions=[];
 function cold(){
   const expected=v.current;
   v=V.open(disk);assert(!v.recovered);
   assert.deepEqual(v.current,expected);
   V.inspect(v.current,true);
 }
 function story(action){
   const req=P.request(area,v.current.play,action);
   v.send(req);
   const rev=v.revision;
   v.send(req);assert.equal(v.revision,rev);
 }
 function open(){
   const slot=v.current,view=P.view(area,slot.play);
   assert(view.encounter&&view.together&&!slot.play.pending);
   let b=slot.board||S.create(map,slot.play.seed,'wizard');
   // Same two steps as AreaUI.board, including first entry by the companion.
   if(!slot.board&&slot.play.actor==='ally')b=S.step(map,b,{kind:'select',actorId:'ally'});
   v.commit(V.update(v.data,{...slot,board:b},'board'));
 }
 function leave(){
   assert(!V.readerLocked(v.current));
   v.commit({...v.data,mode:'read'});
 }
 function send(cmd){
   const prior=v.current.board;
   if(cmd.kind==='tactic'){
     const b=prior.battle;
     assert.equal(cmd.actorId,b.pending?.actorId??b.active);
     if(!b.pending&&who.includes(b.active)&&cmd.intent.kind!=='auto')actors.add(b.active);
     if(b.pending?.kind==='shield'&&!reactions.length){cold();reactions.push(b.pending.kind)}
   }
   const n=S.step(map,prior,{...cmd,revision:prior.revision});
   assert.equal(n.revision,prior.revision+1);
   v.commit(V.update(v.data,V.advanceBoard(v.current,n),'board'));
   if(!prior.battle&&n.battle){
     const battle=n.battle;
     assert.equal(n.encounters,prior.encounters+1);
     assert.deepEqual([...battle.order].sort(),[...prior.members,'guardian'].sort());
     assert.equal(battle.rolls.filter(r=>r.kind==='initiative').length,prior.members.length+1);
     assert.deepEqual(coord(battle.units.guardian),coord(prior.foe));
     assert.equal(battle.units.guardian.hp,prior.foe.hp);
     const cells={};
     for(const id of prior.members){
       const a=prior.actors[id],u=battle.units[id];
       let cell=prior.positions[id];
       if(prior.walk&&id===prior.selected)cell=prior.walk.path.find(c=>Math.max(Math.abs(c.q-prior.foe.q),Math.abs(c.r-prior.foe.r))===1);
       assert.deepEqual(coord(u),coord(cell));
       assert.deepEqual(profile(u),profile(a));
       assert.deepEqual(u.profile,C.profile(a));
       assert.deepEqual(n.actors[id].inventory,a.inventory);
       cells[id]={cell:coord(u),hp:u.hp,slots:u.slots,kit:a.kit,ac:u.profile.ac};
     }
     console.log('ENTRY',lead,n.floor,n.selected,battle.order.join('>'),JSON.stringify(cells));
     cold();
   }
 }
 function cross(id){
   send(id==='take'?{kind:'take'}:{kind:'passage',id});
   if(v.current.board.walk)send({kind:'finish'});
 }
 if(lead==='ally')story({verb:'switch'});
 story({verb:'talk',id:'ivo'});
 assert(v.current.play.known[lead].includes('briefed'));
 return {open,leave,send,cold,story,cross,actors,reactions,
   get slot(){return v.current},get board(){return v.current.board},get play(){return v.current.play}};
}
function paired(lead){
 const r=trial(lead),alt=lead==='ally';
 if(alt){r.story({verb:'take',id:'key'});r.story({verb:'show',id:'show-key'})}
 assert.deepEqual(closing(r.play),[]);
 r.open();
 assert.equal(r.board.selected,lead);
 assert.deepEqual(who.map(id=>coord(r.board.positions[id])),[[2,4],[3,4]]);
 if(alt){
   assert.equal(engage(r,{retreat:true}),'withdrawal');
   const left=r.board;
   assert(left.foe.hp>0&&left.foe.hp<37);
   assert(!r.play.cleared);assert.deepEqual(closing(r.play),[]);
   r.leave();r.cold();r.open();assert.deepEqual(r.board,left);
   console.log('RETURN withdrawal',left.foe.hp,'foe HP. Wizard slots',left.actors.hero.slots);
 }
 assert.equal(engage(r),'victory');
 assert.deepEqual([...r.actors].sort(),['ally','hero']);
 assert(!r.play.cleared);
 r.actors.clear();r.cross('enter');r.cross('take');r.cross('ascend');
 assert.equal(r.board.selected,lead);assert.equal(r.board.itemOwner,lead);
 assert.deepEqual(coord(r.board.positions[lead]),[5,0]);
 assert.equal(engage(r),'victory');
 assert.deepEqual([...r.actors].sort(),['ally','hero']);
 assert(!r.play.cleared);r.cross('descend');r.cross('leave');
 assert.equal(r.board.floor,'quay');assert.deepEqual(coord(r.board.positions[lead]),[6,2]);
 assert.equal(r.board.arrivals,4);assert(r.play.cleared);
 const credits=()=>r.play.history.filter(h=>h.action.verb==='victory');
 assert.equal(credits().length,1);assert.deepEqual(credits()[0].audience,who);
 for(const id of who)assert(r.play.known[id].includes(fact));
 const done=r.play,progress=r.board.effects;
 for(const id of ['enter','ascend','descend','leave'])r.cross(id);
 assert.deepEqual(r.play,done);assert.deepEqual(r.board.effects,progress);
 assert.equal(r.board.itemOwner,lead);r.leave();r.cold();
 r.story({verb:'talk',id:'ivo'});assert.match(r.play.history.at(-1).line,/crank fits|brought the crank/);
 const options=alt?['market','orchard','spillway']:['market','orchard'];
 assert.deepEqual(closing(r.play),options);
 const ending=alt?'spillway':'market';
 r.story({verb:'finish',id:ending});r.story({verb:'confirm'});r.story({verb:'talk',id:'ivo'});
 r.cold();assert.equal(r.play.ending,ending);
 assert.match(r.play.history.at(-1).line,alt?/cottage can be rebuilt/:/stalls are dry/);
 console.log('RETURN',lead,'wins',progress.map(e=>e.outcome).join(','),'one award, carrier',r.board.itemOwner,'ending',ending,
   'resources HP/slots/potions/wind/surge',JSON.stringify(who.map(id=>profile(r.board.actors[id]))),'reactions restored',r.reactions.length);
}
function absent(){
 const r=trial('hero');r.open();assert.equal(engage(r),'victory');
 r.send({kind:'wait'});r.actors.clear();
 r.cross('enter');r.cross('take');r.cross('ascend');
 assert.equal(engage(r),'victory');assert.deepEqual([...r.actors],['hero']);
 r.cross('descend');r.cross('leave');r.send({kind:'join'});r.leave();r.cold();
 const e=r.play.history.find(h=>h.action.verb==='victory');
 assert.deepEqual(e.audience,['hero']);
 assert(!r.play.known.ally.includes(fact));assert(r.play.known.hero.includes(fact));
 assert.equal(r.board.itemOwner,'hero');
 r.story({verb:'report',fact});r.cold();
 assert(r.play.known.ally.includes(fact));assert.deepEqual(r.play.history.at(-1).audience,who);
 assert.throws(()=>r.story({verb:'report',fact}));
 console.log('RETURN absent ally had no loft turn or return knowledge until one valid later report.');
}
function loss(){
 const r=trial('hero');r.open();
 assert.equal(engage(r,{wait:true}),'defeat');r.cold();assert(V.readerLocked(r.slot));
 assert(!r.play.cleared);assert.deepEqual(closing(r.play),[]);
 assert.throws(()=>r.send({kind:'engage'}));assert.throws(()=>r.send({kind:'passage',id:'enter'}));
 assert.throws(()=>r.story({verb:'talk',id:'ivo'}));
 console.log('RETURN defeat at',r.board.floor,'blocked story, passage and re-entry. No reward.');
}
function reaction(){
 const r=trial('hero',3);r.open();r.send({kind:'wait'});r.send({kind:'engage'});
 r.send({kind:'tactic',actorId:'guardian',intent:{kind:'auto'}});
 const pending=r.board.battle;
 assert.equal(pending.pending.kind,'shield');assert.equal(pending.pending.actorId,'hero');
 const turn={kind:'tactic',actorId:'hero',intent:{kind:'react',accept:true}};
 const expected=S.step(map,r.board,{...turn,revision:r.board.revision});
 r.send(turn);assert.deepEqual(r.board,expected);
 assert.equal(r.board.actors.hero.slots[0],3);assert.equal(r.reactions.length,1);
 assert(!r.board.battle.pending);r.cold();
 console.log('PASS cold Shield response matched uninterrupted next board, one level 1 slot spent, no second pending response.');
}
function concentration(){
 const r=trial('hero',1832);r.open();r.send({kind:'engage'});
 const act=aim=>r.send({kind:'tactic',actorId:'hero',intent:{kind:'act',aim}});
 act({action:'invisibility',slot:3,targets:['hero','ally']});
 const before=r.board.battle.units.hero;
 assert.equal(before.focus,'invisibility');assert(before.invisible&&r.board.battle.units.ally.invisible);
 act({action:'withdraw'});
 assert.equal(r.board.outcome,'withdrawal');r.leave();r.cold();r.open();r.send({kind:'engage'});
 const after=r.board.battle.units.hero;
 assert.deepEqual(after.slots,before.slots);
 console.log('TRACE immediate retreat and re-entry. Focus before/after',JSON.stringify([before.focus,after.focus]),
   'invisible before/after',JSON.stringify([[true,true],who.map(id=>r.board.battle.units[id].invisible)]),'slots',after.slots);
 assert.equal(after.focus,before.focus,'concentration lost before next initiative');
 assert(who.every(id=>r.board.battle.units[id].invisible));
}
const cases={hero:()=>paired('hero'),ally:()=>paired('ally'),absent,loss,reaction,concentration};
for(const k of process.argv.length>2?process.argv.slice(2):Object.keys(cases))cases[k]();
