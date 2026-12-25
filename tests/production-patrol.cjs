'use strict';
// All actors and choices use the public, disposable Bell Lane fixture.
const a=require('node:assert/strict'),digest=require('node:crypto').createHash('sha256');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(process.env.GAME_HTML,'utf8'),start=html.indexOf('const SpellData = ['),end=html.indexOf('const CharacterUI=',start);
const area=html.indexOf('const Area=(()=>{'),after=html.indexOf('const AreaDM=',area);
a(start>=0&&end>start&&area>end&&after>area);
const program=new vm.Script(html.slice(start,end)+'\n;'+html.slice(area,after)+
 '\n;({M:TacticsMap,C:Characters,Q:BellQuest,P:Party,E:Explore,T:Tactics,S:BellSave,L:PartyLedger})');
const fresh=()=>program.runInNewContext({window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
const {C,Q,P,E,T,S,M,L}=fresh();
console.log('Offline candidate SHA-256',digest.update(html).digest('hex'));
const copy=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const act=(action,fields={})=>({kind:'act',aim:{action,...fields}});
const choose=require('./choose-turn.cjs')(T,M,act);
function run(seed,team=true){
 let s=E.upgrade(P.upgrade(P.attach(Q.create({story:1},null,seed),C.create(C.defaults('wizard')))));
 const send=(kind,extra={})=>{
   const command={kind,run:s.run,revision:s.revision,encounter:s.encounter,...extra};
   s=S.validate(Q.step(s,command));return command;
 };
 const go=(kind,fields={})=>{
   const cmd=send('explore',{intent:{kind,...fields},actorId:fields.actorId||'hero',area:s.world.place});
   if(s.world.walk)go('arrive');return cmd;
 };
 const tactic=intent=>send('tactic',{actorId:T.owner(s.battle),intent});
 const report=(verify=false)=>{
   send('talk');send('report');send('leave');
   a.throws(()=>go('patrol'));
   const ready=copy(s),cmd=send('advance',{actorId:'hero'});
   if(verify)checkReplay(ready,cmd,s);
   a.throws(()=>send('advance',{actorId:'hero'}));
 };
 const finish=(pass=false)=>{
   for(let i=0;s.battle&&i<200;i++){
     const b=s.battle;
     tactic(pass&&!b.pending&&b.active!=='wolf'&&b.units[b.active].hp?act('end'):
       pass&&b.pending&&b.pending.kind!=='tie'?{kind:'react',accept:false}:choose(b));
   }
   a(!s.battle);return s.result;
 };
 if(team)send('recruit');
 return {get s(){return s},go,send,report,tactic,finish};
}
function checkReplay(before,cmd,after){
 const cold=fresh(),restored=cold.S.validate(copy(before));
 const next=cold.S.validate(cold.Q.step(restored,copy(cmd)));
 eq(next,after);
 const reopened=fresh(),confirmed=reopened.S.validate(copy(next));
 eq(reopened.Q.step(confirmed,copy(cmd)),next);
 a.throws(()=>reopened.Q.step(confirmed,{...copy(cmd),id:'stale-confirm'}));
 eq(confirmed,after);
}
const r=run(154);
a.throws(()=>r.go('patrol'));
r.go('enter');r.go('up');r.go('box');r.go('loot',{item:'tally'});r.go('loot',{item:'coins'});
r.go('down');r.go('exit');r.go('give',{item:'tally'});
r.send('choice');r.go('trail',{route:'yard'});r.go('engage');
a.equal(r.finish(),'victory');r.send('ack');r.go('tower');
const buy=r.go('buy',{item:'goods'});eq(Q.step(copy(r.s),buy),r.s);
r.go('give',{item:'goods'});r.go('sell',{item:'goods',actorId:'ally'});
const first=copy(r.s);
a.throws(()=>r.go('deliver'));eq(r.s,first);
const hand=r.go('deliver',{actorId:'ally'});
eq(Q.step(S.validate(copy(r.s)),hand),r.s);a.throws(()=>r.go('deliver',{actorId:'ally'}));
const records=E.transactions(r.s,'merchant');
eq(records.map(x=>[x.kind,x.actorId,x.from,x.to,x.item,x.price]),[
 ['buy','hero','merchant','hero','goods',25],['sell','ally','ally','merchant','goods',12],
 ['deliver','ally','ally','merchant','tally',0]]);
a.equal(new Set(records.map(x=>x.id)).size,3);
eq(E.transactions(Q.step(S.validate(first),hand),'merchant'),records);
eq(E.transactions(r.s,'mara'),[]);eq(E.transactions(r.s,'unknown'),[]);
for(const e of records){
 a(r.s.world.events.some(x=>x.id===e.id&&x.recipients.includes('merchant')));
 eq(Object.keys(e).sort(),['actorId','at','count','from','id','item','kind','price','to']);
}
eq(E.transactions(r.s,'hero').filter(x=>x.kind==='loot').map(x=>[x.item,x.count]),[['tally',1],['copper',25]]);
console.log('PASS merchant filtered receipts',JSON.stringify(records));
r.go('home');r.report();
const story=s=>[s.story,s.approach,s.route,s.enemies,s.foe,s.world.foes,s.milestone,s.world.tally];
const accepted=story(r.s),t=r.s.world.clock;
const patrol=r.go('patrol');eq(Q.step(copy(r.s),patrol),r.s);a.equal(r.s.world.clock,t+600);
r.go('return');a.throws(()=>Q.step(copy(r.s),{...patrol,id:'stale'}));
r.go('patrol');a.throws(()=>r.go('tower'));r.go('engage');
const bad=copy(r.s);bad.world.patrol.hp--;a.throws(()=>S.validate(bad));
a.equal(r.finish(),'victory');r.send('ack');eq(story(r.s),accepted);
a.equal(r.s.world.patrol.hp,0);r.go('patrol');a(r.s.world.patrol.hp>0);eq(story(r.s),accepted);
a.equal(r.s.world.events.filter(e=>e.what==='report').length,1);
console.log('PASS completed yard with two wolves → charged patrol → Back → stale entry denied → fight → victory → fresh wolf. Original route, enemies, tally, milestone and report preserved.');
const low=run(154,false);low.s.story=2;low.report();low.s.actors.hero.hp=low.s.hp=1;
low.go('patrol');low.go('engage');a.equal(low.finish(true),'defeat');
eq(S.validate(copy(low.s)),low.s);eq(Q.choices(low.s),['restart']);a.throws(()=>low.send('ack'));
low.send('restart',{confirmed:true,draft:C.defaults('wizard'),seed:92});
a(!low.s.world.patrol&&!low.s.milestone&&low.s.story===0);
console.log('PASS one-HP lone patrol → defeat → cold restore → only confirmed restart, with prior patrol and milestone cleared.');

// Force only the starting wounds and initiative seed. Compare the two choices
// at the same recorded death save, including the affected nonacting member.
function falling(){
 const x=run(1);x.s.story=2;x.report(true);
 const eligible=copy(x.s),level=x.send('advance',{actorId:'ally',choice:'str'});
 checkReplay(eligible,level,x.s);
 x.s.actors.ally.hp=1;
 x.go('patrol');x.go('engage');x.tactic({kind:'auto'});
 const save=copy(x.s);
 a.equal(save.battle.active,'ally');a.equal(save.battle.units.ally.hp,0);
 const rolled=x.tactic({kind:'auto'});checkReplay(save,rolled,x.s);
 a.equal(x.s.battle.units.ally.successes,1);
 return x;
}
const aid=falling(),aim={action:'potion',target:'ally'};
aid.tactic({kind:'aim',aim});aid.tactic({kind:'cancel'});
a.equal(aid.s.world.spent,0);eq(E.transactions(aid.s,'ally'),[]);
aid.tactic({kind:'aim',aim});
const pending=copy(aid.s),commit=aid.tactic({kind:'confirm'});
checkReplay(pending,commit,aid.s);
a(aid.s.actors.ally.hp>0);a.equal(aid.s.world.spent,1);
eq([aid.s.actors.hero.potions,aid.s.actors.ally.potions],[0,1]);
const heals=E.transactions(aid.s,'ally');
eq(heals.map(e=>[e.kind,e.from,e.to,e.count]),[['potion','hero','ally',1]]);
eq(E.transactions(aid.s,'merchant'),[]);
aid.tactic(act('withdraw'));aid.send('ack');
eq(aid.s.members,['hero','ally']);eq(E.transactions(aid.s,'hero'),heals);
console.log('PASS pending level and death save cold replay, roll once. Potion cancellation, preview and interrupted rescue. One dose, both actors leave alive.',JSON.stringify(heals));
const loss=falling();
for(let i=0;loss.s.battle&&i<30;i++){
 const b=loss.s.battle;
 if(b.units.ally.dead&&!b.pending&&b.active==='hero'){loss.tactic(act('withdraw'));break}
 const cmd=b.pending?{kind:'react',accept:false}:b.active==='wolf'||!b.units[b.active].hp?{kind:'auto'}:act('end');
 const before=copy(loss.s),action=loss.tactic(cmd);
 if(!b.units[b.active].hp)checkReplay(before,action,loss.s);
}
a.equal(loss.s.invitation,'fallen');eq(loss.s.members,['hero']);
eq(loss.s.milestone.claimed,['hero','ally']);a(loss.s.actors.ally.dead);
a(!P.canClaim(loss.s,'ally'));
const fallen=copy(loss.s.actors.ally),summary=copy(loss.s);
checkReplay(summary,loss.send('ack'),loss.s);
a.throws(()=>loss.send('rejoin'));a.throws(()=>loss.send('advance',{actorId:'ally',choice:'con'}));
const wounded=copy(loss.s);checkReplay(wounded,loss.send('shortRest'),loss.s);
a(loss.s.camp.healing);
const resting=copy(loss.s);checkReplay(resting,loss.send('heal',{actorId:'hero'}),loss.s);
eq(loss.s.camp.history.at(-1).dice,[{actorId:'hero',die:1,healed:3}]);
a.equal(loss.s.world.clock,wounded.world.clock+3600);
if(loss.s.camp.healing)loss.send('endRest');
loss.send('longRest');eq(loss.s.actors.ally,fallen);
loss.go('patrol');loss.go('engage');a(!loss.s.battle.units.ally);
console.log('PASS three failed saves → fallen ally keeps level and identity. Survivor resumes once, spends one die (+3 HP) after 3,600 s, rests and deploys alone. Rejoin and repeat award refused.');
// Separate authored service. It spends one charge and has no fee. Bell
// Lane does not offer this service, so never write the returned actor there.
const defs={seal:{slots:['neck'],classes:['wizard'],bind:true,charges:1,renewal:'dawn',effect:'restore'}};
const seal={id:'seal',type:'seal',owner:'hero',worn:true,bound:true,charges:1};
const service={state:L.gear(defs,{revision:3,items:[seal]}),helper:wounded.actors.hero,fallen,
 rule:{effect:'restore',restoreHP:1,validThrough:wounded.world.clock+120},
 cmd:{id:'seal',revision:3,now:wounded.world.clock+120,willing:true}};
const recover=(l,{state,helper,fallen,rule,cmd})=>l.recover(defs,state,helper,fallen,rule,cmd);
function serve(cmd){return recover(fresh().L,{...copy(service),cmd:{...service.cmd,...cmd}})}
a.throws(()=>serve({now:service.cmd.now+1}));a.throws(()=>serve({willing:false}));
const paid=recover(L,service);
eq(serve({}),paid);
a.equal(service.state.items[0].charges,1);a.equal(paid.state.items[0].charges,0);
eq(paid.recipient,{...fallen,dead:false,hp:1});
const afterService={...copy(service),state:copy(paid.state),fallen:copy(paid.recipient)};
a.throws(()=>recover(fresh().L,afterService));
a.throws(()=>recover(fresh().L,{...afterService,fallen,cmd:{...service.cmd,revision:4}}));
eq(L.gear(defs,afterService.state),paid.state);
eq(loss.s.actors.ally,fallen);
console.log('PASS separate campaign service at 120 s, one seal charge, 1 HP. Before/after restore, refusal, expiry and stale replay. No service granted to Bell Lane.');
