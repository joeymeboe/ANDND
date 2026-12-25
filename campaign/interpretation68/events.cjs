'use strict';
const {hash}=require('./source.cjs');
const {abilities,countPattern,number}=require('./vocabulary.cjs');

// Keep the extractor's verb and noun spans intact. The event is a separate
// proposal, cited by clause, with links to the precise underlying evidence.
function describe(row,fields,candidate){
  const of=kind=>fields.filter(f=>f.kind===kind);
  const checks=of('check'),conditions=of('condition');
  if(!checks.length&&!conditions.length)return;
  const predicate=conditions[0];
  const effect=of('effect')[0];
  const trigger=of('trigger')[0];
  const subject=fields.find(f=>f.type==='actor'||f.type==='creature');
  const actor=predicate?.text.match(/^(?:if|unless|when(?:ever)?|after|once) (you)\b/i)?.[1]||
    row.text.match(/^(you)\b/i)?.[1];
  const outcome=predicate?.marker.match(/^on (?:a |the )?(success|failure)$/)?.[1];
  const target=trigger?.target||of('consequence').find(f=>f.target)?.target;
  const blocked=conditions.length>1||checks.length>1||row.alternative||of('reference').some(f=>f.to||f.status==='held');
  return {id:hash(['event',row.id]),kind:'event',area:row.area,section:row.section,role:row.role,
    clause:row.id,text:row.text,refs:row.refs,ranges:row.ranges,links:fields.map(f=>f.id),
    actor:actor?actor.toLowerCase():subject?.id,trigger:trigger?.id,target,
    conditions:conditions.map(f=>f.id),checks:checks.map(f=>f.id),effect:effect?.id,outcome,
    negative:!!predicate?.negative,effectNegative:/\b(no|not|never|nothing|cannot|without)\b|n['’]t\b/i.test(effect?.text||''),
    alternative:row.alternative,blocked,status:candidate&&!blocked?'linked-candidate':'held',
    ...(candidate&&!blocked?{candidate}:{})};
}
function apply(d){
  const byId=new Map(d.facts.map(f=>[f.id,f]));
  const rows=new Map();
  const actions=new Set(d.candidates.filter(c=>c.kind==='action').map(c=>c.id));
  const spans=new Map(d.spans.map(s=>[s.id,s]));
  const questions=new Map();
  for(const issue of d.issues)if(isMechanic(issue))questions.set(issue.clause,issue);
  for(const row of d.facts){
    if(row.kind!=='clause'||!['gm','prose'].includes(row.role))continue;
    if(row.refs.some(id=>spans.get(id).schema))continue;
    const fields=row.links.map(id=>byId.get(id)).filter(Boolean);
    const event=describe(row,fields,actions.has(row.candidate)?row.candidate:undefined);
    if(event)d.facts.push(event);
    const ref=row.refs[0];
    if(!rows.has(ref))rows.set(ref,[]);
    rows.get(ref).push({row,fields,event,issue:questions.get(row.id)});
  }
  for(const p of d.passages){
    if(p.parts.some(part=>spans.get(part.ref).schema))continue;
    const entries=p.parts.flatMap(part=>rows.get(part.ref)||[]);
    if(entries.length)bind(d,p,entries,spans);
  }
  return d;
}
// A bare outcome has no authority outside its own passage. Multiple
// checks, alternatives and unresolved references need an explicit ruling.
function bind(d,p,entries,spans){
  // Do not merge identical bare outcomes when their antecedent is unclear.
  for(const {event,issue} of entries)if(event?.outcome&&issue)issue.group=event.id;
  const checks=entries.flatMap(x=>x.event?.checks||[]);
  const head=entries[0].event;
  if(!p.section||checks.length!==1||!head?.checks.length||head.blocked)return;
  const context=hash([p.section,p.role,p.text]);
  if(entries[0].issue)entries[0].issue.group=hash(['check',head.blocked?head.id:context]);
  const branches=[];
  for(const {event,issue} of entries.slice(1)){
    if(!event?.outcome||event.blocked)break;
    event.checks=[...checks];
    event.links.push(head.id,checks[0]);
    event.prerequisite=head.id;
    branches.push({event,issue});
  }
  if(!branches.length)return;
  // Scope even identical outcome text by its own antecedent. Keep each
  // distinct effect and its references in the review queue.
  for(const {event:branch,issue} of branches){
    if(!issue)continue;
    issue.group=hash(['outcome',context,branch.outcome,branch.text]);
    issue.refs=[...new Set([...head.refs,...branch.refs])];
  }
  promote(d,p,entries,spans);
}
function isMechanic(issue){
  return ['Review encounter or effect','Bind conditional outcome','Confirm exclusions and alternatives'].includes(issue.reason);
}
// Require complete, explicit branches. No implicit DC, skill modifier,
// alternate recipient, repeated attempt, or assumption about a failed roll.
const search=new RegExp('^You search the (deck|crate|barrel|room|floor|shelf|chest|box) with a DC (\\d+) ('+abilities+') check[.;]$','i');
const reward=new RegExp('^On (?:a )?success, you (?:find|gain|receive) ('+countPattern+') (?:rounds? of )?(?:ammunition|ammo)[.;]$','i');
function promote(d,p,entries,spans){
  if(entries.length!==3||entries.some(x=>x.row.candidate||!x.event||x.event.blocked))return;
  const [head,...branches]=entries;
  const win=branches.find(x=>x.event.outcome==='success'),loss=branches.find(x=>x.event.outcome==='failure');
  if(!win||!loss||!/^On (?:a )?failure, nothing happens[.;]$/i.test(loss.row.text))return;
  const attempt=head.row.text.match(search),grant=win.row.text.match(reward);
  if(!attempt||!grant)return;
  const lines=p.parts.map(part=>spans.get(part.ref));
  if(lines.some((s,i)=>s.kind!=='prose'||s.text.slice(0,p.parts[i].offset).trim()))return;
  const prior=d.spans[d.spans.indexOf(lines[0])-1];
  if(prior&&/:\s*$/.test(prior.text))return;
  const check=head.fields.find(f=>f.kind==='check'),quantity=win.fields.find(f=>f.kind==='quantity');
  const dc=+attempt[2],stat=attempt[3].slice(0,3).toLowerCase(),ammo=number(grant[1]);
  if(!Number.isInteger(ammo)||ammo<1||ammo>100||dc<1||dc>40||
    check.dc!==dc||check.stat!==stat||quantity?.value!==ammo)return;
  const clauses=entries.map(x=>x.row.id);
  const issues=d.issues.filter(i=>clauses.includes(i.clause));
  if(issues.length!==3||issues.some(i=>!isMechanic(i))||new Set(issues.map(i=>i.clause)).size!==3)return;
  const action=d.add('action',lines,{area:p.area,section:p.section,clause:head.row.id,
    ranges:entries.flatMap(x=>x.row.ranges),action:'search-'+head.row.id.slice(0,12),
    actor:'active',repeat:'once',label:'Search',check:{dc,stat},effects:[{ammo}],failure:[],
    binding:{subject:attempt[1],check:check.id,amount:quantity.id,success:win.event.id,failure:loss.event.id}});
  for(const fact of [check,quantity,...entries.flatMap(x=>[x.row,x.event])]){
    fact.status='linked-candidate';
    fact.candidate=action.id;
  }
  for(const issue of issues)d.issues.splice(d.issues.indexOf(issue),1);
}
module.exports={apply};
