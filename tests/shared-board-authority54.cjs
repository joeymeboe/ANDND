// Public command boundary. No experimental controllers and no client-supplied board.
'use strict';
const A=require('node:assert/strict'),C=require('../campaign/game-runtime.cjs').Characters,K=C.house43.creator;
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs'),open=()=>require('../campaign/dm-house43.cjs').open();
const dm=open(),cold=open(),play='a'.repeat(32),seed=7;
const partyBuild=K.party(K.defaults('pugilist'),K.defaults('wizard'));
const input={partyBuild,play,seed};
for(const params of [input,{...input,campaign:'mine'}]){
 const q=structuredClone(params),s=dm.start(q),h=dm.head(s);
 q.partyBuild.name='Edited later';
 A.deepEqual(s.play.partyBuild,partyBuild);
 A.equal(s.play.sheets.hero.cls,'pugilist');A.equal(s.play.sheets.ally.cls,'wizard');
 for(const slot of ['hero','ally']){
   const a=s.play.sheets[slot];A.equal(a.level,1);
   for(const patch of [{level:5},{hp:900},{custom:null},{cls:'fighter'},{cls:'unknown'}]){
    const d=structuredClone(params);Object.assign(slot==='hero'?d.partyBuild:d.partyBuild.ally,patch);
    A.throws(()=>dm.start(d));
   }
 }
 A.deepEqual(cold.restore(structuredClone(s),h),s);
 const prior=structuredClone(s);
 prior.play.sheets.hero.hp++;A.throws(()=>cold.restore(prior,h));
}
const f=fixture(input,dm);f.train();f.resume();
for(const slot of ['hero','ally'])A.equal(f.state.play.sheets[slot].level,5);
const before=dm.head(f.state);
f.reach('mine-den-patrol-charge');A(f.state.play.fight);
const head=dm.head(f.state);
A.notEqual(before,head);
A.deepEqual(cold.restore(structuredClone(f.state),head),f.state);
const action=f.offers().find(a=>a.target?.action==='end');A(action);
const cmd={id:action.id,head},s=structuredClone(f.state);
A.throws(()=>dm.choose(f.state,{...cmd,head:before}));
A.throws(()=>dm.choose(f.state,{...cmd,actor:'ally'}));
A.deepEqual(s,f.state);
const next=dm.choose(f.state,cmd);A.throws(()=>dm.choose(next,cmd));
A.deepEqual(cold.restore(structuredClone(next),dm.head(next)),next);
console.log('Shared House and Mine roster, forged drafts for either member, earned levels, cold combat and stale or injected actions passed.');
