'use strict';
// Reconcile old consumers without issuing independent approvals.
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs');
const u='private/architecture-audit/5.4/ui/',read=n=>JSON.parse(fs.readFileSync(u+n+'.json'));
const prior=read('before-class-activation/intent'),current=read('intent'),base=read('check-status'),plus=read('additional'),review={},checks={...base.checks,...plus};
A.equal(Object.keys(checks).length,596);
const groups=[
 ['historical automated play harness','Ferry or linked AreaStore autoplay and scripted journeys','Revision ordering, deterministic restart, ownership and slot isolation','offline-sync-worker world75-journey-slots'],
 ['authenticated control and witness','AreaPlay decision prompt, NPC dialogue or trial command','Consent, stale decisions, visible evidence and actor attribution','dm-desktop production-dm-projection43 production-dm-skills41 combat-projection'],
 ['class rules, attacks and reactions','Detached Square or AreaPlay action pipeline','Earned options, correct pools, actor seat, reactions and refusal','production-casting25 classes-board44 combat-projection spell-cases production-powers43'],
 ['authored route, map, progression and renewal','Historical title coordinates and old transfer protocol','Legal two-way traversal, visibility, recovery and clock consequences','movement-ownership house42-scenes'],
 ['historical archive and versioned import','Prior binaries, historic Android UI and AreaStore writer','Preserve prior slots, authentically read prior states, reject corrupt inputs and wrong versions','world75-journey-slots offline-pack-install loading-checkpoints'],
 ['clock, travel and interruption','Detached title clock and transfer result','Charge actual elapsed time once, reject interrupted or stale history','overnight-buffs spell-world/field-clocks'],
 ['source-bound eligibility and geography','Old title traversal and source-derived AreaPlay rehearsals','Reject unauthorised links and source leakage, preserve payment and passage semantics','house42-reports movement-ownership']
];
const count={};
for(const [family,retire,keep,ids] of groups){
 const comparators=ids.split(' ').map(k=>'tests/'+k+'.cjs').filter(k=>checks[k]?.status==='passed').map(k=>({id:k,proof:checks[k].proof??base.claims[k].proof}));
 const rows=prior.summary[family];A(rows);
 for(const id of rows){
  const before=prior.direct[id],now=current.direct[id],record=checks[id];
  const status=record.status==='passed'?'scoped execution':!now?'changed caller, evidence pending':record.covered?'partial scope, residual calls':'unresolved consumer';
  const labels=fs.readFileSync(id,'utf8').split('\n').flatMap((s,i)=>{const m=s.match(/^\s*(?:test|it|describe)\(['"`]{1}([^'"`]{4,120})/);return m?[{line:i+1,title:m[1]}]:[]});
  review[id]={family,retire:retire+' via '+before.methods.join(', '),keep,labels,priorNegativeAndCheckLines:before.controls,prior:before.source,current:record.source,stillCalled:now?.methods||[],status,scope:record.reason,comparators};
  count[status]=(count[status]||0)+1;
 }
}
A.equal(Object.keys(review).length,121);
const images={};
for(const width of [320,390])for(const name of 'entry trained trained-resume hero-choices ally-choices narration actions review recovery credits'.split(' '))images['startup-'+width+'/'+name]='Shared creator, selected seat, disclosure, training and cold resume';
for(const name of 'guards powder jugs vials smith forge mage finish'.split(' '))images['rooms-390/'+name]='Single synthetic campaign checkpoints. Finish is the standard terminal recap.';
for(const name of ['mage','invert','smoke'])images['rooms-320/'+name]='Combat visibility and actor visual state';
for(const name of ['current','previous'])images['backup-320/'+name]='Explicit read-only export';
for(const [name,scope] of Object.entries(images))images[name]={scope,sha:hash(fs.readFileSync(u+name+'.png'))};
const results={count,measured:Object.values(checks).filter(x=>x.status==='passed').length,review,images,excluded:['startup-320/diagnostic','rooms-320/finish','other unlisted exploratory screenshots'],limits:'Historical fixtures and obsolete commands are not promotion requirements. Comparator links point to actual narrower proofs for reviewer use, never automatic supersession. Source drift or an absent direct call is not a pass. Images attest to the observed UI checkpoints and not later class changes.'};
fs.writeFileSync(u+'review.json',JSON.stringify(results,null,1));console.log(count,results.measured,Object.keys(images).length);
