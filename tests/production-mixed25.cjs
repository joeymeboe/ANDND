// Hand-counted costs and outcomes for the 2014 actions in the public batch.
'use strict';
const assert=require('node:assert/strict'), fs=require('fs');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const {memory,floodgate}=require('../campaign/autoplay-linked.cjs'), area=floodgate(), map=area.encounter.map;
const disk=memory(),open=()=>V.open(disk);
let vault=open(),board=S.create(map,1,'wizard');
const play=P.create(area,{seed:1,rng:2,play:'ab'.repeat(12)});
vault.commit(V.add(vault.data,{area,play,board,draft:''},'board'));
function commit(cmd){
 const previous=vault.current;
 const change=()=>S.step(map,previous.board,{...cmd,revision:previous.board.revision});
 const result=change();
 vault.commit(V.update(vault.data,V.advanceBoard(previous,result),'board'));
 vault=open();
 assert.deepEqual(vault.current.board,result);
 assert.throws(()=>S.step(map,result,{...cmd,revision:previous.board.revision}));
 board=result;
}
commit({kind:'engage'});
const path=[
 ['guardian','auto',37,32,[4,3,2]],['hero','shield',37,25,[3,3,2]],
 ['ally','strike',32,25,[3,3,2]],['ally','strike',25,25,[3,3,2]],['ally','end',25,25,[3,3,2]],
 ['hero','fly',25,25,[3,3,1]],['hero','move',25,25,[3,3,1]],['hero','end',25,25,[3,3,1]],
 ['guardian','auto',25,25,[3,3,1]],['hero','shield',25,25,[2,3,1]],
 ['ally','strike',14,25,[2,3,1]],['ally','strike',14,25,[2,3,1]],['ally','end',14,25,[2,3,1]],
 ['hero','magic-missile',0,25,[2,2,1]]
];
for(const [actorId,action,hp,heroHP,slots] of path){
 const b=board.battle,T=createTactics(S.map(map).adapter(board)),u=b.units[actorId];
 assert.equal(T.owner(b),actorId);
 const aim={action,...({strike:{target:'guardian'},fly:{slot:3,target:'ally'},move:{cell:{q:2,r:2}},
   'magic-missile':{slot:2,targets:['guardian']}}[action]||{})};
 let intent;
 if(action==='shield'){
   assert.equal(b.pending.kind,action);assert.equal(b.pending.slot,1);assert(u.reaction);
   assert.equal(T.actions(b).length,0);
   intent={kind:'react',accept:true};
 }else if(action==='auto'){assert.equal(T.actions(b).length,0);intent={kind:'auto'}}
 else{
   const p=T.preview(b,aim);
   assert.equal(p.reason,'');
   if(action==='move')assert.equal(p.cost,10);
   if(action==='strike')assert(u.action||u.extra===1);
   if(action==='fly'||action==='magic-missile')assert(u.action);
   intent={kind:'act',aim};
 }
 commit({kind:'tactic',actorId,intent});
 assert.equal(board.foe.hp,hp);assert.equal(board.actors.hero.hp,heroHP);
 assert.equal(board.actors.ally.hp,44);assert.deepEqual(board.actors.hero.slots,slots);
 const t=board.battle?.units[actorId];
 if(action==='shield')assert(!t.reaction&&t.guard);
 if(action==='strike'){assert.equal(t.extra,Number(u.action));assert(!t.action)}
 if(action==='move')assert(t.move===20&&!t.action);
 if(action==='fly')assert(!t.action&&t.focus==='fly'&&board.battle.units.ally.fly);
 if(action==='shield'&&b.round===1)assert.equal(board.battle.rolls.at(-1).kind,'knockdown');
 console.log(b.round,actorId,action,'HP',heroHP,44,hp,'slots',slots.join('/'));
}
assert.equal(board.outcome,'victory');assert.equal(board.effects.length,1);
assert.deepEqual(board.concentration,{caster:'hero',targets:['ally'],spell:'fly',left:98});
console.log('PASS 14 verified commands and 15 cold starts including encounter entry. One victory. Fly remaining on ally for 98 rounds.');
const file='private/player-content/Pugilist-3.5.json';
const classes=[C.defaults('fighter')];
if(fs.existsSync(file))classes.push(C.defaults('pugilist',JSON.parse(fs.readFileSync(file))));
for(const build of classes){
 const examples=new Set(),pug=build.cls==='pugilist',reach=S.map(map);
 // Use real start sheets and controller, move the initial seat in this isolated encounter.
 for(let seed=1;seed<1800&&examples.size<3;seed++){
   const s=S.create(map,seed,build.cls,build);
   s.positions.hero={q:3,r:2};s.members=['hero'];delete s.positions.ally;
   const T=createTactics(reach.adapter(s)),b=T.create(s,s.floor,{guardian:37});
   if(b.active!=='hero')continue;
   const attack={kind:'act',aim:{action:'strike',target:'guardian'}};
   const next=T.step(b,'hero',attack),rolls=next.rolls.slice(b.rolls.length);
   const nat=rolls[0].value,crit=nat>=(pug?20:19),hit=nat>=7;
   assert.equal(rolls[0].kind,'attack');
   assert.equal(rolls.length,hit?crit?3:2:1);
   const loss=hit?rolls.slice(1).reduce((n,r)=>n+r.value,4):0;
   assert.equal(next.units.guardian.hp,37-loss);
   assert.equal(next.units.hero.extra,1);assert(!next.units.hero.action);
   assert.deepEqual(T.step(b,'hero',attack,rolls),next);
   assert.throws(()=>T.step(b,'hero',attack,[{...rolls[0],value:0},...rolls.slice(1)]));
   examples.add(crit?'critical':hit?'hit':'miss');
 }
 assert.equal(examples.size,3);
 console.log('PASS',build.cls,'independent hit, miss and critical thresholds, rolls, HP, Extra Attack and tamper rejection.');
}
