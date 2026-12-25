// Public hand-counted spell examples. Distribution checks belong to the
// current worker and client inventories, never a stale standalone export.
'use strict';
const assert=require('node:assert/strict'),T=require('./class-board54.cjs');
const {Area:A,Square:S,createTactics,Characters:C}=require('../campaign/game-runtime.cjs');
const map=require('../campaign/split-level.cjs').encounter.map,pack=require('../examples/lantern-player.json');
const spell=pack.options.find(o=>o.kind==='spell');
const bonus='pack-'+pack.id+'-'+pack.revision+'-'+spell.id;
const step=(s,intent)=>T.roll(map,s,{revision:s.revision,actorId:T.owner(s),intent});
const hero=s=>s.battle.units.hero;
const initial=(custom,ray,seed=1)=>{
 const d=C.defaults('wizard');
 if(ray)d.prepared[d.prepared.indexOf('fly')]='scorching-ray';
 if(custom)d.custom={...pack,options:[spell]};
 const input=T.actors(map,seed,'wizard',C.creator2.party(C.creator2.defaults('wizard'),C.creator2.defaults('fighter')));
 input.actors={hero:C.create(d),ally:C.create(C.defaults('fighter'),'ally')};
 let s=T.engage(map,input);
 if(s.battle.pending||s.battle.active==='guardian')return null;
 if(s.battle.active==='ally')s=step(s,{kind:'act',aim:{action:'end'}});
 return s.battle.active==='hero'?s:null;
};
const base=initial(),ray=initial(false,true),extra=initial(true);
const engine=s=>createTactics(S.map(map).adapter(s)),rows=s=>engine(s).actions(s.battle);
const aim=(s,a)=>step(s,{kind:'aim',aim:a});
const spellTable=[
 ['fire-bolt',[0],{target:'guardian'}],['ray-of-frost',[0],{target:'guardian'}],
 ['light',[0],{}],['magic-missile',[1,2,3],{targets:['guardian']}],
 ['scorching-ray',[2,3],{targets:['guardian']}],['invisibility',[2,3],{target:'ally'}],
 ['misty-step',[2,3],{cell:{q:1,r:4}}],['fly',[3],{target:'ally'}],
 ['fireball',[3],{cell:{q:3,r:0}}],[bonus,[1,2,3],{target:'guardian'}]
];
const special=['feather-fall','counterspell','shield','mage-hand'];
const ids=[...new Set([base,ray,extra].flatMap(s=>rows(s).filter(a=>a.slots).map(a=>a.id)))];
assert.deepEqual(ids.sort(),[...spellTable.map(r=>r[0]),...special].sort());
for(const id of special){
 const row=rows(base).find(x=>x.id===id);
 assert(row.reason);
 assert.throws(()=>aim(base,{action:id,slot:row.slots[0]}));
}
let samples=0;
for(const [action,slots,where] of spellTable){
 const s=action===bonus?extra:action==='scorching-ray'?ray:base;
 const rules=engine(s),row=rows(s).find(o=>o.id===action),before=A.canonical(s);
 assert.deepEqual(row.slots,slots);
 assert.throws(()=>aim(s,{action,...where,slot:4}));
 if(where.target||where.targets){
   const bad=where.target==='ally'?'guardian':'hero';
   assert.throws(()=>aim(s,{action,...(where.targets?{targets:[bad]}:{target:bad}),slot:slots[0]}));
 }
 if(where.cell)assert.throws(()=>aim(s,{action,cell:{q:-1,r:0},slot:slots[0]}));
 for(const slot of slots){
   const x={action,...where,slot},p=rules.preview(s.battle,x);
   assert(!p.reason,p.reason);
   const ready=aim(s,x),cancel=step(ready,{kind:'cancel'});
   assert.deepEqual(cancel.actors,s.actors);assert.equal(cancel.seed,s.seed);
   assert.equal(cancel.battle.aim,null);assert.equal(cancel.battle.castId,null);
   assert.throws(()=>T.roll(map,ready,{kind:'tactic',intent:{kind:'confirm'},actorId:'hero',revision:s.revision}));
   const result=step(ready,{kind:'confirm'});
   assert.equal(result.revision,ready.revision+1);assert.equal(result.battle.aim,null);
   const cost=s.actors.hero.slots.map((n,i)=>n-Number(slot===i+1));
   assert.deepEqual(result.actors.hero.slots,cost);
   assert.deepEqual(result.actors.ally.slots,s.actors.ally.slots);
   if(result.battle){
     assert.equal(hero(result).action,action==='misty-step');
     assert.equal(hero(result).bonus,action!=='misty-step');
     if(action==='misty-step')assert.deepEqual({q:hero(result).q,r:hero(result).r},where.cell);
     if(action==='light')assert(hero(result).light);
     if(action==='invisibility'||action==='fly'){
       assert.equal(hero(result).focus,action);
       assert.equal(hero(result).expires-result.battle.round,action==='fly'?100:600);
       assert(result.battle.units.ally[action==='fly'?'fly':'invisible']);
     }
     if(action==='magic-missile'){
       const dart=result.battle.rolls.at(-1);
       assert.equal(dart.sides,4);assert.equal(dart.kind,action);
       assert.equal(s.foe.hp-result.foe.hp,(slot+2)*(dart.value+1));
     }
     if(action==='scorching-ray')assert.equal(result.battle.rolls.filter(r=>r.kind===action&&r.sides===20).length,slot+1);
   }
   if(action==='fireball')assert.deepEqual(p.affected.sort(),['guardian','hero']);
   assert.throws(()=>step(result,{kind:'confirm'}));
   const restored=A.copy(result);T.verify(A.copy(map),restored);assert.deepEqual(result,restored);
   samples++;
 }
 assert.equal(A.canonical(s),before);
 console.log('PASS',action,'levels',slots.join(','),'targets, cancel, cost, commit, stale controls, restore');
}
const high=A.copy(map);
high.floors[0].heights[1][3]=25;
high.floors[0].heights[1][4]=20;
high.floors[0].heights[1][5]=15;
high.floors[0].heights[1][6]=10;
high.floors[0].heights[2][6]=5;
const upper=S.map(high).get('dock');
assert.equal(upper.distance({q:3,r:1},{q:3,r:0}),25);
assert.equal(upper.distance({q:4,r:1},{q:3,r:0}),20);
const boundary=createTactics(upper);
const b=A.copy(base.battle);
Object.assign(b.units.hero,{q:2,r:0});
const blast=q=>{
 const p=boundary.preview(b,{action:'fireball',slot:3,cell:{q,r:0}});
 assert.equal(p.reason,'');return p.affected;
};
assert(!blast(3).includes('guardian'));
b.units.guardian.q=4;assert(blast(3).includes('guardian'));
console.log('PASS',samples,'ordinary casts, 4 trigger or exploration boundaries, exact 20 ft inclusion and 25 ft exclusion. Trigger outcomes in interrupts25.log and hand.log.');
