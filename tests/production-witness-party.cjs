// #16 W7 and W8. Only public adventure inputs and transient in-memory vaults.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const {floodgate,journey,memory}=require('../campaign/autoplay-linked.cjs');
const {highWater}=require('../campaign/high-water.cjs');
const water=A.read(fs.readFileSync(require.resolve('../examples/High-Water.andnd'),'utf8'));
assert.deepEqual(water,highWater());
const gate=floodgate(), pair=['hero','ally'],power='power-restored';
const promise='I promise Ivo I will return.';
const wizard={...C.defaults('wizard'),name:'Rowan'},fighter={...C.defaults('fighter'),name:'Elara'};
const facts=(a,ids)=>ids.map(id=>a.facts.find(f=>f.id===id).text);
const reaction=(a,expected)=>a.people.find(p=>p.id==='ivo').reactions.find(r=>
 Object.keys(r).length===Object.keys(expected).length+1&&Object.entries(expected).every(([k,v])=>v===r[k])).line;
const wins=s=>s.history.filter(h=>h.action.verb==='victory');
const endings=(a,s)=>P.options(a,s).filter(x=>x.verb==='finish').map(x=>x.id).sort();
const profile=b=>pair.map(id=>{
 const t=b.actors[id];
 return [t.hp,t.slots,t.potions,t.wind,t.surge];
});
function reopen(slot){
 const disk=memory(),v=V.open(disk);
 v.commit(V.add(v.data,slot,'read'));
 const w=V.open(disk);
 assert(!w.recovered);assert.deepEqual(w.current,slot);V.inspect(w.current,true);
 return w.current;
}
function reader(slot){
 const area=slot.area;
 let play=slot.play;
 function act(command,id){
   const x=typeof command==='string'?id?{verb:command,id}:{verb:command}:command;
   const req=P.request(area,play,x);
   const after=P.step(area,play,req);
   assert.equal(after.revision,play.revision+1);
   assert.equal(P.step(area,after,req),after);
   play=after;
   return play.history.at(-1);
 }
 function ask(text){
   const prior=play;
   const h=act({verb:'converse',version:2,text});
   assert.deepEqual(h.audience,[prior.actor]);assert.equal(h.words,text);
   for(const field of ['owners','known','memory','tick','random','at','pending','ending','actor','cleared'])
     assert.deepEqual(play[field],prior[field],field);
   return h.line;
 }
 function knows(...ids){
   const view=P.view(area,play),texts=facts(area,ids);
   assert.deepEqual(view.facts,texts);
   const line=ask('What do I know?');
   if(texts.length)assert.equal(line,texts.join(' '));
   else assert.match(line,/haven’t learned any clues/);
   for(const f of area.facts)assert.equal(line.includes(f.text),ids.includes(f.id));
 }
 return {act,ask,knows,get play(){return play},get view(){return P.view(area,play)},get slot(){return {...slot,play}}};
}
function witness(area,solo){
 const partyBuild=solo?wizard:fighter,ending=solo?'market':'spillway';
 let home,entry;
 const run=journey(7,{area,partyBuild,ending,solo,companion:!solo,observe(slot,action){
   if(action.kind==='open')entry=slot;
   if(action.kind==='return')home=slot;
 }});
 assert(home&&entry);
 const {board:b,play:s}=home,grant=wins(s)[0],owner=solo?'hero':'ally';
 assert.equal(s.ending,null);
 assert.deepEqual(b.heroBuild,partyBuild);
 assert.equal(b.actors.hero.name,partyBuild.name);
 assert.equal(b.actors.ally.name,'Nell');
 assert.equal(b.itemOwner,owner);
 assert.equal(wins(s).length,1);
 assert.equal(grant.action.revision,b.completedAt);
 assert.deepEqual(grant.audience,solo?['hero']:pair);
 assert.deepEqual(b.members,pair);
 assert.equal(run.slot.play.ending,ending);
 assert(run.slot.play.history.at(-1).line.includes(reaction(area,{ending})));
 const r=reader(reopen(home));
 assert.equal(r.view.role,partyBuild.cls);assert.equal(r.view.actor,partyBuild.name);
 assert.equal(r.view.other,'Nell');
 const known=solo?['briefed',power]:['briefed','bypass',power];
 r.knows(...known);
 assert(r.view.journal.some(j=>j.turn===grant.turn));
 assert(r.act('talk','ivo').line.includes(reaction(area,solo?{returned:true}:{returned:true,shown:'show-key'})));
 const dispatch=r.act('switch');
 assert.equal(r.view.actor,'Nell');assert.equal(r.view.other,partyBuild.name);
 assert.equal(r.view.role,solo?'fighter':'wizard');
 assert(!r.view.journal.some(j=>j.words||j.turn===dispatch.turn));
 assert.equal(r.view.journal.some(j=>j.turn===grant.turn),!solo);
 assert.equal(r.view.bag.length,0);
 const report={verb:'report',fact:power};
 if(solo){
   r.knows();
   assert(r.ask('What next?').includes(partyBuild.name));
   assert.deepEqual(endings(area,r.play),[]);
   assert.throws(()=>r.act('finish','market'));
   r.act('switch');
   const told=r.act(report);
   assert.deepEqual(told.audience,pair);assert(told.line.startsWith(partyBuild.name+' shares'));
   assert.throws(()=>r.act(report));
   r.act('switch');
   assert(!r.view.journal.some(j=>j.turn===grant.turn));
   assert(r.view.journal.some(j=>j.turn===told.turn));
 }else assert.throws(()=>r.act(report));
 r.knows(power);
 assert.deepEqual(endings(area,r.play),['market','orchard']);
 const response=r.act('talk','ivo');
 assert(response.line.includes(solo?area.people.find(p=>p.id==='ivo').text:reaction(area,{returned:true})));
 assert(!response.line.includes(reaction(area,{returned:true,shown:'show-key'})));
 assert.deepEqual(response.audience,['ally']);
 const privateWords=r.act({verb:'converse',version:2,text:promise});
 assert.equal(r.play.pending.action.id,'ivo');
 r.act('confirm');
 assert(r.ask('What did I promise Ivo?').includes(promise));
 r.act('switch');
 assert(!r.view.journal.some(j=>j.turn===privateWords.turn||j.line.includes(promise)));
 assert.match(r.ask('What did I promise Ivo?'),/no matching exchange/);
 assert.equal(r.view.bag.length,solo?0:1);
 if(!solo){
   r.act('give','key');assert.equal(r.play.owners.key,'hero');
   r.act('confirm');assert.equal(r.play.owners.key,'ally');
   assert.equal(r.view.bag.length,0);
 }
 const via=reader(reopen(r.slot));
 via.act('switch');
 if(!solo)assert.deepEqual(via.view.bag,[area.items[0].name]);
 assert(via.ask('What did I promise Ivo?').includes(promise));
 via.act('finish','orchard');
 assert.equal(via.play.ending,null);
 via.act('confirm');
 assert(via.act('talk','ivo').line.includes(reaction(area,{ending:'orchard'})));
 assert.equal(wins(via.play).length,1);
 assert.deepEqual(wins(via.play)[0],grant);
 assert.equal(via.slot.board.itemOwner,owner);
 assert.deepEqual(via.slot.board,b);
 const final=reopen(via.slot);
 assert.equal(V.fork(final).play.ending,'orchard');
 assert.equal(home.play.ending,null);
 const forged=A.copy(home);
 wins(forged.play)[0].audience=solo?pair:['hero'];
 assert.throws(()=>V.inspect(forged,true));
 const stale=A.copy(final);stale.play.memory[0].by='hero';
 assert.throws(()=>V.inspect(stale,true));
 const changed=A.copy(final);changed.play.owners.key=solo?'ally':'hero';
 assert.throws(()=>V.inspect(changed,true));
 console.log('PASS',area.campaign,partyBuild.cls,solo?'solo, explicit report':'pair, handoff',
   'witnesses',grant.audience.join('+'),'carrier',owner,'endings',ending,'and orchard, one award',
   'start/end resources',JSON.stringify([profile(entry.board),profile(b)]));
}

