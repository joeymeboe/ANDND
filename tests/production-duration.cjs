// Durations are reconstructed from commands. No board or save edits for positive checks.
'use strict';
const assert=require('node:assert/strict');
const {Square:S,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {floodgate}=require('../campaign/autoplay-linked.cjs');
const {start}=require('../campaign/autoplay.cjs');
const area=floodgate(),map=area.encounter.map;
const send=(board,cmd)=>S.step(map,board,{...cmd,revision:board.revision});
const simple=(board,kind)=>send(board,{kind});
const step=(board,q)=>send(board,{kind:'step',cell:{q,r:4}});
const act=(board,aim)=>send(board,{kind:'tactic',actorId:'hero',intent:{kind:'act',aim}});
function withdraw(aim){
 const s=simple(S.create(map,1832,'wizard'),'engage');
 return act(act(s,aim),{action:'withdraw'});
}
(async()=>{
 const pair=withdraw({action:'invisibility',slot:3,targets:['hero','ally']});
 const slot={area,board:pair,play:start(area,1832),draft:''};
 const copy=await V.restore(await V.backup(slot),undefined,[area]);
 assert.deepEqual(copy,slot);
 const walk=send(pair,{kind:'walk',cell:{q:1,r:4}});
 assert.deepEqual(simple(walk,'stop').concentration,pair.concentration);
 assert.equal(simple(walk,'finish').concentration.left,598);
 assert.throws(()=>simple(pair,'wait'));
 assert.throws(()=>send(pair,{kind:'end-focus',carry:1}));
 const split=simple(pair,'end-wait');
 assert(!split.concentration&&split.waiting);
 const joined=simple(simple(split,'join'),'engage');
 assert(!joined.battle.units.hero.invisible&&!joined.battle.units.ally.invisible);
 const clear=simple(pair,'end-focus');
 assert(!clear.concentration);
 assert.deepEqual(clear.actors,pair.actors);
 assert.throws(()=>simple(clear,'end-focus'));
 for(const change of [f=>f.left++,f=>f.targets.reverse(),f=>f.targets.pop(),f=>f.caster='ally']){
   const bad=structuredClone(pair);
   change(bad.concentration);
   assert.throws(()=>S.validate(map,bad));
 }
 console.log('PASS paired Invisibility. Export, fresh restore, cancel and finish walk, explicit end, wait and rejoin, forged command and four altered clocks/recipients rejected.');
 let solo=withdraw({action:'invisibility',slot:2,target:'hero'});
 solo=simple(simple(solo,'wait'),'engage');
 assert(solo.battle.units.hero.invisible&&!solo.battle.units.ally);
 assert.deepEqual(solo.actors.hero.slots,[4,2,2]);
 console.log('PASS level 2 self-only concentration survives a companion waiting off the board. One slot paid.');
 let fly=withdraw({action:'fly',slot:3,target:'hero'});
 assert.equal(fly.concentration.left,99);
 const carry=simple(fly,'engage');
 assert(carry.battle.units.hero.fly);
 assert.equal(carry.battle.units.hero.move,60);
 for(let i=0;i<98;i++)fly=step(fly,i%2?2:1);
 assert.equal(fly.concentration.left,1);
 const last=simple(fly,'engage');
 assert(last.battle.units.hero.fly&&last.battle.units.hero.expires===2);
 fly=step(fly,1);
 assert(!fly.concentration);
 const ended=simple(fly,'engage');
 assert(!ended.battle.units.hero.fly&&!ended.battle.units.hero.focus);
 assert.deepEqual(ended.actors.hero.slots,[4,3,1]);
 S.validate(structuredClone(map),structuredClone(ended));
 console.log('PASS Fly applies before the first turn. One round left after 98 moves, expired on the 99th. No additional slot debited. Full cold replay passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
