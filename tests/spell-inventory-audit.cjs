// Independent Revision 3 consumer. No generator, game loader, live save or
// campaign source text. A route on this list cannot authorize casting.
'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file));
const digest=file=>createHash('sha256').update(read(file)).digest('hex');
const records='evidence/production/spells/';
function pinned(file,expected){
  A.equal(digest(file),expected,'Revision changed: '+file);
  return JSON.parse(read(file));
}
const report=pinned(records+'1.8/r3/worklist.json','800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677');
const prior=pinned(records+'1.8/worklist.json','86edc74d755f1733547e776fc71f03a5a191d8971ee2766691d25a4891de5390');
const census=pinned(records+'1.2/census.json','795d68c040323b3b659bbde9325ad77d1b491030d8b6901686fc59d5ef48088a');
const grants=pinned('campaign/dm-spell-grants.json','b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd');
for(const {file,sha256} of report.sidecars)A.equal(digest(file),sha256,file);
// These eight historical source identities were matched by path and SHA-256
// against the frozen 1.3 inventory. Keep the current build pins separate.
// Neither the old worklist nor its grant records authorize gameplay.
const lineage=pinned('evidence/production/architecture-audit/5.4/code/r3-lineage.json','784948cb915f0935a06cd3e1b8e2effcb1443d3aba6ae6723d5f0ba5d78fdad7');
A.equal(Object.keys(lineage).length,8);
for(const [file,row] of Object.entries(lineage)){
  A.equal(report.inputs[file],row.historical);
  A.notEqual(row.current,row.historical);
}
for(const [file,hash] of Object.entries(report.inputs))A.equal(digest(file),lineage[file]?.current??hash,file);
const catalog=pinned('campaign/dm-spell-sources.json',grants.baseSha256);
const options=pinned('campaign/dm-spell-options.json','589e66b698b0d3ef5fcd4e01ebdcfce7f1dacf25396d1d071e46b9665a2fe566');
const modes=pinned('campaign/dm-spell-modes.json','e5400715789695348b5a44ab752ffcda2b49eb3eb88b2718e8381cd39710e5a9');
const candidates=pinned('campaign/dm-spell-candidates.json','5a2897b68e2b478749ffbd321a0f903f1ec1b38c3078fd417eb9d2545bff16c3');
A.equal(modes.baseSha256,grants.baseSha256);
A.equal(options.baseSha256,grants.baseSha256);
A.equal(report.edition,'6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f');
A.equal(report.edition,prior.edition);
A.equal(report.revision,'aef17fab9e8537edee87440611f1c4bf9e18db067eedd7d3f00016bd3f0e1c62');

// Use the published receipts as data. Never follow private paths in a manifest.
const release=new Map();
for(const line of read('evidence/production/31/source50.sha256').toString().split('\n')){
  const m=line.match(/^([0-9a-f]{64})\s+.*\/release50\/(.+)$/);
  if(m)release.set(m[2],m[1]);
}
A.equal(census.phone.tablesSHA256,census.desktop.tablesSHA256);
A.equal(Object.keys(census.files).length,62);
const drift=[];
for(const [file,input] of Object.entries(census.files)){
  A.ok(release.has(file),file);
  if(input.release!==release.get(file))drift.push(file);
}
A.deepEqual(drift.sort(),['ANDND-Play.html','android/AndroidManifest.xml','game/campaign.css','game/session-ui.js','game/zero-link44.js']);
const page='1bffdd771b93ddfd82e4c72bb739c80d421b83f7e8b6c5ac027b2dd0c949bbad';
A.ok(read('evidence/production/31/signed51.log').includes('Game SHA-256 '+page));
function byId(rows,n){
  const map=new Map(rows.map(row=>[row.id,row]));
  A.equal(map.size,n);A.equal(rows.length,n);
  return map;
}
const defs=byId(catalog.spells,479),hints=byId(options.rows,479),tags=byId(modes.rows,479);
const shipped=byId(census.spells,171),original=byId(prior.spells,479);
for(const [id,observed] of shipped)A.equal(defs.get(id)?.level,observed.level,id);
const excluded=byId(candidates.spells,2);
A.deepEqual(report.candidates.map(c=>c.id).sort(),[...excluded.keys()].sort());
for(const row of report.candidates){
  A.ok(!defs.has(row.id)&&!row.included&&row.status==='scope-review');
  A.equal(row.level,excluded.get(row.id).level);
}

