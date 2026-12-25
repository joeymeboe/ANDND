// Real Bell Lane transitions with synthetic actors and isolated storage.
// Optional independent-class check reads only the requested local file and
// reports no private definitions or player data.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const src=['renderer','navigation','spell-data','spell-practice','dm-rules','player-content','characters','party-ledger','party','combat',
 'wolf-rules','wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','area']
 .map(n=>fs.readFileSync(path.join(root,'game',n+'.js'),'utf8')).join('\n;\n');
const realm=new vm.Script(src+'\n;({C:Characters,L:PartyLedger,P:Party,Pack:PlayerContent,S:BellSave,Q:BellQuest,E:Explore,T:Tactics,M:TacticsMap})');
const fresh=()=>realm.runInNewContext({TextEncoder});
const {C,L,P,Pack,S,Q,E,T,M}=fresh();
const clone=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>a.deepEqual(clone(x),clone(y));
const storage=()=>{const m=new Map();return {getItem:key=>m.get(key)??null,setItem:(key,value)=>m.set(key,value)}};
const config={id:'bell',revision:1,level:5,classes:['wizard','fighter'],capacity:2,packs:[]};
const initial=(d=C.defaults(),story=0)=>E.upgrade(P.upgrade(P.attach(Q.create({story},null,1832),C.create(d))));
function run(start){
 const disk=storage();
 const body=JSON.stringify(S.validate(start));
 disk.setItem(S.key+'.'+start.revision%2,JSON.stringify({body,sum:S.digest(body)}));
 let frame=S.load(disk),s=frame.state;
 function send(kind,fields={}){
   const before=clone(s),cmd={run:s.run,revision:s.revision,kind,...fields};
   const n=Q.step(s,cmd);
   eq(before,s);
   S.save(disk,frame,n);
   frame=S.load(disk);s=frame.state;eq(n,s);a.equal(Q.step(s,cmd),s);
 }
 function go(kind,fields={}){
   send('explore',{actorId:fields.actorId??'hero',area:s.world.place,intent:{kind,...fields}});
   if(s.world.walk)go('arrive');
 }
 return {get s(){return s},go,send};
}
const config1={...config,id:'intro',level:1,capacity:1};
for(const invalid of [{classes:['fighter','fighter']},{level:4},{capacity:0},{level:1,classes:['pugilist']},{packs:[{id:'unknown'}]}])
 a.throws(()=>L.campaign({...config,...invalid}));
