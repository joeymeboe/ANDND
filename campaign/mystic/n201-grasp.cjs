'use strict';
const {fields,check,integer}=require('../rules-expansion/record.cjs');
const M=require('../character-build/mystic/index.cjs'),E=require('./effects.cjs');
const {X}=require('./n184-avatar.cjs');
const id='mastery-of-force',mode='grasp-boost';
function current(ctx,s,p){
 const a=s.seats[p.actor],victim=s.seats[p.target];
 check(a&&victim&&p.actor!==p.target&&s.active===p.target&&X.active(s,p.actor)&&X.active(s,p.target)&&
   X.near(s,p.actor,p.target,60)&&a.concentration?.mode==='grasp'&&a.concentration.school===p.link&&
   a.concentration.until>s.clock&&s.school.rows.some(r=>r.mode==='grasp'&&r.owner===p.actor&&
     r.link===p.link&&r.targets.length===1&&r.targets[0]===p.target));
 const sheet=ctx.learned(s,p.actor);
 check(sheet.learning.disciplines.includes(id));
 return sheet;
}
function price(ctx,s,p,o){
 fields(o,['verified','actor','target','kind','sourceRevision','link','revision','cost','allowed','event']);
 check(o.kind==='grasp-answer'&&o.allowed===true&&o.verified===true&&o.event===false&&
  o.actor===p.actor&&o.target===p.target&&o.revision===p.sourceRevision+1&&o.link===p.link&&
  o.sourceRevision===p.sourceRevision&&integer(o.cost,0,s.seats[p.actor].psi));
 const sheet=current(ctx,s,p);
 if(o.cost===0)return 0;
 const use=M.powers.preview(sheet,{id,mode,cost:o.cost});
 check(use.requiresMode==='grasp'&&!use.reasons.length&&use.timing==='escape-contest'&&
   use.info.effect.checkBonus===o.cost);
 return use.info.effect.checkBonus;
}
function contest(ctx,s,p,bonus,draw){
 const v=p.target,k=p.actor,skill=p.skill;
 const roll=X.roll(s,v,{kind:'check',mod:ctx.learned(s,v).profile.skillBonuses[skill],dc:p.dc},skill,ctx.P,draw);
 const contest=X.roll(s,k,{kind:'check',mod:s.seats[k].attack+bonus,dc:roll.total},'grasp',ctx.P,draw);
 const escaped=roll.total>contest.total;
 roll.dc=contest.total+1;roll.passes=escaped;
 return {roll,contest,escaped,bonus};
}
function start(ctx,s,o,guard){
 fields(o,['actor','kind','event','revision','verified','mode','owner','link','skill','allowed','contest','contestDice']);
 const target=o.actor,a=s.seats[target];
 check(o.mode==='grasp'&&o.allowed===true&&o.contest===true&&s.revision<511&&!s.pending&&a&&!a.used.includes('action')&&
  ['Athletics','Acrobatics'].includes(o.skill)&&Array.isArray(o.contestDice));
 const p={kind:'grasp',actor:o.owner,target,skill:o.skill,link:o.link,sourceRevision:s.revision};
 current(ctx,s,p);p.dc=s.seats[p.actor].dc;
 // Ensure every choice can finish with the same recorded dice. Probe the shape
 // with neutral values on a copy. No die or total appears in a preview.
 let i=0;
 contest(ctx,structuredClone(s),p,0,sides=>{check(integer(o.contestDice[i++],1,sides));return 1});
 check(i===o.contestDice.length);
 const prices=new Set();
 for(const option of Object.values(ctx.offers)){
   if(option.kind!=='grasp-answer'||option.revision!==s.revision+1)continue;
   try{guard(s,option);price(ctx,s,p,option);prices.add(option.cost)}catch{/* Suppress unavailable prices. */}
 }
 check(prices.has(0)&&prices.size>1);
 a.used.push('action');s.pending=p;return {pending:true};
}
function answer(ctx,s,o){
 const p=s.pending;
 check(p?.kind==='grasp'&&p.sourceRevision+1===s.revision&&s.seats[p.target].used.includes('action'));
 const bonus=price(ctx,s,p,o),paid=o.cost,a=s.seats[o.actor];
 const quote={actor:o.actor,id,mode:paid?mode:'decline',timing:'escape-contest',paid,asPsi:paid,before:a.psi,
  after:a.psi-paid,recovery:false,replacing:null,school:{bonus,skill:p.skill,sourceRevision:p.sourceRevision}};
 return {quote,apply(){
   const origin=ctx.offers[s.entries[p.sourceRevision].command.offer];
   const stream=E.drawStream({dice:origin.contestDice}),result=contest(ctx,s,p,bonus,stream.draw);
   stream.done();
   if(result.escaped)ctx.end(s,o.actor);
   if(paid){a.psi-=paid;result.psiSpent={actor:o.actor,offerRevision:o.revision,id,mode,amount:paid}}
   delete s.pending;return {quote,result};
 }};
}
module.exports={start,answer};
