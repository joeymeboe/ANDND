'use strict';
// Exercise new action previews against real square commands and the same replay verifier.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Square:S,DMTactics:D,Characters:C}=require('../campaign/game-runtime.cjs');
const doc=require('../campaign/square.json');
const pack=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),draft=C.defaults(pack.id,pack);
const step=(b,actorId,intent)=>S.step(doc,b,{kind:'tactic',actorId,intent});
const start=(seed,draft)=>S.step(doc,S.create(doc,seed,draft?.cls||'wizard',draft),{kind:'engage'});
function request(s,text){
 const ctx={play:'public-rehearsal',actor:D.owner(s),revision:s.revision};
 const p=D.propose(doc,s,ctx,{text});
 assert.equal(p.kind,'proposal',text);
 assert.deepEqual(D.resolve(doc,s,ctx,p,false).board,s);
 const result=D.resolve(doc,s,ctx,p,true);
 assert(D.verify(doc,s,ctx,result.evidence,result.board));
 assert.throws(()=>D.resolve(doc,result.board,{...ctx,revision:result.board.revision},p,true));
 S.validate(doc,structuredClone(result.board));
 return result;
}
const wizard=start(1832),pair=request(wizard,'Cast Invisibility on both');
assert.equal(pair.board.battle.units.hero.focusSecond,'ally');
assert.equal(pair.board.battle.units.hero.slots[2],wizard.battle.units.hero.slots[2]-1);
console.log('PASS paired Invisibility, one level 3 slot, verified offline proposal, cancellation and no stale repeat.');
let blocked=false;
for(let seed=28;!blocked&&seed<=4000;seed+=23){
 const fight=start(seed,draft);
 if(fight.battle.active!=='guardian'||fight.battle.pending)continue;
 const hit=step(fight,'guardian',{kind:'auto'});
 if(hit.battle?.pending?.kind!=='counter')continue;
 const pass=request(hit,'Pass'),yes=request(hit,'Cross Counter');
 assert.equal(pass.board.actors.hero.moxie,3);assert.equal(yes.board.actors.hero.moxie,1);
 assert.deepEqual(yes.board,step(hit,'hero',{kind:'react',accept:true}));
 if(yes.board.battle?.pending?.kind!=='return-blow')continue;
 const answer=request(yes.board,'Strike back');
 assert.equal(answer.board.actors.hero.moxie,1);blocked=true;
}
assert(blocked);
console.log('PASS local DM full block, decline and follow-up. Exactly one reaction and two Moxie, same board as direct controls.');
