'use strict';
// Test-only inputs to the retained tactical rules. No adventure, persistence,
// campaign progression, gameplay command parser or independent rule decisions.
const A=require('node:assert/strict');
const {Characters:C,Square,createTactics}=require('../campaign/game-runtime.cjs');
const L=require('../campaign/dm-house-lifecycle43.cjs');
const K=C.creator2;
const {digest}=require('../campaign/game-runtime.cjs').DMLink;
const stamp=o=>digest(JSON.parse(require('../campaign/game-runtime.cjs').Area.canonical(o)));
function capture(s){
 const sample=stamp(s);return {...s,sample};
}
function confirm(map,s,aim){
 const actorId=owner(s),before=structuredClone(s),preview=rules(map,s).preview(s.battle,aim);
 A(!preview.reason,preview.reason);
 const move=(state,intent)=>roll(map,state,{actorId,intent,revision:state.revision});
 const planned=move(s,{kind:'aim',aim});
 const cancel=move(planned,{kind:'cancel'});
 A.deepEqual(cancel.actors,s.actors);A.deepEqual(cancel.battle.rolls,s.battle.rolls);
 A.throws(()=>roll(map,planned,{actorId,intent:{kind:'confirm'},revision:s.revision}));
 const next=move(planned,{kind:'confirm'});A.deepEqual(s,before);
 return next;
}
const cell=([q,r])=>({q,r});
function actors(map,seed,cls,draft){
 if(!draft)return {actors:{hero:C.intro(cls),ally:C.intro('wizard','ally')},members:['hero','ally'],seed,floor:map.encounter.floor,
   positions:{hero:cell(map.start.hero),ally:cell(map.start.ally)},foe:cell(map.encounter.at),revision:0};
 const {ally,...hero}=draft;
 A.equal(cls,hero.cls);
 const creator=hero.creator===1?C.creator:K;
 const actors={hero:creator.actor(hero,'hero'),ally:creator.actor(ally,'ally')};
 return {actors,seed,floor:map.encounter.floor,positions:{hero:cell(map.start.hero),ally:cell(map.start.ally)},
   foe:cell(map.encounter.at),members:['hero','ally'],revision:0};
}
const rules=(map,s)=>createTactics(Square.map(map).adapter(s));
const owner=s=>s.battle.pending?.actorId??s.battle.active;
function engage(map,s){
 const input=structuredClone(s);
 const h=host(input),carry=L.enter(h,{party:s.members});
 const battle=rules(map,s).create({...input,...carry},s.floor);
 for(const key of ['concentrations','inspirations','buffs'])if(!h[key])delete input[key];
 delete input.outcome;
 delete input.sample;
 return capture({...input,battle,foe:{...s.foe,hp:battle.units.guardian.hp},revision:s.revision+1});
}
function host(s){
 return {actor:'hero',cleared:{test:true},world:{},npc:{},ammoSearch:s.ammoSearch,sheets:s.actors,clock:0,members:Object.fromEntries(s.members.map(id=>[id,{place:s.floor,status:'alive'}])),
  ...(s.inspirations?{inspirations:s.inspirations}:{}),...(s.concentrations?{concentrations:s.concentrations}:{}),...(s.buffs?{buffs:s.buffs}:{})};
}
function choices(map,s){
 const grid=Square.map(map).adapter(s),list=[];
 require('../campaign/dm-house-board43.cjs').project({party:s.members,board:s.battle},s.actors,grid,rules(map,s),
   (op,intent,label)=>list.push({op,intent,label}));
 return list;
}
function roll(map,s,{actorId,intent,revision}){
 A.equal(revision,s.revision);
 A.equal(actorId,owner(s));
 const T=rules(map,s),battle=T.step(s.battle,actorId,intent);
 const tape=battle.rolls.slice(s.battle.rolls.length);
 A.deepEqual(T.step(structuredClone(s.battle),actorId,structuredClone(intent),tape),battle);
 const actors=structuredClone(s.actors);
 for(const k of s.members){
   const u=battle.units[k];L.sync(actors[k],u);
   if(u.dead||Object.hasOwn(actors[k],"dead"))actors[k].dead=u.dead;
   if(u.potions!==s.battle.units[k].potions)actors[k].potions=u.potions;
 }
 const row={...s,battle,actors,revision:revision+1,foe:{q:battle.units.guardian.q,r:battle.units.guardian.r,hp:battle.units.guardian.hp}};
 if(battle.result){
  const h=host(row);
  L.exit(h,{board:battle,party:s.members,place:s.floor,slot:'test'});
  for(const key of ['concentrations','inspirations','buffs','ammoSearch'])if(h[key])row[key]=h[key];
  row.outcome=battle.result;
 }
 delete row.sample;return capture(row);
}
function verify(map,s){
 const {sample,...rest}=s;A.equal(stamp(rest),sample);
 for(const k of s.members)C.validate(s.actors[k]);
 if(!s.battle.result)rules(map,s).validate(s.battle,s);
 return s;
}
function outside(s,apply){
 A(s.battle.result);
 const row=structuredClone(s),h=host(row);
 apply(h);
 for(const key of ['concentrations','inspirations','buffs','ammoSearch'])if(h[key])row[key]=h[key];else delete row[key];
 delete row.sample;return capture(row);
}
const elapsed=(s,seconds)=>outside(s,h=>L.elapsed(h,seconds));
module.exports={outside,elapsed,confirm,choices,actors,engage,owner,roll,verify};
