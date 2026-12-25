'use strict';
// Factual scopes. A relevant synthetic proof cannot retire a historical obligation.
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const base='private/architecture-audit/5.4/',out=base+'ui/';
const read=p=>JSON.parse(fs.readFileSync(base+p+'.json')),save=(p,o)=>fs.writeFileSync(out+p+'.json',JSON.stringify(o,null,1));
const impact=read('ui/impact-audit'),criteria=read('ui/criteria'),grants=read('ui/grants'),earned=read('ui/earned'),e=read('ui/executions'),aliases=read('ui/aliases'),bind=read('ui/bindings');
const uniq=a=>[...new Set(a)].sort(),field=(k)=>uniq(earned.rows.flatMap(r=>r[k]));
A.equal(earned.grants,e.grants);A.equal(aliases.source,hash(fs.readFileSync(out+'earned.json')));
A(!e.errors.length&&!aliases.errors.length);
const all=field('actions'),holds=field('held'),modes=uniq(earned.rows.flatMap(r=>r.psi.flatMap(p=>p.supported)));
const loaded=uniq([...all,...modes]),runs=[...e.runs,...aliases.samples.filter(x=>x.stage==='committed')];
const keys=uniq(runs.map(x=>x.id)),held=loaded.filter(k=>holds.includes(k)),unproved=loaded.filter(k=>!keys.includes(k)&&!holds.includes(k));
const pending=aliases.samples.filter(x=>x.stage==='menu');
const checks={},claims={},direct={},count={},findings={};
const covers=[
 ['inventory','dispositions'],['inventory','checks'],['inventory','grid'],['inventory','wire54'],['inventory','client-review'],['inventory','superseded'],['code','checks'],['code','incremental'],['ui','checks'],['ui','safe-cases'],['ui','camera'],['ui','probes']
];
for(const [who,what] of covers)for(const [id,item] of Object.entries(read(who+'/'+what))){
 A.equal(item.criterion,criteria[id].criterion);
 const status=item.status,proof=item.proofFile;
 if(what==='incremental'&&status!=='passed')continue; // Proposed replacements require a separate scoped review.
 if(status==='passed'||status==='superseded'){
   A(proof.startsWith(base+who+'/'));
   const b=fs.readFileSync(proof);A.equal(hash(b),item.proof);
   const parsed=JSON.parse(b);A.equal(parsed.id,id);A(parsed.verified&&parsed.observed);
   if(parsed.source)A.equal(parsed.source,hash(fs.readFileSync(id)),id);
 }
 if(!claims[id]||claims[id].status!=='passed')claims[id]={...item,who};
}
for(const [id,row] of Object.entries(claims))if(row.status==='superseded'){
 A.equal((claims[row.replacement]??read('ui/additional')[row.replacement])?.status,'passed',id+' replacement '+row.replacement);
}
const intents=[
 ['historical archive and versioned import','production-legacy-focus production-visit-transfer production-reader26 production-session-capacity40 production-dm-capacity40 production-dm-verification40 production-dm-session40 production-journeys40 production-return40 production-vault27 production-picker31 production-mobile37 production-player37 production-return37 production-return37-local world-board40 world-package37 production-android-storage31 production-source/android-bound31 production-source/android-outcomes31 production-source/android-reader31 production-source/android-returns31'],
 ['class rules, attacks and reactions','house-class-coverage43 production-ancestry43 production-casting43 production-combat43 production-loadout43 production-orb43 production-party-matrix43 production-rogue41 production-sanctuary43 production-two-casters43 production-weapon-profile43 production-creator41 production-paired-map43 production-combat production-initiative production-interrupts production-reaction31 production-shove31 spell-world/encounter spell-phone-flow square-mage-hand magic-phone production-board40 production-rules-fatigue production-rules-register production-rules production-rules-trial production-training31 production-dm-training31 production-tools31'],
 ['authenticated control and witness','dm-link-contract overnight-paired production-decision-equivalence production-dm-atomic31 production-dm-decisions-camp production-dm-decisions-replay production-dm-decisions-state production-dm-decisions production-dm-dialogue production-dm-trial-reader production-dm-trial production-witness-party production-witness39 production-party-story npc-story-ui npc-story-loss-ui'],
 ['clock, travel and interruption','production-dm-clock production-camp-ui26 production-camp26 production-duration production-high-water production-travel26 production-travel26.clock production-boundaries26 production-mill-bell production-mixed25 production-source/outcome-clock-cluster production-source/outcome-clock-writers production-source/outcome-ledger'],
 ['historical automated play harness','autoplay-handoff autoplay-next autoplay-slots autoplay'],
 ['authored route, map, progression and renewal','intro-loop36 linked-campaign linked-rules lockhouse-geometry production-chart36 production-dm-furnished production-dm-hazards31 production-dm-visits production-furnishings production-held31 production-intro37-owner production-journey production-routes production-wharf37 production-world-post room-layout world-continuations37 world-discovery35']
];
const map=Object.fromEntries(intents.flatMap(([title,list])=>list.split(' ').map(name=>['tests/'+name+'.cjs',title])));
const summary={};
for(const [path,c] of Object.entries(criteria)){
 const s=impact.reports[path],claim=claims[path];
 const status=claim?.status||'open';
 const directMethods=uniq(impact.facts[path].missing.filter(x=>x.invoke).map(x=>x.target+'.'+x.member));
 const row=checks[path]={owner:claim?.who||'ui',criterion:c.criterion,status,queue:c.queue,kind:s.category,source:hash(fs.readFileSync(path)),covered:claim?.proofFile||null,reason:claim?.reason||c.proof?.open||s.category};
 if(claim?.source&&claim.source!==row.source)row.status='source drift';
 if(directMethods.length){
  const family=map[path]||(path.includes('/production-source/')?'source-bound eligibility and geography':null);
  A(family,path);
  const controls=fs.readFileSync(path,'utf8').split('\n').flatMap((line,i)=>/\b(?:assert|reject|throws|refuse|deny|test|blocked)\b/.test(line)?[i+1]:[]);
  const legacy=directMethods.filter(k=>/^(Square|AreaPlay|AreaStore|DMTactics|DMNarrator|DMLink)\./.test(k));
  direct[path]={family,methods:legacy,controls,source:row.source,owner:row.owner,
   disposition:'Replace the obsolete caller while retaining independent assertions. No whole-file waiver.',
   specific:claim?.reason||c.proof?.open||null};
  (summary[family]??=[]).push(path);
 }
 count[row.status]=(count[row.status]||0)+1;
 (findings[c.criterion]??=[]).push(path);
}
const current=Object.values(checks).filter(x=>x.status!=='passed');
const profile={defaultProfiles:earned.rows.length,actions:all,modes,held,featuresAlsoHeld:holds.filter(k=>!held.includes(k)),commands:keys,completed:loaded.filter(k=>keys.includes(k)),unproved,
 menuOnly:uniq(pending.map(x=>x.id)).filter(k=>!keys.includes(k)),
 unbound:earned.rows.flatMap((r,i)=>r.offers.filter(x=>!x.control).map(x=>[i,x.key])),
 labels:Object.entries(bind.rows).filter(([,r])=>r.kind==='story input').map(([k])=>k),
 overlaps:Object.entries(bind.rows).filter(([,r])=>r.roles.length>1).length,
 activatedOutsideProfile:keys.filter(k=>!loaded.includes(k)),
 limits:'Each admitted default grants a profile at two levels. Context, reactions, passives, specific targets and alternative builds still matter. A menu opening is not a completed use. Direct uses do not prove every effect or target. Outcomes require independent review.'};
save('exposure',profile);save('intent',{summary,direct});
const result={count,open:current.length,distinctCriterionSets:Object.keys(findings).length,openCriterionSets:uniq(current.map(x=>x.criterion)).length,directInvocations:Object.keys(direct).length,methodFamilies:uniq(Object.values(direct).flatMap(x=>x.methods)).length,summary:Object.fromEntries(Object.entries(summary).map(([k,v])=>[k,v.length]))};
save('check-status',{result,claims,checks});console.log(result,all.length,modes.length,held.length,profile.completed.length,unproved.length,profile.unbound.length);
