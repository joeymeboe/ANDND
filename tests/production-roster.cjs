// Invoke through tests/production-roster.py. Its verified release scripts
// execute in disposable realms with in-memory quest generations only.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const [folder,current]=process.argv.slice(2);
const copy=x=>JSON.parse(JSON.stringify(x)),eq=(x,y)=>a.deepEqual(copy(x),copy(y));
const scripts=new Map();
function start(release=current,slots={}){
  if(!scripts.has(release)){
    const js=fs.readFileSync(path.join(folder,release+'.js'),'utf8');
    const names='Characters Party Tactics Explore PlayerContent PartyLedger Bell BellQuest BellSave'.split(' ');
    scripts.set(release,new vm.Script(js+'\n;({'+names.map(n=>n+':typeof '+n+'==="undefined"?null:'+n).join(',')+'})',
      {filename:'writer-'+release+'.js'}));
  }
  let writes=0,mode=null;
  const disk={
    getItem:k=>slots[k]??null,
    setItem(k,v){
      if(mode==='before')throw Error('Refused write.');
      slots[k]=v;writes++;
      if(mode==='after')throw Error('Lost acknowledgement.');
    }
  };
  const {Bell:B,BellSave:S,BellQuest:Q,Party:P,Characters:C,Tactics:T,Explore:E,PlayerContent:Pack,PartyLedger:L}=
    scripts.get(release).runInNewContext({localStorage:disk,window:{},game:{steps:[]},story:0,
      hero:{},TextEncoder,paused:'',panel(){},button(){return ''},el:()=>({remove(){}})});
  const boot=()=>{
    const prior=copy(slots),n=writes;
    B.boot();
    a.ok(!B.failed,'Cannot open '+release);
    a.equal(writes,n);eq(slots,prior);
    return B.state;
  };
  function send(kind,fields={}){
    a.equal(B.send(kind,fields),true,release+' '+kind);
    a.ok(!B.failed);
    return B.state;
  }
  return {release,slots,disk,S,Q,P,C,T,E,Pack,L,B,boot,send,
    set fault(v){mode=v},get writes(){return writes},get state(){return B.state}};
}
function reopen(x){
  const next=start(current,copy(x.slots));
  next.boot();
  return next;
}
function summary(x){
  const s=x.state;
  return [s,x.Q.choices(s),s.battle?.tactical?x.T.owner(s.battle):null];
}
let checks=0;
function interrupt(x,kind,fields={}){
  // Compare the original uninterrupted writer with independent writers
  // stopped on either side of its durable save. Use the same envelope as Bell.
  const old=x.state,previous=x.S.load(x.disk),before=copy(x.slots);
  const {run,revision}=old,req={run,revision,id:run+':'+revision,...fields};
  const cmd={kind,...req};
  const stale=reopen(x),refused=reopen(x),unknown=reopen(x);
  for(const y of [stale,refused,unknown])eq(summary(y),summary(x));
  refused.fault='before';
  a.equal(refused.B.send(kind,fields),false);
  a.ok(refused.B.failed);eq(refused.slots,before);
  const retried=reopen(refused);
  eq(summary(retried),summary(x));
  const result=x.send(kind,fields);
  a.equal(result.revision,revision+1);
  a.equal(x.slots[x.S.key+'.'+revision%2],before[x.S.key+'.'+revision%2]);
  retried.send(kind,fields);
  eq(retried.slots,x.slots);
  unknown.fault='after';
  a.equal(unknown.B.send(kind,fields),false);
  a.ok(unknown.B.failed);eq(unknown.slots,x.slots);
  const y=reopen(unknown);
  eq(summary(y),summary(x));
  const prior=y.writes;
  y.send(kind,req);
  a.equal(y.writes,prior);
  eq(y.slots,x.slots);
  a.equal(y.Q.step(y.state,cmd),y.state);
  a.throws(()=>y.Q.step(y.state,{...cmd,changed:true}),/reused/);
  a.throws(()=>y.Q.step(y.state,{...cmd,id:'obsolete'}),/out of date/);
  // The old generation cannot overwrite the other writer's settlement.
  a.throws(()=>stale.S.save(x.disk,previous,stale.state),/changed/);
  eq(y.slots,x.slots);
  a.equal(result.receipts.filter(r=>r.run===run&&r.id===req.id).length,1);
  checks++;
  return result;
}
const ordinary=(x,cls,seed,wound=null)=>{
  const {C,P,E,Q,S}=x;
  let s=Q.create(null,null,seed);
  if(C)s=P.attach(s,C.create(C.defaults(cls)));
  if(x.T)s=P.upgrade(s);
  if(E)s=E.upgrade(s);
  if(wound!==null)s.hp=s.actors.hero.hp=wound;
  S.save(x.disk,null,s);x.boot();
  return x;
};
const world=(x,kind,args={})=>({area:x.state.world.place,actorId:args.actorId??'hero',
  encounter:x.state.encounter,intent:{kind,...args}});
