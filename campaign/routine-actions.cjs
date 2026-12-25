// Reader 8. These predicates only narrow the trusted, current House offers.
// No marker, rendered label, sender or model can create an eligible offer.
'use strict';
const {canSee,tag}=require('./dm-house-events43.cjs');
const {available}=require('./dm-house-rooms43.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const exact=(o,fields)=>o&&Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k));
const rule='at dc grant label line minutes needs on once op person skill source visual who'.split(' ');
const item='aging at gp label source units'.split(' ');
function local(s,x,c){
  const a=x.rules.actions[c.key],k=s.actor,m=s.members[k];
  if(!exact(a,rule)||c.op!=='interact'||c.mode!==null||a.op!==c.verb||a.at!==m.place||
     !x.rules.rooms[m.place]?.rules.includes(c.key)||a.label!==c.label||a.dc!==0||
     a.minutes!==0||a.on!==''||a.person!==null||a.skill!==''||a.visual!==true||
     a.who!=='present'||!available(s,m,k,c.key,a,x))return false;
  if(a.op==='inspect')return a.once==='actor'&&!a.grant;
  if(a.op!=='take'||a.once!=='world'||!a.grant||c.key!=='take-'+a.grant)return false;
  const grant=x.rules.items[a.grant];
  return exact(grant,item)&&grant.at===m.place&&Number.isSafeInteger(grant.units)&&grant.units>0&&
    a.label.toLowerCase()==='take '+grant.label.toLowerCase();
}
function ids(s,x,head,offers,shown){
  const k=s.actor;
  if(!['hero','ally'].includes(k)||s.members[k].status!=='alive'||s.pending||s.fight||
     s.withdrawn||s.ending||s.pursuit||s.world.returning||s.world.rider||s.aidRecovery||
     Object.values(s.doors).some(d=>d.lever)||!canSee(s,k))return [];
  const result=[];
  for(const c of offers){
    if(!['take','inspect'].includes(c.verb)||typeof c.key!=='string')continue;
    const {id,...terms}=c;
    if(!exact(terms,['op','key','label','verb','mode'])||tag([head,terms])!==id||
       shown.filter(a=>a.id===id||a.label===c.label).length!==1||
       !shown.some(a=>equal(a,c)))continue;
    if(c.op==='gate'?c.mode==='observe'&&c.verb==='inspect'&&c.label==='Examine the open passage':
       local(s,x,c))result.push(id);
  }
  return result;
}
// Separate disclosure policy. A public proof for the named pilot is not a
// license to copy arbitrary campaign text or other inventory labels.
function suggestion(view,eligible){
  const label='Take wine glasses',rows=view.actions.filter(a=>a.label===label);
  if(rows.length!==1||rows[0].verb!=='take'||!eligible.includes(rows[0].id))return;
  return {
    fact:{subject:'glasses',predicate:'available',value:true,text:'You can take the wine glasses.'},
    action:{subject:'glasses',choice:rows[0].id,verb:'take',label}
  };
}
module.exports=Object.freeze({ids,suggestion});
