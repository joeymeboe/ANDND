// Public optional import. Both approaches run through the unchanged release reader.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaStore:V,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {session,engage,journey,floodgate}=require('../campaign/autoplay-linked.cjs');
const {highWater}=require('../campaign/high-water.cjs');
const area=A.read(fs.readFileSync(require.resolve('../examples/High-Water.andnd'),'utf8'));
assert.deepEqual(area,highWater());
assert.notEqual(area.campaign,floodgate().campaign);
assert.deepEqual(area.encounter,floodgate().encounter);
const can=(p,verb,id)=>P.options(area,p).some(row=>row.verb===verb&&row.id===id);
const reject=(r,action)=>{
 const p=r.slot.play,before=structuredClone(p);
 assert.throws(()=>P.step(area,p,P.request(area,p,action),r.board));
 assert.deepEqual(p,before);
};
async function checkRestore(r){
 const save=await V.backup(r.slot);
 assert(!V.needsPassword(save));
 await assert.rejects(V.restore(save,undefined,[floodgate()]));
 assert.deepEqual(await V.restore(save,undefined,[area]),r.slot);
}
async function evacuate(withdraw){
 const r=session(area,7,{cold:true});
 const original=r.slot.play;
 assert(!can(original,'go','refuge')&&!P.scene(area,original).links.length);
 reject(r,{verb:'finish',id:'evacuate'});
 r.story('talk','ivo');
 if(withdraw){
   r.begin();assert.equal(engage(r,{retreat:true}),'withdrawal');
   assert.equal(r.board.foe.hp,25);r.leave();
 }
 const board=structuredClone(r.board);
 assert.equal(P.scene(area,r.slot.play).links.length,1);
 r.story('go','refuge');
 assert.deepEqual(r.slot.play.at,{hero:'hayloft',ally:'quay'});
 reject(r,{verb:'talk',id:'ivo'});
 r.story('talk','bea');r.story('go','refuge');
 assert(!r.slot.play.known.ally.includes('shelter'));
 assert(can(r.slot.play,'finish','evacuate'));
 reject(r,{verb:'finish',id:'market'});
 r.story('finish','evacuate');await checkRestore(r);
 r.story('cancel');assert.equal(r.slot.play.ending,null);
 r.story('finish','evacuate');r.story('confirm');r.story('talk','ivo');
 assert.match(r.slot.play.history.at(-1).line,/last cart/);
 reject(r,{verb:'finish',id:'evacuate'});
 r.story('go','refuge');r.story('talk','bea');r.story('go','refuge');
 const final=r.slot.play;
 assert.equal(final.ending,'evacuate');assert(!final.cleared&&!final.encounter);
 assert(!final.history.some(h=>h.action.verb==='victory'));
 assert(![...final.known.hero,...final.known.ally].includes('power-restored'));
 assert.deepEqual(r.board,board);assert.deepEqual(final.owners,original.owners);
 assert.deepEqual(final.rolls,[]);
 if(board){
   r.begin();assert.deepEqual(r.board,board);r.leave();
 }else assert.equal(r.board,null);
 await checkRestore(r);
 console.log('PASS',withdraw?'retreat then rescue':'rescue without a fight',r.actions.length,
   'commands. One ending, no combat award, unchanged map, witnesses, gear and no additional rolls. Pending and finished saves round-trip.');
}
(async()=>{
 console.log('Public import SHA-256',area.digest);
 await evacuate(false);await evacuate(true);
 const combat=journey(7,{area,cold:true,ending:'market',detour:true});
 assert.equal(combat.slot.play.ending,'market');
 assert(!combat.slot.play.known.hero.includes('shelter'));
 assert.equal(combat.slot.play.history.filter(e=>e.action.verb==='victory').length,1);
 assert.deepEqual(combat.board.effects.map(e=>e.outcome),['victory','victory']);
 await checkRestore(combat);
 console.log('PASS same import, same initial seed,',combat.actions.length,'commands, both victories and one return credit. Independent endings, no transfer of learned shelter fact.');
})().catch(e=>{console.error(e);process.exitCode=1});
