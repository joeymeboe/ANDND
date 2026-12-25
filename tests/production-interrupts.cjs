'use strict';
// All board changes go through the reader's commands, including rejections.
// Branches start at the same decision, without altering rolls or unit state.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaStore:V,Square:S,createTactics,DMTactics:D}=require('../campaign/game-runtime.cjs');
const {session,engage}=require('../campaign/autoplay-linked.cjs');
const area=require('../campaign/split-level.cjs'),doc=area.encounter.map;
assert.deepEqual(A.read(fs.readFileSync('examples/Split-Level.andnd','utf8')),area);
const grid=S.map(doc).get('dock'),at=(q,r)=>({q,r}),spot=at(2,3);
const start=(seed=1,map=doc)=>S.step(map,S.create(map,seed,'wizard'),{kind:'engage'});
const play='b'.repeat(24),ctx=s=>({play,actor:D.owner(s),revision:s.revision});
const take=(s,intent,map=doc)=>S.step(map,s,{kind:'tactic',actorId:s.battle.pending?.actorId??s.battle.active,intent});
const act=(s,action,args={})=>take(s,{kind:'act',aim:{action,...args}});
const react=(s,accept)=>take(s,{kind:'react',accept});
const units=s=>s.battle.units,hero=s=>units(s).hero,end=s=>act(s,'end'),auto=s=>take(s,{kind:'auto'});
const T=s=>createTactics(S.map(doc).adapter(s));
const guided=(s,text,expected)=>{
  const c=ctx(s),p=D.propose(doc,s,c,{text});
  assert.equal(p.kind,'proposal',text);assert.equal(p.cost,expected);
  assert.equal(D.resolve(doc,s,c,p,false).board,s);
  const r=D.resolve(doc,s,c,p,true);
  assert(D.verify(doc,s,c,r.evidence,r.board));
  assert.throws(()=>D.resolve(doc,r.board,c,p,true));
  return r.board;
};
const invalid=fn=>{const d=A.copy(doc);fn(d);assert.throws(()=>S.map(d))};
invalid(d=>d.floors[0].heights[0].pop());
invalid(d=>d.floors[0].heights[0][1]=7);
invalid(d=>d.encounter.surprised=['guardian','guardian']);
invalid(d=>d.encounter.surprised=['nobody']);
invalid(d=>d.encounters[0].pickup=true);
invalid(d=>d.floors[0].silence=[[1,2]]);
invalid(d=>d.floors[0].silence=[[1,1],[1,1]]);
invalid(d=>d.floors[0].heights[2][3]=15);
const s=start();
assert.equal(s.battle.active,'ally');assert.equal(units(s).guardian.reaction,true);
assert.equal(units(s).guardian.action,false);
assert.equal(s.battle.log.filter(x=>x.includes('surprised')).length,1);
const unready=start(2);assert.equal(units(unready).guardian.reaction,false);
const together=A.copy(doc);together.encounter.surprised=['guardian','ally','hero'];
assert.equal(start(1,together).battle.round,2);
const before=end(s);
const first=A.copy(doc);first.encounter.surprised=['hero'];
const surprised=take(start(1,first),{kind:'auto'},first);
assert.equal(surprised.battle.pending,null);assert.equal(surprised.battle.active,'ally');
assert(!hero(surprised).reaction&&hero(surprised).hp<hero(surprised).maxHp);
let tied;
for(let seed=1;seed<600&&!tied;seed++){
 const b=start(seed);if(b.battle.pending?.kind==='tie')tied=b;
}
assert(tied);
for(const target of ['hero','ally']){
 const t=take(tied,{kind:'tie',target});
 assert.equal(t.battle.active,target);
 assert(!t.battle.pending);
}
assert.throws(()=>act(s,'pick-up'));
const aimed=take(before,{kind:'aim',aim:{action:'pick-up'}});
const cancelled=take(aimed,{kind:'cancel'});
assert.deepEqual(units(before),units(cancelled));assert(!cancelled.itemOwner);
const picked=guided(before,'Take Copper pin','Free interaction');
assert.equal(picked.itemOwner,'hero');assert(!picked.battle.loot);
assert.deepEqual(units(before),units(picked));assert.throws(()=>act(picked,'pick-up'));
console.log('PASS initiative tie in both orders, surprise before and after first turn, all skipped once, free pickup out of reach, cancel, commit and duplicate refusal.');
// A ward blocks speech. Counterspell only needs a gesture.
const ward=A.copy(doc);ward.floors[0].silence=[[2,4]];
const quiet=take(start(1,ward),{kind:'act',aim:{action:'end'}},ward);
const tQuiet=createTactics(S.map(ward).adapter(quiet));
const row=tQuiet.actions(quiet.battle);
assert(row.filter(a=>a.slots&&a.id!=='counterspell').every(a=>a.reason.includes('Silence')));
assert(!row.find(a=>a.id==='counterspell').reason.includes('Silence'));
assert.throws(()=>take(quiet,{kind:'act',aim:{action:'fireball',slot:3,cell:at(3,1)}},ward));
const noVoice=take(take(quiet,{kind:'act',aim:{action:'end'}},ward),{kind:'auto'},ward);
assert.equal(noVoice.battle.pending.kind,'counterspell');
const unshielded=take(noVoice,{kind:'react',accept:false},ward);
assert(!unshielded.battle.pending&&hero(unshielded).hp<hero(quiet).hp);
const voice=take(quiet,{kind:'act',aim:{action:'move',cell:at(2,5)}},ward);
assert.equal(tQuiet.actions(voice.battle).find(x=>x.id==='fireball').reason,'');
for(const kit of ['wand','focus','cloak']){
 const {Characters}=require('../campaign/game-runtime.cjs');
 const draft={...Characters.defaults(),kit};
 const b=end(S.step(doc,S.create(doc,1,'wizard',draft),{kind:'engage'}));
 assert(!T(b).actions(b.battle).find(x=>x.id==='fireball').reason);
}
console.log('PASS silence blocks verbal actions and Shield, permits Counterspell, clears after walking and accepts all three supported wizard kits.');
const pending=auto(end(picked));
assert.equal(pending.battle.pending.kind,'counterspell');
assert.equal(pending.battle.active,'guardian');
const blocked=guided(pending,'Counterspell','Reaction · Level 3 slot');
assert.deepEqual(hero(blocked).slots,[4,3,1]);assert(!hero(blocked).reaction);
assert.equal(hero(blocked).hp,hero(pending).hp);assert.equal(blocked.battle.active,'ally');
assert.deepEqual(blocked.battle.rolls,pending.battle.rolls);
const declined=react(pending,false);
assert.equal(declined.battle.pending.kind,'missile-shield');
assert.deepEqual(hero(declined).slots,[4,3,2]);
const shield=guided(declined,'Shield','Reaction · Level 1 slot');
assert.deepEqual(hero(shield).slots,[3,3,2]);assert(!hero(shield).reaction);
assert.equal(hero(shield).hp,hero(pending).hp);
const hit=react(declined,false);
assert.deepEqual(hero(hit).slots,[4,3,2]);assert(hero(hit).reaction);
assert.equal(hit.battle.rolls.length,pending.battle.rolls.length+1);
assert.equal(hero(pending).hp-hero(hit).hp,3*(1+hit.battle.rolls.at(-1).value));
const retired=act(blocked,'withdraw'),back=S.step(doc,retired,{kind:'engage'});
assert.equal(retired.itemOwner,'hero');assert.equal(retired.foe.missileSpent,true);
assert.equal(units(back).guardian.missileSpent,true);assert(!back.battle.loot);
assert(!back.battle.log.some(x=>x.includes('surprised')));
console.log('PASS Counterspell, pass → Shield, both declined, one shared roll for three darts, exact reaction and slot, no restored spell, object or surprise on reentry.');
const info=T(before).preview(before.battle,{action:'move',cell:spot});
assert.equal(info.cost,5);assert.equal(info.drop,10);assert.match(info.text,/1d6/);
const falling=guided(before,'Move to 2,3','5 ft');
assert.equal(falling.battle.pending.kind,'feather-fall');
const landed=guided(falling,'Feather Fall','Reaction · Level 1 slot');
assert(!hero(landed).prone);assert.equal(hero(landed).hp,hero(before).hp);
assert.equal(hero(landed).move,hero(before).move-5);assert.equal(landed.battle.active,'hero');
const down=react(falling,false);
assert(hero(down).prone);assert.equal(hero(down).hp,hero(before).hp-down.battle.rolls.at(-1).value);
const allyFall=act(s,'move',{cell:at(3,3)});
assert.equal(allyFall.battle.pending.actorId,'hero');
assert.equal(allyFall.battle.pending.target,'ally');
const rescued=react(allyFall,true);assert.equal(rescued.battle.active,'ally');
assert.equal(hero(rescued).slots[0],3);assert.equal(units(rescued).ally.action,true);
const noReaction=act(blocked,'move',{cell:at(3,3)});
assert(!noReaction.battle.pending&&units(noReaction).ally.prone);
assert.equal(grid.distance(at(2,4),spot),10);
const ally=units(s).ally;
const costs=[at(3,3),at(4,3),at(4,4),at(2,4)].map(p=>grid.stepCost(s.battle,'ally',p));
assert.deepEqual(costs,[5,5,5,10]);
assert.equal(grid.stepCost(landed.battle,'hero',at(2,4)),Infinity);
const flying=act(before,'fly',{slot:3,target:'hero'});
assert.equal(grid.stepCost(flying.battle,'hero',spot),10);
const flight=act(flying,'move',{cell:spot});assert(!flight.battle.pending&&!hero(flight).prone);
assert.equal(grid.distance(at(2,4),at(4,4)),10);
const ridge=A.copy(doc);ridge.floors[0].heights[2][3]=10;ridge.floors[0].heights[2][4]=5;
const g=S.map(ridge).get('dock');
assert(!g.sight({units:{}},at(3,1),at(3,3)).visible);
assert(grid.sight({units:{}},at(3,1),at(3,3)).visible);
assert(!grid.route(s.battle,'ally',at(2,4)));
console.log('PASS 10-foot ledge, 5-foot steps, occupied ally, ground and flying movement costs, blocked sight, self and companion landings, reaction already spent, damage and prone on decline.');
(async()=>{
 for(const board of [pending,declined,falling,allyFall,blocked,shield,retired,back]){
   const b=V.fresh(area);b.board=board;b.play.seed=b.play.random=1;
   const result=await V.restore(await V.backup(b),undefined,[area]);
   assert.deepEqual(result,b);
   if(board.battle?.pending){
     assert.deepEqual(react(result.board,true),react(board,true));
     assert.deepEqual(react(result.board,false),react(board,false));
     const bad=A.copy(board);bad.battle.pending.slot=0;
     assert.throws(()=>S.validate(doc,bad));assert.throws(()=>T(board).validate(bad.battle,bad));
   }
 }
 const r=session(area,7,{cold:true});
 r.begin();r.send({kind:'take'});
 if(r.board.walk)r.send({kind:'finish'});
 const cross=id=>{r.send({kind:'passage',id});if(r.board.walk)r.send({kind:'finish'})};
 assert.equal(engage(r),'victory');cross('inside');assert.equal(engage(r),'victory');cross('outside');
 r.leave();r.story('talk','pella');r.story('finish','boats');r.story('confirm');
 assert.equal(r.slot.play.ending,'boats');
 console.log('PASS 8 portable saves, replay both answers at all four prompts, reject forged reaction slots, both fights, two-way passage and ending.',r.restarts.length,'cold reloads.');
})().catch(err=>{console.error(err.stack.slice(0,840));process.exitCode=1});
