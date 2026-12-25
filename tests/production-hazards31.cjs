// These are detached board and tactics tests. The two story policies must
// still reject the custom build. No change to a published campaign policy.
'use strict';
const a=require('node:assert/strict');
const {AreaPlay:P,Square:S,Characters:C,createTactics}=require('../campaign/game-runtime.cjs');
const pack=require('../private/player-content/Pugilist-3.5.json'),draft=C.defaults(pack.id,pack);
const station=require('../campaign/split-level.cjs'),watch=require('../campaign/regional-watch.cjs');
const cliff=station.encounter.map,clock=watch.encounter.map;
for(const area of [station,watch])a(!P.canBuild(area,draft));
function start(map,seed=1410){return S.step(map,S.create(map,seed,'pugilist',draft),{kind:'engage'})}
function command(actorId,action,args={}){
 const intent=typeof action==='string'?{kind:'act',aim:{action,...args}}:action;
 return {kind:'tactic',actorId,intent};
}
const act=(map,s,action,args={})=>S.step(map,s,command(s.battle.pending?.actorId||s.battle.active,action,args));
const roundtrip=(map,b)=>a.deepEqual(S.validate(structuredClone(map),structuredClone(b)),b);
let rested=start(clock);
const charged=act(clock,rested,'dig');
a.equal(charged.history.at(-1).hazards,2);
a.throws(()=>S.step(clock,rested,{...command('hero','dig'),hazards:2}));
const left=act(clock,charged,'withdraw');
const time=(s,at,seconds)=>S.step(clock,s,{kind:'time',at,seconds,revision:s.revision});
let older=S.replayStep(clock,rested,command('hero','dig'));
older=S.replayStep(clock,older,command('hero','withdraw'));
const old=time(older,0,60);
a.equal(old.actors.hero.deep,10);a.equal(old.resistSeconds,undefined);roundtrip(clock,old);
const last=time(time(left,0,5),5,54);
a.equal(last.resistSeconds,5);a.equal(last.actors.hero.deep,1);roundtrip(clock,last);
const done=time(last,59,1);
a.equal(done.actors.hero.fatigue,1);a.equal(done.actors.hero.deep,0);a.equal(done.resistSeconds,undefined);
roundtrip(clock,done);a.equal(time(done,60,999).actors.hero.fatigue,1);
const healed=S.step(clock,done,{kind:'camp',duration:'long',at:60,revision:done.revision});
a.equal(healed.actors.hero.fatigue,0);roundtrip(clock,healed);
console.log('PASS withdrawn resistance, 5 + 54 + 1 seconds, no double charge, rest, historical replay and revision guards.');
const first=start(cliff),fall={cell:{q:2,r:3}},jump=(s)=>act(cliff,s,'move',fall);
const t=jump(first),deep=jump(act(cliff,first,'dig'));
const die=t.battle.rolls.at(-1);a.equal(die.kind,'fall');a.deepEqual(deep.battle.rolls.at(-1).value,die.value);
a.equal(t.actors.hero.hp,38-die.value);a.equal(deep.actors.hero.hp,38-Math.floor(die.value/2));
roundtrip(cliff,deep);
const m=S.map(cliff),g=m.adapter(first),T=createTactics(g);
function change(state,hp,extra={}){
 const v=structuredClone(state);
 Object.assign(v.actors.hero,{hp,...extra});Object.assign(v.battle.units.hero,{hp,...extra});
 return v;
}
function inspect(state,b){
 const v=structuredClone(state);
 for(const id of v.members)for(const k of ['hp','dead','slots','wind','surge','potions','moxie','deep','bloodied','fatigue','tempHp']){
   if(k in b.units[id])v.actors[id][k]=b.units[id][k];
 }
 T.validate(structuredClone(b),v);
}
const hit=(state,intent)=>T.step(state.battle,T.owner(state.battle),intent);
const drop={kind:'act',aim:{action:'move',...fall}};
let shielded=change(first,19,{tempHp:8});
a(!hit(shielded,drop).pending);
const before=change(first,19,{moxie:1});
const interrupt=hit(before,drop);
a.equal(interrupt.pending.kind,'bloodied');a.equal(interrupt.continuation.source,'fall');
inspect(before,interrupt);
const tampered=structuredClone(interrupt);tampered.continuation.source='missile';
a.throws(()=>inspect(before,tampered));
const uncharged=change(first,19,{bloodied:0});a(!hit(uncharged,drop).pending);
const after=Array.from({length:4}).reduce(s=>act(cliff,s,'end'),first);
a.equal(after.battle.active,'guardian');
const shot=change(after,19,{moxie:1,deep:5});
const missile=hit(shot,{kind:'auto'});
a.equal(missile.continuation.source,'missile');a.equal(missile.pending.actorId,'hero');
a.equal(missile.units.hero.hp,19-3*(1+missile.rolls.at(-1).value));
inspect(shot,missile);
for(const [original,source] of [[interrupt,before],[missile,shot]]){
 for(const accept of [false,true]){
   const input={kind:'react',accept},b=T.step(structuredClone(original),'hero',input);
   a.equal(b.continuation,null);a.equal(b.pending,null);a.equal(b.active,'hero');
   const h=b.units.hero;
   a.equal(h.moxie,accept?3:1);a.equal(h.tempHp,accept?7:0);a.equal(h.bloodied,accept?0:1);
   a.equal(h.hp,original.units.hero.hp);
   a.deepEqual(b.rolls,original.rolls);a.throws(()=>T.step(b,'hero',input));
   inspect(source,b);
 }
}
console.log('PASS fall, temporary HP, one response to simultaneous darts, both decisions, altered source rejection and duplicate refusal.');
let full=C.create(draft);
for(let i=1;i<=4;i++){
 full=C.shortRest({...full,deep:1});
 a.equal(full.fatigue,i);a.equal(full.hp,i===4?19:38);a.equal(C.profile(full).maxHp,full.hp);
}
a.equal(C.longRest(full).hp,38);
const b=structuredClone(first);
b.actors.hero={...b.actors.hero,deep:1,fatigue:3};
const u=b.battle.units.hero;
Object.assign(u,{deep:1,fatigue:3});
b.battle.round=2;
let r=hit(b,{kind:'act',aim:{action:'end'}});
while(r.active!=='hero'&&!r.pending)r=T.step(r,r.active,r.active==='guardian'?{kind:'auto'}:{kind:'act',aim:{action:'end'}});
if(r.pending)r=T.step(r,'hero',{kind:'react',accept:false});
a.equal(r.units.hero.fatigue,4);a.equal(r.units.hero.maxHp,19);a(r.units.hero.hp<=19);
a.equal(r.units.hero.move,15);a(T.actions(r).find(x=>x.id==='dig').reason);
inspect(b,r);
console.log('PASS repeated exhaustion through four, HP cap in combat, halved movement, long-rest maximum and immobility guard.');