const aim={actorId:'ally',intent:{kind:'aim',aim:{action:'magic-missile',slot:1,targets:['wolf']}}};
const confirm={actorId:'ally',intent:{kind:'confirm'}};
// Creation uses the actual draft and campaign contracts. A cold restart
// rebuilds from decisions alone, with no writes to a live application.
function creation(){
  const x=start(),{C,Pack,L}=x;
  const pack=Pack.read(fs.readFileSync(path.resolve(__dirname,'../examples/lantern-player.json'),'utf8'));
  const draft={...C.defaults('fighter'),kit:'great',custom:Pack.select(pack,'fighter',
    {class:'marshal',race:'reedfolk',subrace:'reedhill',item:'mantle'})};
  L.saveDraft(draft,pack,false,x.disk);
  const original=copy(x.slots);
  function candidate(y){
    const {draft,pack}=y.L.loadDraft(y.disk);
    const spec={id:'bell',revision:1,classes:['fighter','wizard'],capacity:2,level:5,packs:[y.L.pin(pack)]};
    const hero=y.L.actor(spec,draft,pack);
    return y.E.upgrade(y.P.upgrade(y.P.attach(y.Q.create(null,null,3),hero)));
  }
  const state=candidate(x);
  x.S.save(x.disk,null,state);x.boot();
  for(const fault of ['before','after']){
    const y=start(current,copy(original));y.fault=fault;
    a.throws(()=>y.S.save(y.disk,null,candidate(y)),/Refused|Lost/);
    const fresh=start(current,copy(y.slots));
    a.equal(fresh.S.load(fresh.disk)===null,fault==='before');
    fresh.S.save(fresh.disk,null,candidate(fresh));fresh.boot();
    a.equal(fresh.writes,fault==='before'?1:0);
    eq(fresh.slots,x.slots);eq(summary(fresh),summary(x));
    a.throws(()=>fresh.S.save(fresh.disk,null,{...state,seed:77}),/changed/);
    a.equal(fresh.slots[L.key],original[L.key]);
  }
  a.equal(x.C.profile(x.state.actors.hero).speed,7);
  console.log('PASS current creation from saved Lantern fighter draft, denied and unacknowledged writes, stale creator and one durable hero.');
  return x;
}
const live=creation();
const companion=live.P.companionDraft(live.state);
companion.kit='wand';companion.background='Scholar';
const joined=interrupt(live,'recruit',{draft:companion});
a.equal(joined.journal.filter(t=>t.includes('joined me')).length,1);
a.equal(joined.actors.ally.kit,'wand');
a.throws(()=>live.Q.step(joined,{kind:'recruit'}));
const alone=interrupt(live,'waitHere');
eq(alone.members,['hero']);
a.ok(alone.world.waiting);eq(alone.actors,joined.actors);
// The other fork keeps Nell in town. The stale selected companion cannot
// answer the check, join initiative or pay for the hero's turn.
const solo=reopen(live);
solo.send('talk');
a.throws(()=>solo.Q.step(solo.state,{kind:'insight',actorId:'ally'}),/active party/);
const reading=interrupt(solo,'insight',{actorId:'hero'});
a.equal(reading.insight.actorId,'hero');
solo.send('accept');solo.send('choice');
solo.send('explore',world(solo,'trail',{route:'gate',choice:'safe'}));
solo.send('explore',world(solo,'engage'));
eq(Object.keys(solo.state.battle.units),['hero','wolf']);
if(solo.T.owner(solo.state.battle)==='wolf')solo.send('tactic',{actorId:'wolf',intent:{kind:'auto'}});
a.equal(solo.T.owner(solo.state.battle),'hero');
const guarded=interrupt(solo,'tactic',{actorId:'hero',intent:{kind:'act',aim:{action:'dodge'}}});
a.equal(guarded.battle.units.hero.action,false);
eq(guarded.actors.ally,joined.actors.ally);eq(guarded.world.bags.ally,joined.world.bags.ally);
console.log('PASS separate solo branch after departure. A waiting companion had no check, no turn, no lost gear and no spent resources.');
const back=interrupt(live,'rejoin');
eq(back.members,['hero','ally']);eq(back.actors,joined.actors);eq(back.world.bags,joined.world.bags);
live.send('talk');
const checked=interrupt(live,'insight',{actorId:'ally'});
a.equal(checked.insight.actorId,'ally');
a.equal(checked.insight.total,checked.insight.die+live.C.skill(back.actors.ally,'Insight'));
live.send('accept');live.send('choice');
live.send('explore',world(live,'trail',{route:'gate',choice:'safe'}));
const clock=live.state.world.clock,formation=copy(live.state.world.positions);
const route=interrupt(live,'explore',world(live,'walk',{actorId:'ally',cell:{q:0,r:-1}}));
a.equal(route.world.walk.actorId,'ally');
const ready=interrupt(live,'explore',world(live,'arrive',{actorId:'ally'}));
a.equal(ready.receipts.at(-1).actorId,'ally');a.equal(ready.world.clock,clock);
eq(ready.world.positions,{hero:formation.hero,ally:{q:0,r:-1}});
const fight=interrupt(live,'explore',world(live,'engage'));
a.equal(live.T.owner(fight.battle),'ally');
a.equal(fight.battle.units.ally.r,-1);
const preview=interrupt(live,'tactic',aim);
eq(preview.actors,back.actors);
a.throws(()=>live.Q.step(preview,{kind:'tactic',...confirm,actorId:'hero'}),/turn/);
const spent=interrupt(live,'tactic',confirm);
eq(spent.actors.hero,back.actors.hero);eq(spent.actors.ally.slots,[3,3,2]);
a.equal(spent.book.counts['magic-missile'],1);
a.equal(spent.world.clock,clock);
a.ok(spent.foe<fight.foe);
const broken=start(current,copy(live.slots));
broken.slots[broken.S.key+'.'+spent.revision%2]='truncated';
a.ok(broken.S.load(broken.disk).recovered);
eq(broken.boot(),preview);
broken.send('tactic',confirm);
eq(summary(broken),summary(live));eq(broken.slots,live.slots);
console.log('PASS current recruitment, departure, rejoin, ally check, formation and encounter. Preview was free. Confirmation spent one level 1 slot. Recovery from a torn confirmation matched the original.',JSON.stringify({
  actor:preview.battle.active,slotsBefore:preview.actors.ally.slots,slotsAfter:spent.actors.ally.slots,
  clockBefore:clock,clockAfter:spent.world.clock,foe:spent.foe,revision:spent.revision}));
