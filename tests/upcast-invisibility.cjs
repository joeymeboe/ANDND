'use strict';
// Exercise both encounter adapters on disposable state. Runtime validation,
// save recovery and damage rolls follow normal game code.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const doc=require('../campaign/square.json');
const files=['renderer','navigation','spell-data','spell-practice','characters','party','combat','wolf-rules','wolf-duel',
 'tactics-map','tactics','square-map','square','bell-quest','bell-save'];
const program=new vm.Script(files.map(n=>fs.readFileSync(path.join(__dirname,'../game',n+'.js'),'utf8')).join('\n;\n')+
 '\n;({C:Characters,P:Party,T:Tactics,Q:BellQuest,S:BellSave,Square})');
const fresh=()=>program.runInNewContext({});
const {C,P,T,Q,S,Square}=fresh(),copy=o=>JSON.parse(JSON.stringify(o)),eq=(x,y)=>assert.deepEqual(copy(x),copy(y));
const up={action:'invisibility',slot:3},both={...up,targets:['hero','ally']};
const act=aim=>({kind:'act',aim});
const ask=(s,kind,fields={})=>Q.step(s,{run:s.run,revision:s.revision,kind,...fields});
const send=(s,intent)=>ask(s,'tactic',{actorId:T.owner(s.battle),intent});
function open(){
 for(let seed=1832;seed<5000;seed+=7){
   const s=P.upgrade(P.attach(Q.create({story:1},null,seed),C.create(C.defaults())));
   const opening=ask(ask(ask(s,'recruit'),'choice'),'engage',{map:'gate'});
   if(opening.battle.active==='hero'&&!opening.battle.pending)return {seed,opening};
 }
 throw Error('No eligible sample');
}
const {seed,opening}=open(),start=copy(opening),base=opening.battle;
for(const aim of [{...both,slot:2},{...both,action:'fly'},{...both,target:'hero'},{...up,targets:[]},
 {...up,targets:['hero','hero']},{...up,targets:['hero','wolf']},{...up,targets:['hero','ally','hero']},
 {...up,targets:['hero',['ally']]},{...up,targets:null}]){
 assert.throws(()=>send(opening,act(aim)));
 assert.throws(()=>send(opening,{kind:'aim',aim}));
}
for(const blocked of [{q:2,r:0},{dead:true,hp:0}]){
 const b=copy(base);Object.assign(b.units.ally,blocked);
 assert(T.preview(b,both).reason);assert.throws(()=>T.step(b,'hero',act(both)));
}
eq(opening,start);
for(const aim of [{...up,target:'ally'},{...up,targets:['ally']},{...up,slot:2,target:'ally'}]){
 const n=send(opening,act(aim)),u=n.battle.units;
 eq(T.preview(base,aim).affected,['ally']);
 assert(!u.hero.invisible&&u.ally.invisible&&!Object.hasOwn(u.hero,'focusSecond'));
 assert.equal(u.hero.slots[aim.slot-1],base.units.hero.slots[aim.slot-1]-1);
}
assert.equal(T.preview(base,{action:'magic-missile',targets:['wolf'],slot:3}).affected.length,5);
console.log('PASS legacy and optional single recipient, lower slot, duplicate, mixed, hostile, dead and distant target checks. No changes on rejection.');
const disk=new Map(),storage={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
const body=JSON.stringify(opening);
storage.setItem(S.key+'.'+opening.revision%2,JSON.stringify({body,sum:S.digest(body)}));
let frame=S.load(storage);
function next(intent){
 const s=frame.state,n=send(s,intent),after=fresh();
 S.save(storage,frame,n);frame=after.S.load(storage);eq(frame.state,n);
 assert.equal(after.Q.step(frame.state,{run:s.run,revision:s.revision,kind:'tactic',actorId:'hero',intent}),frame.state);
 return frame.state;
}
next({kind:'aim',aim:up});
next({kind:'aim',aim:{...up,targets:['hero']}});
const aimed=next({kind:'aim',aim:both});eq(aimed.actors,opening.actors);
next({kind:'cancel'});eq(frame.state.actors,opening.actors);
next({kind:'aim',aim:both});
const cast=next({kind:'confirm'}),b=cast.battle;
eq(cast.actors.hero.slots,[4,3,1]);eq(cast.actors.ally,opening.actors.ally);
assert.equal(cast.book.counts.invisibility,1);
assert(!b.units.hero.action&&b.units.hero.invisible&&b.units.ally.invisible);
assert.equal(b.units.hero.focusSecond,'ally');
for(const mutate of [
 s=>s.battle.units.hero.focusSecond='hero',s=>s.battle.units.hero.focusSecond='wolf',
 s=>delete s.battle.units.hero.focusSecond,s=>s.battle.units.ally.invisible=false,
 s=>s.battle.units.hero.expires=0,s=>s.battle.units.hero.focus='fly',
 s=>s.battle.units.hero.slots[2]=s.actors.hero.slots[2]=s.book.slots[2]=2]){
 const broken=copy(cast);mutate(broken);assert.throws(()=>S.validate(broken));
}
console.log('PASS two-party cast on seed '+seed+', pending selection, cancel, one spell cost, duplicate confirmation, two-generation recovery and corrupted focus rejection.');
const hidden=(b,hero,ally,focus)=>eq([b.units.hero.invisible,b.units.ally.invisible,b.units.hero.focus],[hero,ally,focus]);
const t=(b,aim)=>T.step(b,T.owner(b),act(aim));
for(const targets of [['hero','ally'],['ally','hero']]){
 const start=t(base,{...up,targets});
 const asAlly=copy(start);asAlly.active='ally';asAlly.units.ally.action=true;
 Object.assign(asAlly.units.wolf,{q:1,r:-1});
 const revealed=t(asAlly,{action:'strike',target:'wolf'});
 hidden(revealed,true,false,'invisibility');
 assert.equal(revealed.units.hero.focusTarget,'hero');assert(!Object.hasOwn(revealed.units.hero,'focusSecond'));
 const asCaster=copy(start);asCaster.units.hero.action=true;
 const light=t(asCaster,{action:'light',slot:0});hidden(light,false,true,'invisibility');
 assert.equal(light.units.hero.focusTarget,'ally');
 light.active='ally';light.units.ally.action=true;Object.assign(light.units.wolf,{q:1,r:-1});
 hidden(t(light,{action:'strike',target:'wolf'}),false,false,'');
 const fly=t(asCaster,{action:'fly',target:'ally',slot:3});
 hidden(fly,false,false,'fly');assert(fly.units.ally.fly);
 const timed=copy(start);timed.active='ally';timed.order=['ally','hero','wolf'];timed.units.hero.expires=timed.round;
 hidden(t(timed,{action:'end'}),false,false,'');
}
const checks=new Set();
for(let i=1;checks.size<2&&i<=60;i++){
 const x=copy(b);x.units.hero.action=true;x.seed=(i*1137999)>>>0;
 const hit=t(x,{action:'fireball',cell:{q:0,r:-2},slot:3});
 const check=hit.rolls.find(d=>d.kind==='concentration');
 if(!check||!hit.units.ally.hp)continue;
 const damage=x.units.hero.hp-hit.units.hero.hp;
 const kept=check.value+x.units.hero.profile.conSave>=Math.max(10,Math.floor(damage/2));
 hidden(hit,false,kept,kept?'invisibility':'');checks.add(kept);
}
assert.equal(checks.size,2);
console.log('PASS both recipient orders, independent attack and spell reveals, last-target removal, replacement, expiry and concentration success and failure.');
let square=Square.step(doc,Square.create(doc,seed,'wizard'),{kind:'engage'});
for(const intent of [{kind:'aim',aim:up},{kind:'aim',aim:both},{kind:'confirm'}]){
 square=Square.step(doc,square,{kind:'tactic',actorId:'hero',intent});
 fresh().Square.validate(doc,copy(square));
}
hidden(square.battle,true,true,'invisibility');
const bad=copy(square);bad.history.at(-2).intent.aim.targets=['hero','hero'];
assert.throws(()=>fresh().Square.validate(doc,bad));
console.log('PASS square board replays the two recipients from the decision log and rejects a changed history.');