function begin(area,seed){
 return {area,play:P.create(area,{play:'b'.repeat(24),seed,rng:2,partyBuild:wizard}),board:null,draft:''};
}
function loss(area){
 const seed=13;
 let during,home;
 const run=journey(seed,{area,partyBuild:wizard,fallenCarrier:true,observe(slot,action){
   if(slot.board?.actors.ally.dead&&slot.board.battle)during=slot;
   if(action.kind==='return')home=slot;
 }});
 assert(home&&during&&!during.play.lostAlly);assert.equal(run.slot.play.ending,'market');
 // Replay the verified tactic tape over an independent, lawful reader prelude.
 const before=reader(begin(area,seed));
 before.act('talk','ivo');
 before.act('group');before.act('switch');
 before.act('take','key');before.act('show','show-key');
 before.act({verb:'converse',version:2,text:promise});before.act('confirm');
 assert(before.ask('What did I promise Ivo?').includes(promise));
 before.act('switch');
 const map=area.encounter.map;
 let slot={...before.slot,board:S.create(map,seed,wizard.cls,wizard)},lossAt;
 for(const command of home.board.history){
   const next=V.advanceBoard(slot,S.step(map,slot.board,command));
   if(!slot.play.lostAlly&&next.play.lostAlly){
     assert(!lossAt);assert(P.lossReady(next.board));assert(!P.lossReady(slot.board));
     assert.equal(slot.board.itemOwner,'ally');assert.equal(next.board.itemOwner,'hero');
     assert.equal(slot.play.owners.key,'ally');assert.equal(next.play.owners.key,'hero');
     assert.deepEqual(next.play.known,slot.play.known);
     assert.deepEqual(next.play.memory,slot.play.memory);
     const h=next.play.history.at(-1);
     assert.equal(h.action.verb,'loss');assert.deepEqual(h.audience,['hero']);
     assert.equal(h.action.revision,next.board.revision);
     assert(h.line.includes('Nell')&&h.line.includes(wizard.name));
     lossAt=next.board.revision;
   }
   slot=next;
 }
 assert(lossAt&&lossAt<slot.board.completedAt);
 assert.deepEqual(slot.board,home.board);
 const r=reader(reopen(slot));
 assert.equal(r.play.owners.key,'hero');assert.deepEqual(r.view.bag,[area.items[0].name]);
 assert.equal(r.view.other,null);assert.equal(r.view.lostCompanion,'Nell');
 assert.equal(r.view.together,false);assert.equal(r.view.grouped,false);
 assert.deepEqual(wins(r.play).map(h=>h.audience),[['hero']]);
 assert.deepEqual(r.play.known.ally,['bypass']);
 assert(!r.view.journal.some(j=>j.words===promise||j.line.includes(promise)));
 assert.deepEqual(P.options(area,r.play,'ally'),[]);
 assert.deepEqual(endings(area,r.play),['market','orchard']);
 r.knows('briefed',power);
 assert.match(r.ask('What did I promise Ivo?'),/no matching exchange/);
 assert(r.ask('What am I carrying?').includes(area.items[0].name));
 assert(r.act('talk','ivo').line.includes(reaction(area,{returned:true})));
 for(const command of ['switch','group',{verb:'report',fact:power},{verb:'give',id:'key'},{verb:'finish',id:'spillway'}])
   assert.throws(()=>r.act(command));
 for(const text of ['I tell Nell about the quay.','I talk to Nell.','I give Nell the key.']){
   assert.match(r.ask(text),/someone who is here/);
 }
 if(area.rooms){
   assert.deepEqual(Object.keys(P.scene(area,r.play).units),['hero']);
   r.act('go','refuge');r.act('go','refuge');
   assert.deepEqual(Object.keys(P.scene(area,r.play).units),['hero']);
 }
 r.act('show','show-key');
 r.knows('briefed',power,'bypass');
 r.act('finish','spillway');
 const old=legacy(r.slot,{verb:'confirm'});
 assert.equal(old.play.ending,'spillway');
 r.act('confirm');
 const finale=r.play.history.at(-1);
 assert.equal(finale.action.version,2);
 assert.deepEqual(finale.audience,['hero']);
 if(area===gate)clock(home.board.history);
 assert.equal(r.play.ending,'spillway');
 assert(r.act('talk','ivo').line.includes(reaction(area,{ending:'spillway'})));
 const final=reopen(r.slot);
 assert.equal(final.play.history.filter(h=>h.action.verb==='loss').length,1);
 assert.equal(wins(final.play).length,1);
 assert.deepEqual(final.play.known.ally,['bypass']);
 assert.equal(final.play.memory[0].by,'ally');
 assert.equal(V.fork(final).play.lostAlly,true);
 const forged=A.copy(final);forged.play.known.hero.pop();
 assert.throws(()=>V.inspect(forged,true));
 console.log('PASS',area.campaign,'loss at',lossAt,'credit at',slot.board.completedAt,
   'both items passed once, private account retained, new disclosure earned, one survivor and one victory');
 return finale.audience;
}
function evacuation(){
 const r=reader(begin(water,7));
 r.act('talk','ivo');r.act('go','refuge');r.act('talk','bea');
 r.knows('briefed','shelter');
 assert.throws(()=>r.act({verb:'report',fact:'shelter'}));
 r.act('switch');r.knows();assert.deepEqual(endings(water,r.play),[]);
 r.act('switch');r.act('go','refuge');r.act({verb:'report',fact:'shelter'});
 r.act('switch');r.knows('shelter');assert.deepEqual(endings(water,r.play),[]);
 r.act('talk','ivo');
 assert.deepEqual(endings(water,r.play),['evacuate']);
 r.act('finish','evacuate');
 const confirm=reader(reopen(r.slot));
 confirm.act('confirm');
 assert(confirm.act('talk','ivo').line.includes(reaction(water,{ending:'evacuate'})));
 confirm.act('switch');
 assert(confirm.act('talk','ivo').line.includes(reaction(water,{ending:'evacuate'})));
 const final=reopen(confirm.slot);
 assert(!final.board&&!final.play.cleared&&!final.play.encounter);
 assert.equal(wins(final.play).length,0);assert.equal(final.play.ending,'evacuate');
 assert(pair.every(k=>!final.play.known[k].includes(power)));
 console.log('PASS High Water companion evacuates after in-person report and own briefing, no encounter and no combat award');
}
// Rebuild a pre-filter envelope independently of the current request writer.
// A historical confirmation retains its original audience when reopened.
function legacy(slot,action){
 const {area,play:s}=slot;
 const cmd={campaign:area.campaign,digest:area.digest,play:s.play,writer:s.writer,epoch:s.epoch,
   actor:s.actor,head:s.revision,id:s.play+'-'+s.revision,action};
 const play=P.step(area,s,cmd);
 const entry=play.history.at(-1);
 assert.deepEqual(entry.action,action);assert.deepEqual(entry.audience,pair);
 const restored=reopen({...slot,play});
 assert.deepEqual(V.fork(restored).play.history.at(-1).audience,pair);
 const altered=A.copy(restored);altered.play.history.at(-1).action.version=2;
 assert.throws(()=>V.inspect(altered,true));
 return restored;
}
function clock(tape){
 // Public clock scenario reuses legal controls from the carrier-loss route.
 // It requires no player content, authored pack or change to the two imports.
 const source=A.copy(gate);delete source.digest;
 source.campaign='clock-on-quay';
 source.clock={unit:'tick',trigger:'start',limit:2,event:'timeout'};
 source.events.push({id:'timeout',on:'deadline',text:'The tide reaches the quay.'},
   {id:'alarm',on:'ring',at:'quay',label:'Ring the bell',pattern:'sl',text:'The bell sounds.'});
 const area=A.read(A.pack(source)),seed=13,map=area.encounter.map;
 let slot={area,draft:'',play:P.create(area,{play:'c'.repeat(24),seed,rng:2}),
   board:S.create(map,seed,'wizard')};
 const tick={verb:'advance',amount:1},ring={verb:'ring',id:'alarm',pattern:'sl'};
 assert.deepEqual(P.request(area,slot.play,tick).action,tick);
 for(const command of tape)slot=V.advanceBoard(slot,S.step(map,slot.board,command));
 slot=reopen(slot);
 assert(slot.play.lostAlly&&slot.play.cleared);
 for(const [action,words,ending] of [[tick,'Wait','timeout'],[ring,'Ring the bell short long','alarm']]){
   const yesterday=legacy(slot,action);
   assert.equal(yesterday.play.ending,action===tick?null:'alarm');
   for(const pending of [false,true]){
     const r=reader(slot);
     let send=action;
     if(pending){
       r.act({verb:'ask',text:words});
       assert.deepEqual(r.play.pending?.action,action);
       send={verb:'confirm'};
       legacy(r.slot,send);
     }
     assert.throws(()=>r.act({...send,version:3}));
     const receipt=r.act(send);
     assert.deepEqual(receipt.audience,['hero']);assert.equal(receipt.action.version,2);
     if(action===tick){
       assert.equal(r.play.ending,null);assert.equal(r.play.tick,1);
       assert.deepEqual(r.act(tick).audience,['hero']);
     }
     assert.equal(reopen(r.slot).play.ending,ending);
   }
 }
 console.log('PASS direct and confirmed clock and bell, survivor-only decisions, cold replay and forks retain unversioned histories');
}
const claims=[];
for(const area of [gate,water]){
 for(const solo of [false,true])witness(area,solo);
 claims.push(loss(area));
}
evacuation();
assert.deepEqual(claims,[['hero'],['hero']],'A lost ally cannot witness a later decision');
