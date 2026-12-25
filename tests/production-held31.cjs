// Review the equipped action on the same linked play, then vary only the
// defense tag on a detached tactics snapshot for the level 6 comparison.
'use strict';
const a=require('node:assert/strict'),{session,floodgate}=require('../campaign/autoplay-linked.cjs');
const {Square:S,AreaStore:V,Characters:C,createTactics}=require('../campaign/game-runtime.cjs');
const pack=require('../private/player-content/Pugilist-3.5.json'),area=floodgate(),map=area.encounter.map;
const valid=['club','dagger','handaxe','javelin','hammer','mace','quarterstaff','sickle','spear'];
const aim=action=>({action,target:'guardian'}),act=action=>({kind:'act',aim:aim(action)});
let refusals=0,held=0,example;
for(const item of Object.keys(C.study.starters)){
 const d=C.defaults(pack.id,pack);d.kit=C.study.kitId('dungeon','dice','thieves',item);
 const r=session(area,1410,{partyBuild:d});r.begin();r.send({kind:'engage'});
 if(r.board.walk)r.send({kind:'finish'});
 const action=intent=>r.send({kind:'tactic',actorId:'hero',intent});
 action({kind:'act',aim:{action:'move',cell:{q:3,r:2}}});
 const grid=S.map(map).adapter(r.board),T=createTactics(grid),b=r.board.battle;
 a.equal(b.units.hero.profile.kit,d.kit);
 if(!valid.includes(item)){
   for(const x of ['kit-strike','kit-haymaker']){a.throws(()=>action(act(x)));refusals++}
   continue;
 }
 for(const id of ['kit-strike','kit-haymaker']){
   const p=T.preview(b,aim(id));a(!p.reason);a(p.text.includes('Draw with free interaction'));
   const trial=T.step(b,'hero',act(id));a.equal(trial.units.hero.held,item);
   a.equal(trial.units.hero.haymaker,id==='kit-haymaker');
   a.equal(trial.units.hero.interacted,true);
   a.equal(trial.units.hero.extra,1);a(trial.units.hero.attacked);
   if(id==='kit-haymaker')a(!trial.rolls.slice(b.rolls.length).some(r=>r.kind==='damage'));
 }
 action({kind:'aim',aim:aim('kit-strike')});r.reload();action({kind:'cancel'});
 a.deepEqual(r.board.battle.units,b.units);
 action(act('kit-strike'));r.reload();const after=r.board.battle;
 a.equal(after.units.hero.held,item);a.equal(after.units.hero.interacted,true);
 a(!T.preview(after,aim('kit-strike')).text.includes('Draw'));
 a.equal(T.preview(after,aim('jab')).reason,'');action(act('kit-strike'));
 a.equal(r.board.battle.units.hero.extra,0);a.throws(()=>action(act('kit-strike')));
 a.equal(r.board.battle.units.hero.moxie,3);r.reload();V.inspect(r.slot,true);
 if(!example)example={T,b,d};
 held++;
}
a.equal(held,9);a.equal(refusals,12);
console.log('PASS 9 supported class items, 12 gated actions, unspent preview, extra attack, bonus, max damage mode, no double draw and cold restores.');
const {T,b,d}=example;
let verified=0;
for(const mode of ['immuneNonmagical','resistNonmagical']){
 const damage=(level,action)=>{
   const clone=structuredClone(b),{hero:h,guardian:t}=clone.units;
   if(level===6)h.profile=C.profile(C.levelUp(C.create(d)));
   if(mode)t.profile[mode]=true;
   const next=T.step(clone,'hero',act(action));
   return t.hp-next.units.guardian.hp;
 };
 // Same combat roll, independent profiles. Compare a successful attack.
 for(let i=0;i<500;i++){
   const amount=damage(6,'strike');
   if(amount>0){
     const adjusted=mode==='immuneNonmagical'?0:Math.floor(amount/2);
     a.equal(damage(5,'strike'),adjusted);a.equal(damage(5,'kit-strike'),adjusted);
     a.equal(damage(6,'kit-strike'),adjusted);verified++;break;
   }
   b.seed=(Math.imul(b.seed,1664525)+1013904223)>>>0;
 }
}
a.equal(verified,2);
console.log('PASS independent defense tags at 5 and 6. Only unarmed attacks gain the level 6 benefit.');
