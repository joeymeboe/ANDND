// Offline world trips through the production reducer, codecs and pathfinder.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict'),{test}=require('node:test');
const modules=['renderer','navigation','spell-data','spell-practice','characters','party','combat','wolf-rules',
  'wolf-duel','tactics-map','tactics','explore','bell-save','bell-quest','bell-ui'];
const source=modules.map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n;\n');
const symbols='C:Characters,P:Party,M:TacticsMap,T:Tactics,Q:BellQuest,S:BellSave,Bell,encounter';
const program=new vm.Script(source+'\n;({'+symbols+',E:Explore})');
const runtime=(localStorage,script=program)=>script.runInNewContext({localStorage,story:0,hero:{},game:{steps:[]},paused:'',window:{}});
const {C,P,M,T,Q,S,E,encounter}=runtime();
const clone=x=>JSON.parse(JSON.stringify(x)),eq=(a,b)=>assert.deepEqual(clone(a),clone(b));
const act=(action,opts={})=>({kind:'act',aim:{action,...opts}});
const choose=require('./choose-turn.cjs')(T,M,act);
const out=process.env.EXPLORATION_EVIDENCE;
function write(name,obj){
 if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(obj,null,1)+'\n')}
}
function disk(s){
 const files={},getItem=k=>files[k]??null,setItem=(k,v)=>files[k]=v;
 const put=s=>{
   const body=JSON.stringify(s);
   setItem(S.key+'.'+s.revision%2,JSON.stringify({body,sum:S.digest(body)}));
 };
 if(s)put(s);
 return {files,getItem,setItem,put};
}
function init(cls='fighter',seed=1832){
 return E.upgrade(P.upgrade(P.attach(Q.create(null,null,seed),C.create(C.defaults(cls)))));
}
function request(s,kind,fields={}){
 return {kind,run:s.run,revision:s.revision,encounter:s.encounter,...fields};
}
function world(s,kind,fields={}){
 return request(s,'explore',{area:s.world.place,actorId:fields.actorId??'hero',intent:{kind,...fields}});
}
function observation(s){
 const w=s.world;
 return {seed:s.seed,rolls:s.battle?.rolls?.length??s.rolls.length,die:(s.battle?.rolls??s.rolls).at(-1)?.value??null,check:w.checkedBy,place:w.place,clock:w.clock,
  owner:w.tally,positions:w.positions,story:s.story,digest:S.digest(JSON.stringify(s))};
}
class Run{
 constructor(s,record=false){this.s=s;this.record=record;this.trace={initial:clone(s),steps:[]};this.disk=disk(s)}
 do(cmd){
   const before=JSON.stringify(this.s),n=Q.step(this.s,cmd);
   assert.equal(before,JSON.stringify(this.s));
   assert.equal(Q.step(n,cmd),n);
   if(this.record){
     S.save(this.disk,S.load(this.disk),n);
     this.s=S.load(this.disk).state;
     eq(n,this.s);
     this.trace.steps.push({cmd,after:observation(n)});
   }else this.s=n;
   return this;
 }
 send(k,o){return this.do(request(this.s,k,o))}
 start(pair=false){if(pair)this.send('recruit');return this.send('talk').send('accept')}
 raw(k,o){return this.do(world(this.s,k,o))}
 go(k,o){this.raw(k,o);if(this.s.world.walk)this.raw('arrive');return this}
 no(k,o){const before=JSON.stringify(this.s);assert.throws(()=>Q.step(this.s,world(this.s,k,o)));assert.equal(JSON.stringify(this.s),before);return this}
 loot(){
   return this.go('door').go('enter').go('up').go('shutter').go('box').go('loot',{item:'tally'})
    .no('loot',{item:'tally'}).go('loot',{item:'coins'}).no('loot',{item:'coins'}).go('down').go('exit');
 }
 trail(route,choice='safe',actorId='hero'){return this.send('choice').go('trail',{route,choice,actorId})}
 turn(intent=choose(this.s.battle)){return this.send('tactic',{actorId:T.owner(this.s.battle),intent})}
 fight(){
   const old=clone(this.s.world.positions);
   this.go('engage');
   const b=this.s.battle;
   for(const [id,p] of Object.entries(old))eq(p,{q:b.units[id].q,r:b.units[id].r});
   assert.equal(b.rolls.filter(r=>r.kind==='initiative').length,this.s.members.length+1);
   for(let n=0;n<160&&this.s.battle;n++)this.turn();
   return this;
 }
 quiet(){
   const e=encounter(),route=e.find(e.current,e.goal).map(c=>[c.q,c.r]);
   return this.send('battle',{battle:{...this.s.battle,route}}).send('settle',{result:'bypass'}).send('ack');
 }
 report(){return this.send('talk').send('report').send('leave')}
}
function replay(trace){
 const d=disk(trace.initial);
 for(const [index,step] of trace.steps.entries()){
   const x=index%12===0?runtime(d):{Q,S},last=x.S.load(d),s=x.Q.step(last.state,step.cmd);
   const seen=observation(s);
   for(const k in seen)if(JSON.stringify(seen[k])!==JSON.stringify(step.after[k]))return {index,key:k};
   x.S.save(d,last,s);
 }
 return null;
}
function journey(cls,pair,route,wait,seed,record){
 const r=new Run(init(cls,seed),record).start(pair).loot();
 if(wait)r.go('wait',{minutes:30});
 if(pair)r.go('give',{item:'tally'});
 r.trail(route);
 if(route==='quiet')r.quiet();
 else{
   r.fight();
   if(r.s.result!=='victory'||r.s.members.length!==1+Number(pair))return null;
   assert.equal(r.s.story,1);
   assert(!r.s.journal.some(l=>l.includes('boy waved')));
   const positions=r.s.world.positions;
   r.send('ack');eq(r.s.world.positions,positions);
   r.go('tower');
 }
 assert.equal(r.s.story,2);
 const arrival=r.s.world.clock,early=E.view(r.s).cart;
 assert.equal(early,route!=='quiet'&&!wait);
 const owner=r.s.world.tally;
 if(early){
   r.go('buy',{item:'goods'}).go('sell',{item:'goods'});
   r.go('deliver',{actorId:owner}).no('deliver',{actorId:owner});
   assert(!r.s.world.told);r.go('home').go('tell').no('tell');
 }else{
   r.no('buy',{item:'goods'}).go('home').go('deliver',{actorId:owner}).no('deliver',{actorId:owner});
 }
 assert(!r.s.maraKnows);assert.equal(r.s.world.trust,1);
 r.report();
 for(const actorId of [...r.s.members].reverse()){
   const c={actorId,choice:r.s.actors[actorId].cls==='fighter'?'str':undefined};
   r.send('advance',c);assert.throws(()=>Q.step(r.s,request(r.s,'advance',c)));
 }
 r.go('visit').go('home').go('enter').go('up').go('box');
 assert.equal(r.s.journal.filter(t=>t.includes('boy waved')).length,1);
 assert.equal(r.s.journal.filter(t=>t.includes('white stone beside')).length,1);
 assert.equal(r.s.world.coins,false);
 eq(r.s.world.tally,early?'merchant':'mara');
 return {r,summary:{cls,pair,route,wait,seed,arrival,recipient:r.s.world.tally,claims:r.s.milestone.claimed,
   copper:r.s.world.bags.hero.copper,checks:r.s.revision}};
}
test('24 complete journeys, one award per eligible member and exact replay with three independent corruptions',()=>{
 const matrix=[];let sample;
 for(const cls of ['fighter','wizard'])for(const pair of [false,true])for(const route of ['gate','yard','quiet']){
   let seed;
   for(let n=1;n<=60;n++){
     const candidate=(0x6a09e667*n)>>>0;
     if(journey(cls,pair,route,false,candidate,false)){seed=candidate;break}
   }
   assert(seed);
   for(const delay of [0,30]){
     const {r,summary}=journey(cls,pair,route,delay,seed,true);
     matrix.push(summary);
     assert.equal(replay(r.trace),null);
     if(pair&&route==='yard'&&!delay)sample=clone(r.trace);
   }
 }
 assert.equal(matrix.length,24);
 const diverged=[];
 for(const [key,value] of [['die',0],['owner','mara'],['clock',5000]]){
   const bad=clone(sample),index=bad.steps.findIndex(x=>x.after.rolls);
   bad.steps[index].after[key]=key==='die'?bad.steps[index].after.die%20+1:value;
   const delta=replay(bad);eq(delta,{key,index});diverged.push(delta);
 }
 write('journeys',matrix);write('replay',{sample,diverged});
});
test('street bakery entrance validates the destination, resumes or cancels, and enters once',()=>{
 const r=new Run(init(),true).start(true),landing={x:2.70,y:2.22};
 const route={talk:false,bakery:true,path:[landing]},player={...landing,yaw:2};
 const approach=()=>r.send('walk',{player:r.s.player,walk:route});
 const arrive=()=>request(r.s,'walk',{player,walk:null,enterBakery:true});
 for(const bad of [{talk:true},{path:[]},{path:[{x:1,y:1}]},{bakery:1}]){
   assert.throws(()=>Q.step(r.s,request(r.s,'walk',{player:r.s.player,walk:{...route,...bad}})),/Invalid street position/);
 }
 assert.throws(()=>Q.step(r.s,arrive()),/Walk up to the bakery/);
 approach();
 eq(S.load(r.disk).state.walk,route);
 r.send('walk',{player:r.s.player,walk:null});
 assert.equal(r.s.world.place,'lane');
 assert.equal(r.s.world.door,false);
 assert.throws(()=>Q.step(r.s,arrive()),/Walk up to the bakery/);
 approach();
 const cmd=arrive(),{revision,world:{clock},members}=r.s;
 r.do(cmd);
 assert.equal(r.s.revision,revision+1);
 assert.equal(r.s.walk,null);
 assert.equal(r.s.world.place,'bakery');
 assert.equal(r.s.world.door,true);
 assert.equal(r.s.world.clock,clock);
 eq(r.s.members,members);
 assert.equal(Q.step(r.s,cmd),r.s);
 assert.equal(replay(r.trace),null);
});
test('room sockets, hidden floor, stop and resume, door both ways, no duplicate discovery',()=>{
 const snapshots=[];
 for(const pair of [false,true]){
   const r=new Run(init(),true).start(pair).go('enter');
   assert(r.s.world.door);
   let v=E.view(r.s);snapshots.push(v);
   for(const key of ['box','coins','shutter','tally','shop'])assert(!Object.hasOwn(v,key));
   r.no('shutter').no('box').go('door').go('exit');
   assert(r.s.world.door);assert.equal(r.s.world.place,'lane');
   eq(r.s.world.positions.hero,{x:2.7,y:2.22,yaw:r.s.player.yaw});
   r.go('enter').raw('up');
   const pending=clone(r.s);
   assert(pending.world.walk);r.no('up').go('stop');
   assert.equal(r.s.world.place,'bakery');assert.equal(r.s.world.clock,0);
   r.go('up');eq(r.s.world.positions,Q.step(pending,world(pending,'arrive')).world.positions);
   r.go('shutter').go('shutter').go('down').go('exit').go('enter').go('up');
   v=E.view(r.s);assert(v.known&&!v.shutter);snapshots.push(v);
   assert.equal(r.s.world.events.filter(e=>e.what==='landmark').length,1);
   assert.equal(replay(r.trace),null);
   if(pair){const bad=clone(r.s);bad.world.positions.ally=bad.world.positions.hero;assert.throws(()=>S.validate(bad))}
   r.go('down').go('exit').go('door');assert(!r.s.world.door);
 }
 write('floors',snapshots);
});
test('check, crossing costs and exact deadlines, rest and one clock',()=>{
 const logs=[];
 for(const cls of ['fighter','wizard']){
   const a=init(cls),bonus=C.skill(a.actors.hero,'Survival');
   for(const total of [11,12,13]){
     let seed=0;
     while(Math.floor(((Math.imul(seed,1664525)+1013904223)>>>0)*20/4294967296)+1+bonus!==total)seed++;
     const r=new Run(init(cls,seed)).start().no('trail',{route:'gate',choice:'check',actorId:'ally'}).trail('gate','check');
     const w=r.s.world;
     eq([w.checkedBy.total,w.clock],[total,total<12?1200:600]);
     logs.push(w.checkedBy);
     r.go('return').no('trail',{route:'gate',choice:'check'}).trail('gate');
     eq([r.s.world.checkedBy,r.s.world.clock],[w.checkedBy,w.clock+600]);
   }
 }
 for(const k of ['shortRest','longRest','wait']){
   const r=new Run(init()).go('wait',{minutes:5}).start(true).send('waitHere');
   assert.equal(E.view(r.s).remaining,1800);
   if(k==='wait')r.go(k,{minutes:30});else r.send(k);
   assert.equal(E.view(r.s).cart,false);assert.equal(r.s.world.events.filter(e=>e.what==='bell').length,1);
   if(k==='longRest'){
     const t=r.s.world.longAt;
     for(const gap of [-1,0,1]){
       const s=clone(r.s);s.world.clock=t+57600+gap;s.camp.hours=Math.floor(s.world.clock/3600);
       S.validate(s);assert.equal(P.choices(s).includes('longRest'),gap>=0);
       if(gap<0)assert.equal(Q.step(s,request(s,'waitNight')).world.clock,t+57600);
     }
   }
 }
 const q=new Run(init()).start().trail('quiet').quiet();
 assert.equal(q.s.world.clock,q.s.world.deadline);assert(!E.view(q.s).cart);
 q.go('home').report();assert.equal(q.s.world.tally,'box');
 write('crossings',logs);
});
test('single custody through waiting, rejoin, retreat, replacement and one witnessed report',()=>{
 const r=new Run(init(),true).start(true).loot().no('give',{item:'potions'}).go('give',{item:'tally'}).send('waitHere');
 r.no('give',{item:'tally',actorId:'ally'}).no('deliver',{actorId:'ally'}).send('rejoin').go('give',{actorId:'ally',item:'tally'});
 r.trail('gate').go('walk',{actorId:'ally',cell:{q:0,r:-1}}).go('engage');
 const s=r.s,b=s.battle;
 assert.equal(b.active,'hero');assert.equal(b.units.ally.r,-1);
 s.actors.ally.hp=b.units.ally.hp-=10;
 S.validate(s);
 r.turn(act('potion',{target:'ally'}));
 assert.equal(r.s.world.bags.hero.potions,0);assert.equal(r.s.world.bags.ally.potions,1);
 assert.equal(r.s.world.spent,1);assert(r.s.actors.ally.hp>s.actors.ally.hp);
 r.turn(act('withdraw')).send('ack').send('waitHere');
 assert.equal(r.s.world.bags.hero.potions,0);
 r.trail('gate').fight();assert.equal(r.s.result,'victory');
 r.send('ack').go('return');assert.equal(r.s.story,1);
 r.trail('gate').no('engage').go('tower');assert.equal(r.s.story,2);
 assert.equal(r.s.world.tally,'hero');
 r.go('home').go('deliver').report();
 assert.equal(r.s.world.told,true);assert.equal(r.s.world.trust,1);
 eq(r.s.milestone.eligible,['hero']);
 write('custody',r.s.world);
});
test('finite merchant, quote expiry, write faults and absent witnesses',()=>{
 const run=new Run(init(),true).start(true).loot().send('waitHere').trail('gate').fight().send('ack').go('tower');
 run.go('deliver').go('home');assert.equal(run.s.world.told,false);
 const d=run.s.world.events.find(e=>e.what==='merchant');
 eq(d.witnesses,['hero']);eq(d.recipients,['merchant']);
 run.report().go('tell').no('tell').go('visit');
 assert.equal(run.s.world.trust,1);
 const s=clone(run.s);
 s.actors.hero.potions=s.world.bags.hero.potions=0;s.world.spent++;
 S.validate(s);
 const r=new Run(s);
 const buy=world(s,'buy',{item:'potions'}),next=Q.step(s,buy),storage=disk(s),old=S.load(storage);
 assert.throws(()=>S.save({...storage,setItem(){throw Error('full')}},old,next),/full/);
 eq(S.load(storage).state,s);
 const fresh=S.save(storage,old,next);eq(S.save(storage,old,next),fresh);
 storage.files[S.key+'.'+next.revision%2]='bad';assert(S.load(storage).recovered);
 storage.put({...next,version:5});assert.throws(()=>S.load(storage),/newer/);
 storage.files[S.key+'.0']=storage.files[S.key+'.1']='broken';assert.throws(()=>S.load(storage),/Neither/);
 r.do(buy).no('buy',{item:'potions'}).go('buy',{item:'goods'}).no('buy',{item:'goods'}).go('sell',{item:'goods'}).no('sell',{item:'tally'});
 assert.equal(r.s.world.bags.hero.copper,12);assert.equal(r.s.world.shop.copper,113);
 const quote={...world(r.s,'buy',{item:'goods'}),id:'shop-quote'};
 r.go('wait',{minutes:30}).no('buy',{item:'goods'});assert.throws(()=>Q.step(r.s,quote),/out of date/);
 const edge=new Run(clone(s));edge.s.world.clock=edge.s.world.deadline-1;
 assert(E.view(edge.s).cart);edge.go('wait',{minutes:5});assert(!E.view(edge.s).cart);
 for(const corrupt of [w=>w.shop.copper--,w=>w.bags.hero.potions++,w=>w.bags.hero.goods=-1,w=>w.tally='remote',w=>w.shop.goods=.5]){
   const bad=clone(r.s);corrupt(bad.world);assert.throws(()=>S.validate(bad));
 }
 write('merchant',{before:s.world,after:r.s.world});
});
test('fallen tally carrier and recovery hours, post-victory turnback, fresh restart',()=>{
 for(const dead of [false,true]){
   let r;
   for(let seed=1;seed<100;seed++){
     r=new Run(init('wizard',seed*9123)).start(true).loot().go('give',{item:'tally'}).trail('gate').go('engage');
     if(!r.s.battle.pending&&r.s.battle.active==='hero')break;
   }
   const s=r.s,b=s.battle,a=b.units.ally;
   s.enemies.wolf=b.units.wolf.hp=s.foe=1;
   s.actors.ally.hp=a.hp=0;a.prone=true;a.stable=!dead;s.actors.ally.dead=a.dead=dead;
   S.validate(s);r.turn(act('magic-missile',{targets:['wolf'],slot:1}));
   assert.equal(r.s.result,'victory');assert.equal(r.s.world.tally,dead?'hero':'ally');
   assert.equal(r.s.world.clock,606+r.s.camp.hours*3600);
   assert.equal(r.s.camp.hours===0,dead);
   r.send('ack').go('return').send('restart',{confirmed:true,seed:1,draft:C.defaults('wizard')});
   eq([r.s.story,r.s.world.tally,r.s.world.deadline,r.s.world.clock,r.s.version],[0,'box',null,0,4]);
 }
});
test('exact departure on a combat round, reversed formation, reentry and ledger after claim',()=>{
 const r=new Run(init(),true).start(true).trail('gate');
 const spot=(actorId,q,r)=>({actorId,cell:{q,r}});
 r.no('walk',spot('hero',1,-2)).go('walk',spot('hero',0,-1)).go('walk',spot('ally',0,-2)).go('walk',spot('hero',1,-2));
 const swapped=clone(r.s.world.positions);
 r.go('engage');
 eq(swapped,r.s.world.positions);
 assert.equal(r.s.battle.units.hero.q,1);assert.equal(r.s.battle.units.ally.q,0);
 // At the last second before the next charged round, the cart is still there.
 r.s.world.clock=r.s.world.deadline-6;
 S.validate(r.s);assert(E.view(r.s).cart);
 const before=r.s.world.clock;
 while(r.s.world.clock===before)r.turn();
 assert.equal(r.s.world.clock,r.s.world.deadline);
 assert(!E.view(r.s).cart);assert.equal(r.s.world.events.filter(e=>e.what==='bell').length,1);
 while(r.s.battle)r.turn();
 assert.equal(r.s.result,'victory');r.send('ack').go('tower').go('home').report();
 assert.equal(r.s.world.tally,'box');
 r.send('advance',{actorId:'hero',choice:'str'}).go('door').go('enter').go('up').go('box').go('loot',{item:'tally'});
 r.go('down').go('exit').go('deliver').no('deliver');
 eq(r.s.milestone.claimed,['hero']);
 write('boundary',{swapped,events:r.s.world.events,journal:r.s.journal});
});