// Seed each older writer through the original executable in the APK. Only
// current writers read the detached copies. The original bytes stay intact.
function migrated(old){
  const before=copy(old.slots),x=reopen(old);
  eq(summary(reopen(old)),summary(x));
  for(const key of ['run','revision','story','encounter','seed','journal','receipts','book','hp'])
    eq(x.state[key],old.state[key]);
  eq(old.slots,before);
  return x;
}
// This writer predates Bell.send as a public method.
const old8=ordinary(start('0.8'),null,34);
old8.S.save(old8.disk,old8.S.load(old8.disk),old8.Q.step(old8.state,{kind:'talk'}));
old8.boot();
const legacy=migrated(old8);
a.ok(legacy.state.actors.hero.legacy);
eq(legacy.state.actors.hero.slots,old8.state.book.slots);
interrupt(legacy,'accept');interrupt(legacy,'recruit');
a.equal(legacy.state.actors.hero.hp,old8.state.hp);
console.log('PASS 0.8 wizard retains saved resources and quest before acceptance and one new recruit.');
const old9=ordinary(start('0.9'),'fighter',17,17);
old9.send('recruit');old9.send('equip',{actorId:'ally',kit:'wand'});old9.send('waitHere');
const earlier=migrated(old9);
eq(earlier.state.members,['hero']);
const reunited=interrupt(earlier,'rejoin');
for(const id of reunited.members){
  const {dead,potions,...actor}=reunited.actors[id];
  eq(actor,old9.state.actors[id]);a.equal(potions,1);a.equal(dead,false);
}
a.equal(reunited.actors.hero.hp,17);
console.log('PASS 0.9 injured fighter retains 17 HP. Waiting companion retains equipment and identity. One potion granted per actor on conversion, none on rejoin.');
const old10=ordinary(start('0.10'),'wizard',2);
for(const kind of ['recruit','talk','accept','choice'])old10.send(kind);
old10.send('engage',{map:'yard'});
old10.send('tactic',{actorId:'ally',intent:{kind:'aim',aim:{action:'move',cell:{q:-1,r:1}}}});
const turn=migrated(old10);
eq(turn.state,old10.state);
const moved=interrupt(turn,'tactic',confirm);
eq(moved,old10.send('tactic',confirm));
a.ok(moved.battle.units.ally.move<turn.state.battle.units.ally.profile.speed*5);
console.log('PASS 0.10 pending companion movement, confirmation, dice, turn ID and movement cost equal the archived result.');
const old16=ordinary(start('0.16'),'fighter',3);
old16.send('recruit');old16.send('waitHere');
const waiting=migrated(old16);
eq(waiting.state.actors,old16.state.actors);
eq(waiting.state.world.bags,old16.state.world.bags);
const resumed=interrupt(waiting,'rejoin');
eq(resumed.world.bags,old16.state.world.bags);
a.equal(resumed.invitation,'joined');
console.log('PASS 0.16 waiting party keeps separate bags across a current rejoin.');
if(current==='candidate'){
  for(const version of ['0.23','0.24']){
    const release=start(version),{S,E,P,Q,C}=release;
    const s=E.upgrade(P.upgrade(P.attach(Q.create({story:3},null,9),C.create(C.defaults('wizard')))));
    S.save(release.disk,null,s);release.boot();
    release.send('advance',{actorId:'hero'});
    const patrol=migrated(release);
    eq(patrol.state,release.state);
    interrupt(patrol,'explore',world(patrol,'patrol'));
    interrupt(patrol,'explore',world(patrol,'engage'));
    const attack={actorId:'hero',intent:{kind:'act',aim:{action:'scorching-ray',slot:3,targets:['wolf']}}};
    const paid=interrupt(patrol,'tactic',attack);
    a.equal(paid.actors.hero.slots[2],2);
    a.ok(paid.world.patrol.hp>0&&paid.world.patrol.hp<37);
    interrupt(patrol,'tactic',{actorId:'hero',intent:{kind:'act',aim:{action:'withdraw'}}});
    patrol.send('ack');patrol.send('longRest');
    const next=interrupt(patrol,'explore',world(patrol,'patrol'));
    eq(next.world.patrol,paid.world.patrol);
    eq(next.milestone,release.state.milestone);
    a.equal(next.actors.hero.slots[2],3);
    console.log('PASS '+version+' milestone save retained. First patrol, spell, withdrawal, rest and return preserved one grant and opponent HP.');
  }
}
console.log('PASS '+checks+' quest boundaries. Each checked refusal, lost acknowledgement, cold read, duplicate, changed payload, stale command, stale writer and uninterrupted equality.');
