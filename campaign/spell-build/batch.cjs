'use strict';
// One offline pass. Compare to the frozen pilot and join against earned
// actor examples. No fixture or report supplies permissions at runtime.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const {run}=require('./run.cjs');
const {sha}=require('./compile.cjs');
const {coverage}=require('./integration/knowledge-access.cjs');
const roster=require('./integration/roster.json');
const baseline='29fdcc7cc3614ebd67b709d31db14388ca4952780187c3009ed8a47d159cecc8';
const check=(value,why)=>{if(!value)throw Error('Spell join failed at '+why)};
const json=x=>JSON.stringify(x,null,2)+'\n';
const csv=row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',');
function unchanged({route,adapter,decision,definition,reason,draft,...data}){return data}
function compare(records){
  const pilot=readFileSync(join(__dirname,'../../evidence/production/spells/engine-v2/catalog.ndjson'));
  check(sha(pilot)===baseline,'pilot hash');
  const rows=pilot.toString().trimEnd().split('\n');
  const members=new Map();
  for(const [family,ids] of Object.entries(roster))for(const [id,level] of Object.entries(ids)){
    check(!members.has(id),'duplicate assignment '+id);
    members.set(id,{family,level});
  }
  check(rows.length===records.length,'inventory');
  let changed=0;
  for(const [i,r] of records.entries()){
    const prior=JSON.parse(rows[i]),item=members.get(r.id);
    if(!item){
      check(prior.route!=='held'&&rows[i]===JSON.stringify(r),'pilot row '+r.id);
      continue;
    }
    check(prior.route==='held'&&prior.level===item.level&&r.level===item.level&&r.route==='template'&&
      r.adapter==='pilot'&&r.decision===true&&r.definition?.id===r.id&&
      equal(unchanged(prior),unchanged(r)),r.id);
    changed++;
  }
  check(changed===members.size,'assignments');
  return members;
}
function review(records,report){
  // Compare only the actual serialized catalog. In-memory objects may
  // contain undefined properties which the saved JSON cannot represent.
  const rows=records.map(r=>JSON.parse(JSON.stringify(r)));
  const members=compare(rows),access=coverage(rows);
  const {host,total,byRoute,catalogSha256}=report;
  check(!report.heldIds.length&&host.registered+host.native===total&&
    access.totals.registered===total,'registration');
  const indexed=new Map(access.rows.map(r=>[r.id,r]));
  const csvRows=[['Level','Spell','ID','Route','Adapter','Template','New family','Private decision',
    'Scene review','Scene needs','Candidate grants','Conditional grants','Aliases','Held references',
    'Scene and rank keys','Prior gameplay evidence','Next review']];
  const groups=new Map();
  for(const r of rows){
    const a=indexed.get(r.id),template=r.definition?.template??'',family=members.get(r.id)?.family??'';
    const blockers=r.world.unresolved;
    const next=blockers.length?'scene rules':r.decision?'private choices and lifecycle':'reader and replay';
    csvRows.push([r.level,r.book.name,r.id,r.route,r.adapter,template,family,r.decision,
      blockers.join(' '),r.world.needs.join(' '),a.candidates,a.conditional,a.aliases,a.held,a.cases,a.prior,next]);
    const group={next,adapter:r.adapter,template,family,decision:r.decision,blockers};
    const key=JSON.stringify(group);
    if(!groups.has(key))groups.set(key,{...group,ids:[],cases:0});
    const q=groups.get(key);
    q.ids.push(r.id);
    q.cases+=a.cases;
  }
  const queue=[...groups.values()].sort((a,b)=>b.ids.length-a.ids.length);
  const handoff={baseline,catalogSha256,unchanged:total-members.size,added:members.size,
    byFamily:Object.fromEntries(Object.entries(roster).map(([k,v])=>[k,Object.keys(v).length])),
    byRoute,totals:access.totals,priorEvidence:report.evidence.byStatus,
    scope:'Grouped reader review, never permission to cast. Cases are inventory keys, not test results.',
    groups:queue};
  console.log(JSON.stringify({unchanged:handoff.unchanged,added:handoff.added,
    groups:queue.length,access:access.totals}));
  return {'access-v3.json':json(access),'review.csv':csvRows.map(csv).join('\n')+'\n','handoff.json':json(handoff)};
}
if(require.main===module)run(process.argv[2],review);
module.exports={compare,review};
