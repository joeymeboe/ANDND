'use strict';
// Compare verified reader states on the versioned, noncombat introduction.
// A projection is used only to compare arrivals. It cannot restore a play.
const {Area:A,AreaPlay:P}=require('../game-runtime.cjs');
const {check,digest}=require('../rules-expansion/record.cjs');
const signature=x=>digest(A.canonical(x));
const groups={
 identity:['campaign','area','version','digest','writer','epoch','play'],
 party:['actor','grouped','at','positions'],
 resources:['owners'],
 knowledge:['known','memory'],
 clock:['tick','scheduled','cancelled'],
 world:['ending','ended','encounter','cleared'],
 pending:['pending'],
 grants:['attempts','sharedRoutes'],
 random:['seed','rng','random']
};
function project(a,s){
 check(!a.clock&&!a.journey&&!a.people.some(p=>p.reactions)&&!s.encounter&&!s.cleared&&s.digest===a.digest);
 const result={},keys=Object.keys(s);
 const pick=(k)=>{check(keys.includes(k));keys.splice(keys.indexOf(k),1);return s[k]};
 for(const [name,fields] of Object.entries(groups)){
   result[name]=Object.fromEntries(fields.map(k=>[k,pick(k)]));
 }
 // Retain exact attribution even when a later report yields the same fact.
 result.knowledge.reports=s.history.filter(h=>h.action.verb==='report').map(h=>[h.actor,h.audience,h.action.fact]);
 result.pending.owner=s.pending?[s.writer,s.epoch,s.actor]:null;
 result.grants.remaining=a.events.filter(e=>e.on==='check').flatMap(e=>['hero','ally'].flatMap(k=>
    s.known[k].includes(e.fact)||s.attempts.includes(k+'/'+e.id)?[]:[[k,e.id]]));
 check(A.canonical(keys.sort())===A.canonical(['history','revision','rolls']));
 return structuredClone(result);
}
function compare(a,left,right){
 const x=project(a,left),y=project(a,right);
 const different=Object.keys(groups).filter(k=>signature(x[k])!==signature(y[k]));
 const journal=s=>signature([s.history,s.revision,s.rolls]);
 if(!different.length)for(const role of ['hero','ally']){
   check(signature(P.options(a,left,role))===signature(P.options(a,right,role)));
 }
 return {different,sameHistory:journal(left)===journal(right)};
}
module.exports={project,compare,signature};