// Build expected references in the opposite direction from the worklist.
const refs=new Map([...defs.keys()].map(id=>[id,{candidates:[],held:[]}]));
let heldGroups=0,routes=0;
for(const group of byId(grants.groups,649).values()){
  A.ok(!group.id.includes('/'));
  A.ok(['list','project-list','gated-list','conditional','review'].includes(group.scope));
  const held=group.scope==='review';
  if(held)heldGroups++;
  for(const [i,route] of group.routes.entries()){
    routes++;
    A.equal(new Set(route.spells).size,route.spells.length);
    for(const id of route.spells){
      A.ok(defs.has(id),id);
      if(route.rank!==undefined)A.equal(route.rank,defs.get(id).level,id);
      refs.get(id)[held?'held':'candidates'].push(group.id+'/'+(i+1));
    }
  }
}
A.equal(heldGroups,391);A.equal(routes,1678);
const owner=n=>'6.'+(n+1);
function checkRow(row){
  const {id,access,castRanks,decisions,...rest}=row;
  const def=defs.get(id),observed=shipped.get(id);
  A.equal(row.owner,owner(def.level),id);
  A.equal(row.level,def.level,id);
  A.deepEqual(castRanks,def.level?[1,2,3,4,5,6,7].filter(n=>n>=def.level):[0],'ranks '+id);
  for(const k of ['candidates','held']){
    A.deepEqual([...access[k]].sort(),[...refs.get(id)[k]].sort(),'references '+id);
  }
  A.ok(access.candidates.length>0);
  A.deepEqual(decisions,tags.get(id),'decision '+id);
  A.deepEqual(row.option,hints.get(id));
  A.deepEqual((decisions.structure||[]).map(t=>t[0]),row.option.modes.map(t=>t[0]));
  A.deepEqual((decisions.facets||[]).map(t=>t[0]),row.option.facets||[]);
  const used=(decisions.structure||[]).filter(t=>t[1]!=='same-path').map(t=>t[0]);
  A.equal(used.length,new Set(used).size);
  A.deepEqual(new Set(used),new Set(row.option.modes.map(t=>t[0])));
  A.equal(row.listed,Boolean(observed));
  A.equal(row.definition,Boolean(observed?.tables.length));
  A.equal(row.allowed,Boolean(observed?.allowed));
  A.equal(row.ritualAllowed,Boolean(observed?.ritualAllowed));
  A.deepEqual(row.origins,observed?.origins||[]);
  A.deepEqual({id,...rest},original.get(id),'historical fields '+id);
}
const rows=byId(report.spells,479);
for(const id of defs.keys())checkRow(rows.get(id));
const questions=new Set();
for(const def of defs.values()){
  const methods=[def.level?'slot':'cantrip'];
  if(def.tags.includes('ritual'))methods.push('ritual');
  for(const [count,unit] of def.casting)for(const mode of methods)for(const context of ['board','room','field']){
    questions.add([def.id,mode,count,unit,context].join('/'));
  }
}
A.equal(questions.size,1542);
for(const q of report.reviews){
  A.ok(questions.delete(q.key),q.key);
  A.equal(q.owner,rows.get(q.id).owner);
  A.equal(q.key,[q.id,q.mode,...q.baseTime,q.context].join('/'));
  A.equal(q.status,q.evidence.length?'partial':'unverified');
}
A.equal(questions.size,0);
A.deepEqual(report.reviews,prior.reviews);
const levelTotals=[];
for(let level=0;level<=7;level++){
  const group=report.spells.filter(row=>row.level===level);
  const expected=report.levels[level];
  A.equal(expected.owner,owner(level));A.equal(expected.level,level);
  const counts={total:group.length,reviewRows:report.reviews.filter(r=>r.owner===owner(level)).length};
  for(const key of ['absent','book-only','unverified','partial','proven']){
    counts[key]=group.filter(r=>r.status===key).length;
  }
  const sum=fn=>group.reduce((n,r)=>n+Number(fn(r)),0);
  Object.assign(counts,{definitions:sum(r=>r.definition),allowed:sum(r=>r.allowed),
    rituals:sum(r=>defs.get(r.id).tags.includes('ritual')),ritualAllowed:sum(r=>r.ritualAllowed),
    clauses:sum(r=>r.option.clauses.length),structuralModes:sum(r=>r.option.modes.length),
    facetIDs:sum(r=>!!r.decisions.facets),higherSlot:sum(r=>r.option.scale.some(s=>s.kind==='higher-slot')),
    characterScale:sum(r=>r.option.scale.some(s=>s.kind==='character')),
    grantRefs:sum(r=>r.access.candidates.length),heldRefs:sum(r=>r.access.held.length)});
  for(const [k,v] of Object.entries(counts))A.equal(expected[k],v,expected.owner+' '+k);
  levelTotals.push(counts);
}
for(const k of Object.keys(levelTotals[0]))A.equal(report.totals[k],levelTotals.reduce((n,g)=>n+g[k],0),k);
A.equal(report.spells.filter(r=>r.decisions.parameters).length,148);
A.equal(report.spells.filter(r=>r.decisions.review==='check-prose').length,135);
A.equal(report.spells.flatMap(r=>r.decisions.structure||[]).filter(t=>t[1]==='same-path').length,6);
// Ensure a modified report would fail semantic checks independently of its hash.
function refused(id,change,error){
  const row=structuredClone(rows.get(id));change(row);A.throws(()=>checkRow(row),error);
}
refused('bless',r=>r.access.candidates[0]='fictional-grant/1',/references bless/);
refused('fire-bolt',r=>r.access.candidates.push(r.access.held.pop()),/references fire-bolt/);
refused('bless',r=>r.castRanks[0]=0,/ranks bless/);
refused('confusion',r=>{A.equal(r.decisions.structure[0][1],'random');r.decisions.structure[0][1]='choose'},/decision confusion/);
console.log('PASS census and historical fields, owners',levelTotals.map(x=>x.total).join('/'),report.totals.reviewRows,'context questions');
console.log('PASS',routes,'routes,',report.totals.grantRefs,'candidate and',report.totals.heldRefs,'held references,',heldGroups,'held groups');
console.log('PASS',report.totals.clauses,'clauses,',report.totals.structuralModes,'positions,',report.totals.facetIDs,'facet IDs, 148 parameter hints, 4 refusals');
