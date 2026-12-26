'use strict';
// Start with a fresh public party and use only authenticated reader offers.
const assert=require('node:assert/strict'),path=require('node:path');
const get=n=>require(path.resolve('campaign',n+'.cjs'));
const {fixture}=require(path.resolve('tools/architecture_audit/code/journey54.cjs'));
const {Characters:C}=get('game-runtime'),K=C.house43.creator;
const {bind}=get('offline/sync/engine'),generation='e'.repeat(64);
function approach(){
 const m=K.adjust({...K.defaults('mystic'),picks:{'mystic-order':['exorcist'],'mystic-disciplines':['exp-mastery-of-time']}});
 const f=fixture({partyBuild:K.party(m,K.defaults('pugilist')),seed:7});
 f.train();f.reach('mine-den-patrol-charge');
 const offer=f.offers().find(c=>get('unified-combat').ActionEconomy.isGrant(c.target)&&c.target.key==='ally');
 assert(offer);
 return {f,offer};
}
function check(){
 const {f,offer}=approach(),dm=f.dm;
 const s=dm.choose(f.state,{id:offer.id,head:dm.head(f.state)}),play=s.play.play;
 assert(s.play.pending);
 const engine=bind(dm,generation);
 const cp=engine.wrap(play,{revision:s.play.revision,
  snapshot:{play,adapter:dm.revision,head:dm.head(s),state:s,draft:f.input.partyBuild,effects:dm.verifiedEffects(s)}},{v:1,revision:0,values:{}});
 const {stamp}=engine.inspect(cp);
 const q={op:'choose',play,operation:'1'.repeat(32),width:320,choice:dm.scene(s).actions.find(c=>c.op==='confirm').id,stamp};
const next=engine.entry(cp,q).next;
assert.equal(next.snapshot.state.play.history.at(-1).economy58,1);
const legacy=dm.withPriorEconomy(old=>bind(old,generation).entry(cp,q).next);
assert.equal(legacy.snapshot.state.play.history.at(-1).economy58,undefined);
assert.notEqual(legacy.digest,next.digest);
assert.equal(engine.entry(cp,q,legacy.digest).next.digest,legacy.digest);
assert.equal(engine.entry(cp,q,'8'.repeat(64)).next.digest,next.digest);
for(const tested of [next,legacy]){
 const fresh=get('dm-house43').open(),reader=bind(fresh,generation);
 const cold=reader.inspect(JSON.parse(JSON.stringify(tested)));
 assert.deepEqual(cold.state,tested.snapshot.state);
}
const forged=structuredClone(next.snapshot.state);
delete forged.play.history.at(-1).economy58;
assert.throws(()=>dm.restore(forged,next.snapshot.head));
assert.throws(()=>engine.entry(cp,{...q,economy58:1}));
console.log(JSON.stringify({grantConfirmed:true,cold:2,queuedPrior:true,wrongDigestFallback:false,forgedInput:false}));
}
module.exports={approach};
if(require.main===module)check();