for(const cls of config.classes)eq(L.actor(config1,{cls}),C.intro(cls));
a.throws(()=>L.actor(config1,{cls:'fighter'},null,'ally'));
a.throws(()=>L.actor(config1,{cls:'wizard',hp:99}));
const draft=C.defaults('fighter'),disk=storage();
L.saveDraft(draft,null,false,disk);
eq(fresh().L.loadDraft(disk).draft,draft);
a.throws(()=>L.saveDraft(C.defaults(),null,false,disk));
a.equal(disk.getItem(S.key+'.0'),null);
const pack=Pack.read(fs.readFileSync(path.join(root,'examples/lantern-player.json'),'utf8'));
const chooses=Object.fromEntries(pack.options.map(o=>[o.kind,o.id]));
const caster={...C.defaults(),custom:Pack.select(pack,'wizard',{...chooses,class:'keeper'}),skills:['Investigation','History']};
a.throws(()=>L.actor(config,caster,pack));
const withOptions={...config,packs:[L.pin(pack)]};
const hero=L.actor(withOptions,caster,pack);
a.equal(hero.hp,37);
for(const cls of ['fighter','wizard']){
 const owner=C.create(C.defaults(cls));
 for(const kit of Object.keys(C.options(cls).kits)){
   const worn=C.equip(owner,kit),items=L.worn(worn);
   eq(items.filter(i=>i.worn).map(i=>i.id),worn.inventory.filter(i=>i.equipped).map(i=>i.id));
   a.equal(items.filter(i=>i.bound).length,cls==='wizard'?2:0);
 }
}
a(L.worn(hero).some(i=>i.type==='custom'&&i.worn));
a.throws(()=>L.actor(withOptions,caster,{...pack,revision:pack.revision+1}));
a.throws(()=>L.actor(withOptions,{...caster,hp:50},pack));
L.saveDraft(caster,pack,true,disk);
const loaded=fresh().L.loadDraft(disk);
eq(L.actor(withOptions,loaded.draft,loaded.pack),hero);
const stale=JSON.parse(disk.getItem(L.key));stale.body.draft.name='Changed';
disk.setItem(L.key,JSON.stringify(stale));a.throws(()=>L.loadDraft(disk));
console.log('PASS 01.1 campaigns at levels 1 and 5, disallowed builds, 8 custom choices, revision pins, stale drafts and isolated recovery.');
const r=run(initial(draft)),d=P.companionDraft(r.s);
d.kit='wand';d.background='Scholar';d.scores=C.options('wizard').scores[1];
a.throws(()=>r.send('recruit',{draft:{...d,skills:['History','Insight']}}));
a.throws(()=>r.send('recruit',{draft:{...d,cls:'fighter'}}));
r.send('recruit',{draft:d});
a.throws(()=>r.send('recruit'));
const ally=r.s.actors.ally;
eq([ally.hp,C.profile(ally).spellAttack,ally.kit],[37,7,'wand']);
r.send('waitHere');a.throws(()=>r.go('give',{item:'copper',count:3}));r.send('rejoin');eq(r.s.actors.ally,ally);
a.equal(E.copper({gp:1,sp:2,cp:5}),125);a.equal(E.copper({pp:1,ep:2}),1100);
for(const x of [{cp:.2},{gp:-1},{ep:Infinity},{cp:1,sp:Number.MAX_SAFE_INTEGER},{token:1}])a.throws(()=>E.copper(x));
for(const count of [0,-1,3.1,'1',51,Number.MAX_SAFE_INTEGER])a.throws(()=>r.go('give',{item:'copper',count}));
r.go('give',{item:'copper',count:11});
eq([r.s.world.bags.hero.copper,r.s.world.bags.ally.copper],[39,11]);
r.go('enter');r.go('up');r.go('box');
r.go('store',{item:'copper',count:9});r.go('store',{item:'potions'});
r.go('store',{actorId:'ally',item:'potions'});
a.throws(()=>r.go('retrieve',{item:'potions',count:2}));
r.go('loot',{item:'tally'});a.throws(()=>r.go('store',{item:'tally'}));
r.go('loot',{item:'coins'});r.go('down');
a.equal(E.view(r.s).stash,undefined);a.throws(()=>r.go('retrieve',{item:'copper'}));
r.go('up');r.go('box');
eq(E.view(r.s).stash,{copper:9,goods:0,potions:2});
r.go('retrieve',{actorId:'ally',item:'copper',count:9});r.go('retrieve',{actorId:'ally',item:'potions'});
a.throws(()=>r.go('retrieve',{actorId:'ally',item:'potions'}));r.go('retrieve',{item:'potions'});
const corrupt=clone(r.s);corrupt.world.stash.copper=1;a.throws(()=>S.validate(corrupt));
eq([r.s.world.bags.hero.copper,r.s.world.bags.ally.copper],[55,20]);
r.go('down');r.go('exit');r.send('talk');r.send('insight',{actorId:'ally'});r.send('accept');
a.equal(r.s.insight.actorId,'ally');
console.log('PASS 01.2 and 04.1 customized companion, wait/rejoin, selected check, exact mixed money, split transfers, storage return and duplicate prevention.');
const injured=clone(r.s);injured.actors.ally.hp=20;
const use=run(injured),seed=use.s.seed;
a.throws(()=>use.go('drink',{item:'potions'}));
a.equal(use.s.seed,seed);
use.go('drink',{actorId:'ally',item:'potions'});
const event=use.s.world.events.at(-1);
a.equal(event.dice.length,2);a(event.dice.every(n=>n>=1&&n<=4));
a.equal(use.s.actors.ally.hp,22+event.dice[0]+event.dice[1]);
a.equal(use.s.world.spent,1);a.equal(use.s.actors.hero.potions,1);
a.throws(()=>use.go('drink',{actorId:'ally',item:'potions'}));
const solo=clone(injured);solo.actors.hero.hp=solo.hp=43;
const capped=run(solo);capped.go('drink',{item:'potions'});
a.equal(capped.s.hp,44);a.equal(capped.s.world.events.at(-1).healed,1);
console.log('PASS 04.2 potions debit the selected owner once. 2d4 + 2 capped healing, full health and empty bag rejections.');
r.send('choice');r.go('trail',{route:'gate',choice:'safe'});r.go('engage');
const choose=require('./choose-turn.cjs')(T,M,(action,fields={})=>({kind:'act',aim:{action,...fields}}));
const acted=new Set();
for(let i=0;r.s.battle&&i<100;i++){
 const actorId=T.owner(r.s.battle),intent=choose(r.s.battle);
 if(intent.kind==='act')acted.add(actorId);
 r.send('tactic',{actorId,intent});
}
a(acted.has('hero')&&acted.has('ally'));a.equal(r.s.result,'victory');
r.send('ack');r.go('tower');r.go('deliver');
a.throws(()=>r.go('deliver'));a.equal(r.s.world.events.filter(e=>e.what==='merchant').length,1);
const q=E.quote(r.s,{kind:'buy',item:'goods',count:2});
eq([q.max,q.count,q.price],[2,2,50]);
const outdated={run:r.s.run,revision:r.s.revision,kind:'explore',actorId:'hero',area:'tower',intent:{kind:'buy',item:'goods',count:2},id:'old-quote'};
r.go('buy',{item:'goods',count:2});
a.throws(()=>Q.step(r.s,outdated));a.throws(()=>r.go('buy',{item:'goods'}));
r.go('give',{item:'goods',count:1});
r.go('sell',{actorId:'ally',item:'goods'});
a.equal(r.s.world.bags.ally.copper,32);
eq([r.s.world.bags.hero.copper,r.s.world.bags.hero.goods,r.s.world.shop.goods,r.s.world.shop.copper],[5,1,1,88]);
r.go('wait',{minutes:30});a.throws(()=>r.go('sell',{item:'goods'}));
r.go('home');r.go('tell');r.send('talk');r.send('report');r.send('leave');
console.log('PASS 01.2 and 04.2–3 both actors in battle, unique delivery, trade 2 cloth for 50 cp, give 1, sell 1 for 12 cp, stale quote and departed shop denied.');
const leveled=run(clone(r.s));
for(const [actorId,choice] of [['hero','con'],['ally',undefined]]){
 const n=P.levelPlan(leveled.s,actorId,choice);
 leveled.send('advance',{actorId,choice});eq(leveled.s.actors[actorId],n.after);
 a.throws(()=>leveled.send('advance',{actorId,choice}));
}
const otherOrder=run(clone(r.s));otherOrder.send('advance',{actorId:'ally'});otherOrder.send('advance',{actorId:'hero',choice:'con'});
eq(otherOrder.s.actors,leveled.s.actors);
r.send('waitHere');
const before=clone(r.s),plan=P.restPlan(r.s,'shortRest');
a.equal(plan.roster.length,1);eq(r.s,before);
r.send('shortRest');if(r.s.camp.healing)r.send('endRest');eq(r.s.actors.ally,before.actors.ally);
r.send('rejoin');
const night=P.restPlan(r.s,'longRest');
r.send('longRest');
eq(r.s.world.clock,night.end);for(const {id,after} of night.roster)eq(r.s.actors[id],after);
a.throws(()=>r.send('longRest'));r.send('waitNight');r.send('longRest');
a.equal(r.s.world.clock,night.end+86400);
console.log('PASS 05.1–2 rest previews, waiting actor exclusion, exact long-rest cooldown, milestone replay, claim order, spent resource carryover.');
const interrupted=P.restPlan(injured,'longRest',{}, {at:injured.world.clock+1800,id:'visitor'});
a.equal(interrupted.seconds,1800);a.equal(interrupted.interruptedBy,'visitor');
for(const x of interrupted.roster)eq(x.before,x.after);
a.throws(()=>P.restPlan(injured,'shortRest',{}, {at:injured.world.clock+3600,id:'late'}));
const defs={seal:{slots:['neck'],classes:['wizard'],bind:true,charges:1,renewal:'dawn',effect:'restore'}};
const wearer=C.create(C.defaults()),fallen={...C.create(draft,'ally'),dead:true,hp:0};
const items=['a','b','c','d'].map(id=>({id,type:'seal',owner:'hero',worn:false,bound:false,charges:1}));
const empty=L.gear(defs,{revision:0,items});
eq(L.gear(defs,clone(empty)),empty);
a.throws(()=>L.gear(defs,{revision:0,items:[items[0],items[0]]}));
a.throws(()=>L.gear(defs,{revision:0,items:[{...items[0],type:'unknown'}]}));
const step=(state,kind,id)=>L.gearStep(defs,state,wearer,{kind,revision:state.revision,...(id?{id}:{})});
a.throws(()=>L.gearStep(defs,empty,C.create(draft),{kind:'wear',revision:0,id:'a'}));
const equipped=step(empty,'wear','a').state;
a.throws(()=>step(equipped,'wear','b'));a.throws(()=>step(equipped,'use','a'));
const bound=step(equipped,'bind','a');
a.equal(bound.costSeconds,3600);a.equal(bound.state.items[0].bound,true);
a.throws(()=>step(step(step(bound.state,'bind','b').state,'bind','c').state,'bind','d'));
const service={effect:'restore',restoreHP:1,validThrough:120};
const serve=(state,request={})=>L.recover(defs,state,wearer,fallen,service,{id:'a',revision:state.revision,now:120,willing:true,...request});
for(const request of [{now:121},{willing:false},{revision:1}])a.throws(()=>serve(bound.state,request));
a.equal(bound.state.items[0].charges,1);
const restored=serve(bound.state);
eq(restored.recipient,{...fallen,hp:1,dead:false});
a.equal(restored.state.items[0].charges,0);
a.throws(()=>serve(restored.state));a.throws(()=>serve(restored.state,{revision:2}));
const rested=step(restored.state,'longRest').state;
a.equal(rested.items[0].charges,0);
const dawn=step(rested,'dawn').state;
a.equal(dawn.items[0].charges,1);
a.throws(()=>step(step(dawn,'unbind','a').state,'use','a'));
const accounts={
 hero:{kind:'actor',copper:50,capacity:2},
 market:{kind:'merchant',copper:25,capacity:4,buy:{seal:12},sell:{seal:25}},
 floor:{kind:'ground',copper:0,capacity:2},
 closed:{kind:'container',copper:0,capacity:0}
};
const single={revision:0,items:[{...items[0],owner:'market'}]};
const transfer=(state,wallets,from,to)=>L.transfer(defs,state,wallets,{revision:state.revision,id:'a',from,to});
const sale=transfer(single,accounts,'market','hero');
eq([sale.accounts.hero.copper,sale.accounts.market.copper,sale.receipt.price],[25,50,25]);
a.throws(()=>transfer(sale.state,sale.accounts,'hero','closed'));
a.throws(()=>transfer(sale.state,sale.accounts,'hero','absent'));
const dropped=transfer(sale.state,sale.accounts,'hero','floor');
const picked=transfer(dropped.state,dropped.accounts,'floor','hero');
const ready=step(step(picked.state,'wear','a').state,'bind','a');
a.throws(()=>transfer(ready.state,picked.accounts,'hero','market'));
const spent=step(ready.state,'use','a');
const release=step(step(spent.state,'remove','a').state,'unbind','a');
const returned=transfer(release.state,picked.accounts,'hero','market');
eq([returned.accounts.hero.copper,returned.accounts.market.copper,returned.state.items[0].charges],[37,38,0]);
console.log('PASS 04 merchant purchase, ground transfer, capacity denial, equip, attune, spend, release and sell. One item, 75 cp and consumed charge preserved.');
console.log('PASS 04 and 05 adapters for slot conflicts, class and attunement limits, interrupted camp, timed consensual revival, duplicate debit denial and dawn renewal.');
// Level 1 wizard on one HP. Eight damage leaves seven past zero, nine
// reaches the instant-death threshold. Force only initiative and RNG input.
const novice=C.intro('wizard');novice.hp=1;
const b=T.create({seed:1,actors:{hero:novice},members:['hero']},'gate');
b.active='wolf';b.order=['wolf','hero'];b.units.hero.reaction=false;
Object.assign(b.units.wolf,{q:0,r:-1,move:50});
const hits=new Map();
for(let i=0;i<300&&hits.size<2;i++){
 const tested={...b,seed:(i*12345671)>>>0};
 const struck=T.step(tested,'wolf',{kind:'auto'}),tape=struck.rolls.slice(b.rolls.length);
 const total=tape.filter(x=>x.kind==='bite').reduce((sum,x)=>sum+x.value,3);
 if(![8,9].includes(total))continue;
 eq(fresh().T.step(clone(tested),'wolf',{kind:'auto'},clone(tape)),struck);
 hits.set(total,struck);
}
a.equal(hits.size,2);
eq([hits.get(8).units.hero.hp,hits.get(8).units.hero.dead,hits.get(8).result],[0,false,null]);
eq(T.actions(hits.get(8)),[]);
eq([hits.get(9).units.hero.dead,hits.get(9).result],[true,'defeat']);
const save=hits.get(8),next=T.step(save,'hero',{kind:'auto'});
eq(fresh().T.step(clone(save),'hero',{kind:'auto'}),next);
console.log('PASS 05.3 one HP of eight, 8 damage gives pending death save, 9 causes immediate defeat. Cold copies reproduce both hits and next decision.');
if(process.env.PARTY_CLASS_FILE){
 const bundle=Pack.read(fs.readFileSync(process.env.PARTY_CLASS_FILE,'utf8')),build=C.defaults('pugilist',bundle);
 const card=storage();L.saveDraft(build,bundle,false,card);
 const selected=fresh().L.loadDraft(card),p=initial(selected.draft,1);
 a.equal(P.companion(p).cls,'wizard');
 const actor=p.actors.hero;actor.moxie=0;actor.bloodied=0;actor.tempHp=3;actor.deep=10;
 L.worn(actor);
 const x=run(p);
 x.go('wait',{minutes:5});eq([x.s.actors.hero.deep,x.s.actors.hero.fatigue],[0,1]);
 x.send('talk');x.send('insight',{actorId:'hero'});a.equal(x.s.insight.die,Math.min(...x.s.insight.disadvantage));
 x.send('leave');x.send('shortRest');
 let current=x.s.actors.hero;
 eq([current.moxie,current.bloodied,current.tempHp,current.fatigue],[C.profile(current).maxMoxie,1,3,1]);
 x.send('longRest');current=x.s.actors.hero;
 eq([current.tempHp,current.fatigue],[0,0]);
 const y=run(initial(selected.draft,3));
 y.send('advance',{actorId:'hero'});a.equal(y.s.actors.hero.level,6);
 console.log('PASS independent class draft, companion, elapsed duration, exhaustion disadvantage, short and long rest, level 6.');
}
