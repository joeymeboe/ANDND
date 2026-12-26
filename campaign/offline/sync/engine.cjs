'use strict';
// Reader 41 owns every gameplay decision. Both peers rebuild from its state,
// exact seed, current rules and legal choice. No phone-authored effects.
const {Area:A,Characters:C,DMLink:L}=require('../../game-runtime.cjs');
const rules=require('../../../game/optional-rules.js');
const effects=require('../../session-effects43.cjs');
const decision=require('../../decision-stamp.cjs');
const {check,token,sha,hash,integer,keys}=require('./common.cjs');
const equal=(a,b)=>A.canonical(a)===A.canonical(b);
const starting=s=>Object.fromEntries(Object.entries(s.initialRules?.values??{}).filter(([k])=>k==='carry'||k==='racialFeat'));
function bind(dm,generation,cache=new Map()){
 check(sha(generation)&&sha(dm.revision)&&sha(dm.rules)&&dm.ruleEffects===1);
 // A byte-exact House prefix and unchanged reader own the journal.
 // New geography is authenticated separately by each crossing's history.
 const content=require('../pack/read.cjs');
 const scope={v:2,reader:dm.revision,rules:dm.rules,generation:
   generation===content.generation?content.journalGeneration:generation};
 // Reuse only reader-owned frozen state with the exact verified source.
 // Survey readers share the same trusted state registry. Keep verified
 // inputs warm while checking the exact outcome of a pre-update choice.
 function remember(state){
   if(!Object.isFrozen(state))return;
   const head=dm.head(state);
   if(cache.get(head)?.state===state)return;
   cache.delete(head);cache.set(head,{state,source:JSON.stringify(state)});
   if(cache.size>8)cache.delete(cache.keys().next().value);
 }
 function matches(x){return Object.keys(scope).every(k=>scope[k]===x[k])}
 // Each locally issued checkpoint is inspected again on the next step.
 // Retain just the last serialized core. Mutable inputs (including imported
 // records) must still match every byte before reusing the computed digest.
 let lastCore,lastDigest;
 function wrap(play,record,prefs){
   const core={...scope,play,revision:record.revision,snapshot:record.snapshot,prefs};
   const text=JSON.stringify(core);
   if(text!==lastCore){lastDigest=hash(text);lastCore=text}
   return {...core,digest:lastDigest};
 }
 const checkedMembers=new WeakSet();
 function ledger(play,state){

   const out=dm.verifiedEffects?dm.verifiedEffects(state):
     effects.bind({play,edition:dm.revision,rules:dm.rules},h=>dm.resolve(state,h)).rebuild(dm.steps(state));
   check(out.play===play&&out.revision===state.play.revision);
   if(checkedMembers.has(state))return out;
   for(const k of ['hero','ally']){
     const member=dm.member(state,k);C.validate(member);
     check(member.id===k&&member.level===out.actors[k].level&&
       equal(member.advances??[],out.events.filter(e=>e.kind==='claim'&&e.target===k).map(e=>e.data)));
   }

   checkedMembers.add(state);
   return out;
 }
 // A locally staged next step already has the immutable, reader-issued
 // ledger. Imported copies still need the complete comparison.
 function sameEffects(play,state,saved){
   const expected=ledger(play,state);
   return expected===saved||equal(expected,saved);
 }
 function inspect(cp){
   const {play,snapshot:s,prefs,revision}=cp;
   check(matches(cp)&&token(play)&&integer(revision)&&s.play===play&&s.adapter===scope.reader&&
     sha(s.head)&&cp.digest===wrap(play,cp,prefs).digest&&integer(prefs.revision)&&prefs.v===1&&
     equal(prefs.values,rules.normalize({v:1,values:prefs.values}).values));
   keys(s,['play','adapter','head','state','draft','effects'],['initialRules']);
   if(s.initialRules)check(equal(s.initialRules,rules.normalize(s.initialRules)));
   if(!prefs.revision)check(equal(prefs.values,s.initialRules?.values??{}));
   const prior=cache.get(s.head);
   const state=dm.restore(prior&&(prior.state===s.state||prior.source===JSON.stringify(s.state))?prior.state:s.state,s.head);
   check((!Object.hasOwn(state.play,'campaign')||state.play.campaign==='mine')&&
     state.play.play===play&&state.play.revision===revision&&equal(state.play.partyBuild,s.draft)&&
     equal(state.play.creationRules,starting(s))&&sameEffects(play,state,s.effects));
   const projected=dm.psiState?dm.psiState(state,!!prefs.values.triplePsi,!!prefs.values.tripleMoxie):state;
   const view=dm.view(projected,prefs.values.quickRitual===true?1:undefined);
   check(view.head===s.head);
   const stamp=decision(L.digest([play,revision,s.head]),prefs.revision);
   remember(state);return {state:projected,view,stamp,original:state};
 }
 function apply(cp,q,spatial=true){
   const {play,width,operation}=q,base=['op','play','width','operation'];
   check(token(play)&&token(operation)&&[320,390].includes(width));
   let state,snapshot,prefs,actor,revision;
   if(q.op==='new'){
     keys(q,[...base,'draft','seed'],['optionalRules','campaign']);
     check(!Object.hasOwn(q,'campaign')||q.campaign==='mine');
     check(!cp&&q.draft.creator===2&&integer(q.seed)&&q.seed<=0xffffffff);
     snapshot={play,adapter:scope.reader,draft:q.draft};
     if(Object.hasOwn(q,'optionalRules'))snapshot.initialRules=rules.normalize(q.optionalRules);
     prefs={v:1,revision:0,values:snapshot.initialRules?.values??{}};
     C.house43.checkParty(q.draft,starting(snapshot));
     state=dm.start({play,seed:q.seed,partyBuild:q.draft,creationRules:starting(snapshot),...(q.campaign?{campaign:q.campaign}:{})});
     check(state.play.campaign===q.campaign);
     actor=dm.view(state).actor;revision=0;
   }else{
     check(cp&&cp.play===play);
     const prior=inspect(cp),v=prior.view;
     actor=v.actor;prefs=cp.prefs;
     check(prior.stamp===q.stamp);
     if(q.op==='rules'){
       keys(q,[...base,'stamp','values','revision']);
       check(q.revision===prefs.revision&&!v.pending&&!v.paused&&!prior.state.play.fight&&!prior.state.battle?.active);
       const selection=rules.normalize({v:1,values:q.values});
       check(!equal(selection.values,prefs.values));
       return {actor,next:wrap(play,cp,{v:1,revision:prefs.revision+1,values:selection.values})};
     }
     keys(q,[...base,'stamp','choice'],['advance','routine']);
     check(q.op==='choose'&&typeof q.choice==='string'&&[0,1,undefined].includes(q.routine));
     const routine=q.routine!==0,selected=v.actions.filter(a=>a.id===q.choice);
     check(selected.length===1||(!selected.length&&routine&&dm.rollers?.(prior.state).some(p=>p.display.choice===q.choice)));
     const claim=selected[0]?.verb==='advance';
     check(Object.hasOwn(q,'advance')===claim);
     if(claim){
       check(q.advance?.level===cp.snapshot.effects.actors[actor].pending.level);
       const member=dm.member(prior.state,actor);
       C.growth.apply(member,q.advance,prior.state.play.awards?.members?.[actor]);
       C.house43.checkAdvance(member,q.advance);
     }
     check(!dm.carry(prior.state,prefs.values.carry).choices[q.choice]?.blocked);
     state=dm.choose(prior.state,{head:v.head,id:q.choice,...(claim?{advance:q.advance}:{}),
       ...(prefs.values.quickRitual?{quickRitual:1}:{}),...(prefs.values.extendedBuffs?{extendedBuffs:1}:{}),
       ...(prefs.values.triplePsi?{triplePsi:1}:{}),
       ...(prefs.values.tripleMoxie?{tripleMoxie:1}:{}),
       ...(prefs.values.houseLevels?{houseLevels:1}:{}),
       ...(routine&&dm.routine?.(prior.state).includes(q.choice)?{routine:1}:{}),
       ...(prefs.values.carry?{carry:prefs.values.carry}:{})},spatial);
     revision=cp.revision+1;snapshot={...cp.snapshot};
   }
   check(state.play.revision===revision&&revision<=A.maxHistory&&
     (revision<A.maxHistory||!state.play.pending&&!state.play.trip));
   snapshot={play,adapter:dm.revision,head:dm.head(state),state,draft:snapshot.draft,effects:ledger(play,state),
     ...(snapshot.initialRules?{initialRules:snapshot.initialRules}:{})};
   remember(state);return {actor,next:wrap(play,{revision,snapshot},prefs)};
 }
 // Rows already queued by a pre-upgrade phone must still produce their
 // exact recorded digest. Only try the old reader before the first current-version commit.
 let priorEngine;
 function entry(cp,q,expected){
   if(!expected||q.op!=='choose'||!dm.withPreviousSurvey||
      cp?.snapshot.state.play.history.some(cmd=>cmd.survey>=dm.surveyVersion))return resolveEntry(cp,q,expected);
   // Continue in the last recorded survey first. Only a matching complete
   // post-decision digest can select that result. Never downgrade live play.
   let prior;
   try{
     prior=dm.withPreviousSurvey(reader=>{
       priorEngine??=bind(reader,generation,cache);
       return priorEngine.entry(cp,q,expected);
     });
   }catch{/* A new survey may introduce a choice or change its effects. */}
   if(prior?.next.digest===expected)return prior;
   const result=resolveEntry(cp,q,expected);
   check(result.next.digest===expected);
   return result;
 }
 function resolveEntry(cp,q,expected){
   // An old queue can contain an aim point that no longer has any lawful
   // subjects. Try its original menu only for a matching, unmarked branch.
   if(expected&&q.op==='choose'&&dm.withPriorTargets&&cp&&dm.mixedRoster(cp.snapshot.state.play)&&
      !cp.snapshot.state.play.history.some(cmd=>cmd.rosterTargets===1)){
     let prior;
     try{prior=dm.withPriorTargets(reader=>bind(reader,generation,cache).entry(cp,q,expected))}
     catch{/* This can be an aim point introduced by the current rules. */}
     if(prior?.next.digest===expected)return prior;
   }
   let {actor,next}=apply(cp,q);
   // The old Haste transition can satisfy an old queued receipt only.
   // Never reinterpret a newly submitted cast or a marked play.
   if(expected&&next.digest!==expected&&q.op==='choose'&&dm.withPriorEconomy&&
      next.snapshot.state.play.history.at(-1)?.economy58===1&&
      !cp.snapshot.state.play.history.some(cmd=>cmd.economy58===1)){
     const old=dm.withPriorEconomy(reader=>bind(reader,generation).entry(cp,q));
     if(old.next.digest===expected)return old;
   }
   // Pre-update offline actions can select the old creature save only by
   // reproducing the entire queued checkpoint before the first new roll.
   if(expected&&next.digest!==expected&&q.op==='choose'&&dm.withPriorCon&&
      next.snapshot.state.play.history.at(-1)?.rosterCon===1&&
      !cp.snapshot.state.play.history.some(cmd=>cmd.rosterCon===1)){
     const old=dm.withPriorCon(reader=>bind(reader,generation).entry(cp,q));
     if(old.next.digest===expected)return old;
   }
   // Only a queued digest from before engagement tracking may select
   // the unmarked result. Never downgrade an already marked branch.
   if(expected&&next.digest!==expected&&q.op==='choose'&&dm.withPriorStance&&
      next.snapshot.state.play.history.at(-1)?.stance===1&&
      !cp.snapshot.state.play.history.some(cmd=>cmd.stance===1)){
     const old=dm.withPriorStance(reader=>bind(reader,generation).entry(cp,q));
     if(old.next.digest===expected)return old;
   }
   // Only the exact queued checkpoint can select the earlier split
   // landing. New submissions always finish the validated return together.
   if(expected&&next.digest!==expected&&q.op==='choose'&&dm.withPriorReturn&&
      next.snapshot.state.play.history.at(-1)?.returnTogether===1){
     const old=dm.withPriorReturn(reader=>bind(reader,generation,cache).entry(cp,q));
     if(old.next.digest===expected)return old;
   }
   // A pre-expansion exterior confirmation must reproduce the exact old
   // recorded digest. Never select that reader for a fresh choice.
   if(expected&&next.digest!==expected&&q.op==='choose'&&dm.withPriorContent&&
      !cp.snapshot.state.play.journey&&next.snapshot.state.play.history.at(-1)?.worldRevision){
     const old=dm.withPriorContent(reader=>bind(reader,generation).entry(cp,q));
     if(old.next.digest===expected)return old;
   }
   // A pre-upgrade phone may have queued an unpositioned group trigger
   // or the original landing. Only an exact replay hash can select it.
   const version=next.snapshot.state.play.history.at(-1)?.spatial;
   if(expected&&next.digest!==expected&&q.op==='choose'&&version){
     for(const mode of version===2?[1,false]:[false]){
       const legacy=apply(cp,q,mode);
       if(legacy.next.digest===expected){next=legacy.next;break}
       if(!legacy.next.snapshot.state.play.history.at(-1)?.spatial)break;
     }
   }
   const row={q,actor,base:cp?.digest??null,after:next.digest,revision:next.revision,ruleRevision:next.prefs.revision};
   return {row,next};
 }
 return {scope,matches,wrap,inspect,entry};
}
module.exports={bind};
