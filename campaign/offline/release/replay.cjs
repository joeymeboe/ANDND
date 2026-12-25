'use strict';
// Desktop-only import. A choice hash is valid only against the particular
// head that offered it. Never transplant hashes, advance rolls or edit a
// stored party to make replay pass.
const {isDeepStrictEqual:equal}=require('node:util');
const effects=require('../../session-effects43.cjs');
const {keys}=require('../sync/common.cjs');
function requireMatch(ok,stage){
 if(!ok)throw Object.assign(Error('Conversion refused.'),{stage});
}
function equivalent(source,next){
 const {history, ...prior}=source.play;
 const {history:other,creationRules,...after}=next.play;
 requireMatch(equal(creationRules,{})&&history.length===other.length,'creation');
 if(!equal(prior,after)){
   const different=Object.keys({...prior,...after}).filter(k=>!equal(prior[k],after[k]));
   const allowed=Object.keys(prior).filter(k=>/^[a-zA-Z]+$/.test(k));
   requireMatch(false,'saved state mismatch in '+different.map(k=>allowed.includes(k)?k:'additional field').join(','));
 }
}
function ledger(dm,state){
 const play=state.play.play;
 return effects.bind({play,edition:dm.revision,rules:dm.rules},h=>dm.resolve(state,h)).rebuild(dm.steps(state));
}
function replay(source,target,record){
 const {snapshot:s,revision}=record;
 keys(s,['play','adapter','head','state','draft','effects'],['initialRules']);
 requireMatch(source.revision===s.adapter&&target.ruleEffects===1,'readers');
 const original=source.restore(s.state,s.head),p=original.play;
 requireMatch(p.play===s.play&&revision===p.revision&&equal(p.partyBuild,s.draft)&&
   equal(ledger(source,original),s.effects),'source proof');
 const start={play:p.play,seed:p.seed,partyBuild:s.draft};
 let before=source.start(start),after=target.start({...start,creationRules:{}});
 equivalent(before,after);
 for(const cmd of p.history){
   // Require a single exact action at each step. Do not use list position,
   // fuzzy label matching or assume that the available actions are identical.
   const offer=source.scene(before).actions.filter(c=>c.id===cmd.id);
   requireMatch(offer.length===1,'old offer');
   const {id,...action}=offer[0];
   const matches=target.scene(after).actions.filter(({id,...other})=>equal(action,other));
   requireMatch(matches.length===1,'new offer');
   before=source.choose(before,{...cmd,head:source.head(before)});
   after=target.choose(after,{...cmd,head:target.head(after),id:matches[0].id});
   equivalent(before,after);
 }
 requireMatch(equal(before,original)&&source.head(before)===s.head,'source replay');
 const rebuilt=ledger(target,after);
 const events=e=>e.events.map(({id,...row})=>row);
 requireMatch(equal(events(rebuilt),events(s.effects))&&equal(rebuilt.actors,s.effects.actors),'award replay');
 const snapshot={...s,adapter:target.revision,head:target.head(after),state:after,effects:rebuilt};
 return {revision,snapshot};
}
module.exports={replay,requireMatch};
