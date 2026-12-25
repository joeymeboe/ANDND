'use strict';
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),a=require('node:assert/strict');
const html=process.env.GAME_HTML?fs.readFileSync(process.env.GAME_HTML,'utf8'):
 require('./pinned-android-html.cjs')('0.26');
const start=html.indexOf('const SpellData = ['),end=html.indexOf('const CharacterUI=',start);
const area=html.indexOf('const Area=(()=>{'),after=html.indexOf('const AreaDM=',area);
a(start>=0&&end>start&&area>end&&after>area);
const program=new vm.Script(html.slice(start,end)+'\n;'+html.slice(area,after)+
 '\n;({M:TacticsMap,C:Characters,Q:BellQuest,P:Party,E:Explore,T:Tactics,S:BellSave,L:PartyLedger})');
const fresh=()=>program.runInNewContext({window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
const {C,Q,P,E,T,S,M,L}=fresh(),copy=o=>JSON.parse(JSON.stringify(o)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const act=(action,fields={})=>({kind:'act',aim:{action,...fields}});
const choose=require('./choose-turn.cjs')(T,M,act);
function create(seed){return E.upgrade(P.upgrade(P.attach(Q.create(null,null,seed),C.create(C.defaults('wizard')))))}

// One public play, no injected wounds, grants, locations or combat states.
// The reference copy runs uninterrupted. A separate VM writes every accepted
// command through the real alternating save store and reopens at boundaries.
const data=new Map(),disk={
 getItem:k=>data.get(k)??null,
 setItem:(k,v)=>{a([S.key+'.0',S.key+'.1'].includes(k));data.set(k,v)}
};
let live=fresh(),s=create(3),head=live.S.save(disk,null,copy(s)),restarts=0,refused=0,duplicates=0;
const snapshots=[],costs={},hp=(id='hero')=>s.actors[id].hp;
const stateDigest=o=>hash(JSON.stringify(o));
const kitIds=()=>Object.values(s.actors).flatMap(actor=>actor.inventory.map(x=>{
 a.equal(x.owner,actor.id);return x.id;
}));
function account(){
 const w=s.world,owners=[...Object.values(w.bags),w.shop,...(w.stash?[w.stash]:[])];
 const count=k=>owners.reduce((n,bag)=>n+bag[k],0);
 eq([count('copper')+(w.coins?25:0),count('goods'),count('potions')+w.spent],[125,2,w.doses]);
 const ids=kitIds();a.equal(new Set(ids).size,ids.length);
 for(const [id,actor] of Object.entries(s.actors))a.equal(w.bags[id].potions,actor.potions);
}
function command(kind,fields={}){
 return {kind,run:s.run,revision:s.revision,encounter:s.encounter,...fields};
}
function send(kind,fields={}){
 const cmd=command(kind,fields),old=s;
 s=S.validate(Q.step(s,cmd));
 const next=live.Q.step(head.state,copy(cmd));
 head=live.S.save(disk,head,next);eq(head.state,s);a(!head.recovered);
 a.equal(s.revision,old.revision+1);account();
 const charged=s.world.clock-old.world.clock;
 if(charged){
   const name=kind==='explore'?fields.intent.kind:kind;
   costs[name]=(costs[name]??0)+charged;
 }
 return cmd;
}
function reload(label,repeat){
 live=fresh();head=live.S.load(disk);a(!head.recovered);eq(head.state,s);
 restarts++;
 if(repeat){
   const previous=[...data],again=live.Q.step(head.state,copy(repeat));
   eq(again,s);eq(live.S.save(disk,head,again),head);eq([...data],previous);duplicates++;
 }
 snapshots.push({step:label,revision:s.revision,seconds:s.world.clock,hp:[hp(),hp('ally')],
   wallets:[s.world.bags.hero.copper,s.world.bags.ally.copper,s.world.shop.copper],
   doses:[s.world.bags.hero.potions,s.world.bags.ally.potions,s.world.shop.potions],
   spent:s.world.spent,kits:[s.actors.hero.kit,s.actors.ally.kit],sha256:stateDigest(s)});
}
function deny(kind,fields={}){
 const previous=stateDigest(s),saved=[...data],cmd=command(kind,fields);
 a.throws(()=>Q.step(s,cmd));a.throws(()=>live.Q.step(head.state,copy(cmd)));
 eq([...data],saved);a.equal(stateDigest(s),previous);eq(head.state,s);refused++;
}
function journey(intent){
 return {actorId:intent.actorId??'hero',area:s.world.place,intent};
}
function go(kind,fields={}){
 const cmd=send('explore',journey({kind,...fields}));
 if(s.world.walk)go('arrive');
 return cmd;
}
const fail=(kind,fields={})=>deny('explore',journey({kind,...fields}));
const turn=intent=>({actorId:T.owner(s.battle),intent});
const tactic=intent=>send('tactic',turn(intent));
const pass=b=>b.pending?(b.pending.kind==='tie'?{kind:'tie',target:'hero'}:{kind:'react',accept:false}):
 b.active==='wolf'||!b.units[b.active].hp?{kind:'auto'}:act('end');
function until(done){
 for(let i=0;i<150&&s.battle&&!done(s.battle);i++)tactic(pass(s.battle));
 a(s.battle&&done(s.battle));
}
console.log('HTML SHA-256',hash(html));
eq(head.state,s);account();
send('recruit');
const gear=kitIds(),base=[C.profile(s.actors.hero),C.profile(s.actors.ally)];
eq([base[0].ac,base[1].ac],[12,19]);
const initialRest=send('shortRest');reload('first rest',initialRest);
deny('equip',{actorId:'ally',kit:'cloak'});deny('equip',{actorId:'hero',kit:'great'});
send('equip',{actorId:'hero',kit:'cloak'});
const equip=send('equip',{actorId:'ally',kit:'great'});reload('kits',equip);
eq(kitIds(),gear);
const wizard=C.profile(s.actors.hero),fighter=C.profile(s.actors.ally);
eq([wizard.ac,wizard.conSave-base[0].conSave,fighter.ac,fighter.dice,fighter.die],[13,1,17,2,6]);
a(L.worn(s.actors.hero).some(i=>i.id==='hero-cloak'&&i.worn&&i.bound));
send('talk');send('accept');go('enter');go('up');go('box');
go('loot',{item:'tally'});const coins=go('loot',{item:'coins'});
reload('loft pickup',coins);fail('loot',{item:'coins'});fail('loot',{item:'tally'});
go('down');go('exit');go('give',{item:'tally'});
send('choice');go('trail',{route:'gate',choice:'safe'});go('engage');
eq([s.battle.units.hero.profile.ac,s.battle.units.ally.profile.ac],[13,17]);
deny('equip',{actorId:'hero',kit:'wand'});
// Let the opponent attack. Spend the wizard's opening dose on the injured fighter.
until(b=>!b.pending&&b.active==='hero'&&b.units.ally.hp<b.units.ally.maxHp);
const firstInjury=hp('ally'),firstDose=tactic(act('potion',{target:'ally'}));
a(hp('ally')>firstInjury);eq([s.actors.hero.potions,s.actors.ally.potions],[0,1]);
reload('opening dose',firstDose);
for(let n=0;s.battle&&n<120;n++)tactic(choose(s.battle));
a.equal(s.result,'victory');send('ack');go('tower');
eq([s.world.clock,s.world.doses,s.world.spent,s.world.bags.hero.copper,hp(),hp('ally')],[4812,3,1,75,32,41]);
fail('buy',{item:'goods',actorId:'ally'});fail('sell',{item:'tally',actorId:'ally'});
const purchase=go('buy',{item:'potions'});reload('restock',purchase);
deny('explore',{...purchase,id:'stale-quote'});fail('buy',{item:'potions'});
go('buy',{item:'goods'});fail('buy',{item:'goods'});
go('give',{item:'goods'});go('sell',{item:'goods',actorId:'ally'});
fail('deliver');const delivered=go('deliver',{actorId:'ally'});reload('delivery',delivered);
fail('deliver',{actorId:'ally'});
eq(s.world.shop,{copper:113,goods:2,potions:0});
eq([s.world.bags.hero.copper,s.world.bags.ally.copper,s.world.tally],[0,12,'merchant']);
go('home');go('tell');fail('tell');send('talk');send('report');send('leave');
eq([s.world.trust,s.story,s.actors.ally.wind,s.actors.ally.surge],[1,3,0,0]);
const earned=s.milestone.id,priorDamage=C.profile(s.actors.ally).maxHp-hp('ally');
send('advance',{actorId:'hero'});
const claim=send('advance',{actorId:'ally',choice:'str'});reload('level grants',claim);
deny('advance',{actorId:'ally',choice:'con'});deny('advance',{actorId:'hero'});
eq([hp(),hp('ally'),C.profile(s.actors.ally).maxHp-hp('ally'),priorDamage],[38,49,3,3]);
eq([s.actors.ally.wind,s.actors.ally.surge,s.actors.hero.slots],[0,0,[4,3,3]]);
go('patrol');go('engage');
until(b=>!b.pending&&b.active==='hero'&&!b.units.ally.hp&&!b.units.ally.dead);
deny('tactic',turn(act('withdraw')));
const preview={kind:'aim',aim:{action:'potion',target:'ally'}};
tactic(preview);tactic({kind:'cancel'});a.equal(s.world.spent,1);
tactic(preview);reload('aid preview');
const rescued=tactic({kind:'confirm'});reload('ally rescued',rescued);
eq([hp('ally'),s.world.spent,s.actors.hero.potions,s.actors.ally.potions],[7,2,0,1]);
tactic(act('withdraw'));send('ack');
const rest=send('shortRest');reload('rest choice',rest);
const heal=send('heal',{actorId:'ally'});reload('die applied',heal);
eq(s.camp.history.at(-1).dice,[{actorId:'ally',die:2,healed:4}]);
eq([hp('ally'),s.actors.ally.hitDice,s.actors.ally.wind,s.actors.ally.surge],[11,5,1,1]);
if(s.camp.healing)send('endRest');
go('patrol');go('engage');
until(b=>!b.pending&&b.active==='hero'&&b.units.ally.dead);
a.equal(hp(),15);
eq([s.world.bags.hero.copper,s.world.bags.ally.copper],[0,12]);
const exit=tactic(act('withdraw'));reload('survivor settlement',exit);
eq([s.invitation,s.members,s.world.bags.hero.copper,s.world.bags.ally.copper],['fallen',['hero'],12,0]);
eq([s.actors.ally.dead,s.actors.ally.potions,s.world.bags.ally.potions],[true,1,1]);
send('ack');deny('rejoin');fail('give',{item:'copper'});fail('drink',{actorId:'ally',item:'potions'});
const lost=copy(s.actors.ally),night=send('longRest');
reload('survivor camp',night);deny('longRest');
eq([hp(),s.world.clock,s.world.patrol.hp],[38,38520,37]);eq(s.actors.ally,lost);
go('patrol');go('engage');reload('solo return');a(!s.battle.units.ally);
for(let n=0;s.battle&&n<120;n++)tactic(choose(s.battle));
a.equal(s.result,'victory');send('ack');reload('return to lane');
eq([s.scene,s.world.place,s.world.patrol.hp,s.story,hp(),s.actors.hero.slots],['street','lane',0,3,23,[2,3,0]]);
eq(s.book.counts,{'magic-missile':3,shield:2});
eq(s.actors.ally,lost);eq(kitIds(),gear);
eq([s.milestone.id,s.milestone.claimed],[earned,['hero','ally']]);
eq(s.world.events.filter(e=>['merchant','tell','report'].includes(e.what)).map(e=>e.what),['merchant','tell','report']);
eq(costs,{shortRest:7200,trail:1200,tactic:138,patrol:1800,longRest:28800});
a.equal(s.world.clock,Object.values(costs).reduce((a,b)=>a+b,0));
const receipts=E.transactions(s,'hero'),cart=E.transactions(s,'merchant');
eq(receipts.map(t=>[t.kind,t.item,t.from,t.to,t.count,t.price]),[
 ['loot','tally','box','hero',1,0],['loot','copper','box','hero',25,0],
 ['give','tally','hero','ally',1,0],['potion','potions','hero','ally',1,0],
 ['buy','potions','merchant','hero',1,50],['buy','goods','merchant','hero',1,25],
 ['give','goods','hero','ally',1,0],['sell','goods','ally','merchant',1,12],
 ['deliver','tally','ally','merchant',1,0],['potion','potions','hero','ally',1,0]
]);
eq(cart,receipts.filter(t=>t.from==='merchant'||t.to==='merchant'));eq(E.transactions(s,'mara'),[]);
a.equal(new Set(receipts.map(x=>x.id)).size,receipts.length);
eq([s.world.shop.copper,s.world.bags.hero.copper,s.world.bags.ally.copper,s.world.spent],[113,12,0,2]);
eq(data.size,2);
console.log('PASS',s.revision,'accepted decisions and alternating writes,',restarts,'cold reloads,',duplicates,'duplicate replays,',refused,'denials. All matched the uninterrupted run.');
console.log('PASS two-member level 5 party → failed and accepted kits → loot → aid → trade → report → level 6 → rescue → short rest → loss → lone rest and victory.');
console.log('PASS 125 cp, two cloth, three doses including two spent, one tally and one milestone. Elapsed game seconds',JSON.stringify(costs));
console.log('Public transfer sequence',JSON.stringify(receipts));
for(const snap of snapshots)console.log('Checkpoint',JSON.stringify(snap));

