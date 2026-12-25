'use strict';
// Left join from the rules register. Input lists cannot confer cast permission.
// Only public test fixtures run here. No packaged app, host, saves or provider.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const library=require('./spell-source-join.cjs');
const fixtures=require('./spell-cases.cjs');
const root=path.resolve(__dirname,'..');
const reportPath='evidence/production/spells/1.8/r3/worklist.json';
const bytes=k=>fs.readFileSync(path.join(root,k));
const digest=v=>createHash('sha256').update(v).digest('hex');
const hash=v=>digest(JSON.stringify(v));
const owner=n=>'6.'+(n+1);
const contexts=['board','room','field'];
const statuses=['absent','book-only','unverified','partial','proven'];
const unique=list=>[...new Set(list)].sort();
const minus=(a,b)=>unique(a).filter(k=>!b.includes(k));
const sum=a=>a.reduce((n,k)=>n+k,0);
const pin='evidence/production/spells/1.2/census.json';
const previous='evidence/production/death-house/class-coverage43.json';
const census=JSON.parse(bytes(pin)),old=JSON.parse(bytes(previous));
const raw=JSON.parse(bytes('campaign/dm-spell-sources.json'));
assert.equal(digest(bytes(pin)),'795d68c040323b3b659bbde9325ad77d1b491030d8b6901686fc59d5ef48088a');
assert.equal(digest(bytes('campaign/dm-spell-sources.json')),library.hash);
assert.equal(census.phone.tablesSHA256,census.desktop.tablesSHA256);
const hours=bytes('design/production/spells.md').toString().split('\n').filter(l=>/^\| 6\.[1-8] \| 6 \| 2 /.test(l))
  .map(line=>line.split('|')[7].trim().split('–').map(Number));
assert(hours.length===8&&hours.every(([lo,hi])=>lo>0&&hi>=lo));
const inputs=Object.fromEntries([
  'campaign/dm-spell-sources.json','campaign/dm-spell-aliases.json','campaign/spell-library.cjs',
  'tests/spell-source-join.cjs','tests/spell-cases.cjs','campaign/square.json',pin,previous,
  'game/square-map.js','game/tactics.js','game/creator-casting43.js','campaign/game-runtime.cjs',
  'campaign/session-powers43.cjs','campaign/session-senses43.cjs','campaign/dm-house-events43.cjs',
  'evidence/production/spells/8.1/r3/receipt.md','tests/dm-spell-grants.cjs',
  'evidence/production/spells/1.6/r3/lists.json','evidence/production/spells/1.6/r3/local.json'
].map(k=>[k,digest(bytes(k))]));
const sidecars=[];
function audited(k,expected,state){
  const content=bytes(k);
  assert.equal(digest(content),expected,'stale sidecar '+k);
  sidecars.push({file:k,state,sha256:expected});
  return JSON.parse(content);
}
const options=audited('campaign/dm-spell-options.json',
  '589e66b698b0d3ef5fcd4e01ebdcfce7f1dacf25396d1d071e46b9665a2fe566','indexed');
const extras=audited('campaign/dm-spell-candidates.json',
  '5a2897b68e2b478749ffbd321a0f903f1ec1b38c3078fd417eb9d2545bff16c3','scope-review');
const grantFile='campaign/dm-spell-grants.json';
const verifier=require('./dm-spell-grants.cjs');
const grants=verifier.index();
audited(grantFile,verifier.sha256,'reviewed-index-only');
const selectors=audited('campaign/dm-spell-modes.json','e5400715789695348b5a44ab752ffcda2b49eb3eb88b2718e8381cd39710e5a9','source-decisions');
assert.equal(selectors.revision,3);
assert.equal(selectors.baseSha256,library.hash);
assert.equal(selectors.optionSha256,sidecars[0].sha256);
const revision=hash([library.edition,inputs,sidecars,hours]);
const index=(rows,key)=>{
  const m=new Map();
  for(const row of rows){
    const k=key(row);
    assert(!m.has(k),'duplicate '+k);m.set(k,row);
  }
  return m;
};
const id=r=>r.id;
const released=index(census.spells,id);
const prior=index(old.effects,id);
const source=index(raw.sources,id);
function joinOptions(o,x){
  for(const doc of [o,x]){
    assert.equal(doc.revision,1,'unknown sidecar schema');
    assert.equal(doc.baseSha256,library.hash,'stale base edition');
  }
  const rows=index(o.rows,id);
  assert.deepEqual([...rows.keys()].sort(),library.entries.map(id).sort(),'option identity mismatch');
  for(const s of library.entries){
    const r=rows.get(s.id);
    assert.equal(r.scale.some(x=>x.kind==='higher-slot'),s.tags.includes('higher-slot'),'scaling '+s.id);
    assert.equal(!!r.characterDice,s.tags.includes('cantrip-scaling'),'dice '+s.id);
    const paths=r.clauses.map(c=>c[0]);
    assert(paths.length&&new Set(paths).size===paths.length,'clause '+s.id);
    for(const [p] of r.modes)assert(paths.some(k=>k===p||k.startsWith(p+'.')),'mode '+s.id);
    for(const c of r.scale)assert(paths.includes(c.path),'clause reference '+s.id);
  }
  const candidates=index(x.spells,id),publications=index(x.sources,id);
  assert.deepEqual([...candidates.keys()].sort(),['diminishing-repose','mass-aquatic-transposition']);
  for(const s of candidates.values()){
    assert(!library.lookup(s.id)&&!library.lookup(s.name)&&!released.has(s.id),'candidate collision');
    assert(s.source==='dragon-plus-26'&&publications.get(s.source)?.disposition==='review','candidate publication');
    assert(!s.classes.length&&!s.optionalClasses.length&&!s.conditionalClasses?.length&&
      s.tags.includes('restricted'),'candidate grant');
  }
  return rows;
}
const hints=joinOptions(options,extras);
const choices=index(selectors.rows,id);
assert.deepEqual([...choices.keys()],library.entries.map(id));
const decisionTypes=new Set(['choose','target','follow','effect','random','random-result','roll-then-choose','roll-or-dm','lookup','adjudicate','dm-result','reroll-two','same-path']);
for(const row of choices.values()){
  const o=hints.get(row.id);
  assert.deepEqual((row.structure||[]).map(x=>x[0]),o.modes.map(x=>x[0]));
  assert.deepEqual((row.facets||[]).map(x=>x[0]),o.facets||[]);
  for(const [p,v] of [...(row.structure||[]),...(row.facets||[])]){
    assert(decisionTypes.has(v));
    if(v==='same-path')assert(row.structure.some(([q,k])=>q===p&&k!=='same-path'));
  }
}
function accessReview(s){
  const candidates=[],held=[];
  for(const ref of grants.bySpell[s.id]){
    const g=grants.groups.get(ref.split('/')[0]);
    (g.review?held:candidates).push(ref);
  }
  assert(candidates.length);
  return {candidates,held};
}
for(const x of census.spells){
  assert.equal(library.lookup(x.id)?.id,x.id,'extra release ID '+x.id);
  assert.equal(library.lookup(x.id).level,x.level,x.id);
}
function differences(s,observed){
  const ordinary=unique((observed?.origins??[]).flatMap(k=>{
    const m=k.match(/^(cantrips|spells|first|second)\.([a-z]+)$/);
    return m&&m[2]!=='tarocchi'?[m[2]]:[];
  }));
  return {ordinary,sourceOnly:minus(s.classes,ordinary),
    listOnly:minus(ordinary,s.classes),optionalWithList:s.optionalClasses.filter(x=>ordinary.includes(x))};
}
// A context here is a question for the source reviewer. It does not imply
// all spells can be cast in all three settings or that one grant suffices.
function modes(s){
  const modes=s.casting.map(([n,unit])=>[s.level?'slot':'cantrip',n,unit]);
  if(s.tags.includes('ritual'))modes.push(['ritual',...s.casting[0]]);
  return modes;
}
function mechanics(s,option){
  const out=['3.2','3.3','3.4','3.5'];
  const cues=new Set(option.clauses.flatMap(([,tags])=>tags));
  if(s.tags.includes('ritual')||s.casting.some(([,u])=>u==='minute'||u==='hour'))out.push('3.6');
  if(s.tags.includes('reaction'))out.push('3.8');
  if(s.attack||s.saves||cues.has('attack')||cues.has('save'))out.push('4.1');
  if(s.damageTypes||cues.has('damage'))out.push('4.2');
  if(option.conditions||cues.has('condition'))out.push('4.3');
  if(s.tags.includes('concentration'))out.push('4.4');
  if(s.duration.some(([type])=>type!=='instant'))out.push('4.5','5.8');
  if(cues.has('movement'))out.push('4.6');
  if(option.creatureReview)out.push('4.7');
  if(cues.has('termination'))out.push('4.8');
  if(cues.has('object'))out.push('5.5');
  if(option.facets||option.modes.length||cues.has('choice'))out.push('5.7');
  return out;
}
function batching(s){
  // A provisional queue only. Unreviewed spells without even a common
  // attack/save signature are kept separate rather than priced as simple.
  return s.casting.length===1&&s.casting[0][1]==='action'&&s.range[0]==='point'&&
    s.duration.every(([type])=>type==='instant')&&(s.attack||s.saves)&&
    !s.tags.some(t=>['ritual','restricted','priced-material','consuming-material'].includes(t))
    ?'group-candidate':'individual';
}
function build(){
  fixtures.verify(library);
  const spells=[],reviews=[],fixturesSeen=new Set();
  const tick=new Map();
  for(const s of library.entries){
    const o=released.get(s.id),assigned=owner(s.level);
    const option=hints.get(s.id);
    const tests=fixtures.cases.filter(f=>f.spell===s.id);
    const status=!o?'absent':!o.allowed?'book-only':tests.length?'partial':'unverified';
    const type=batching(s);
    const bucket=assigned+'/'+type;
    const count=tick.get(bucket)??0;
    const batch=bucket+'/'+(1+Math.floor(count/(type==='individual'?1:4)));
    tick.set(bucket,count+1);
    const priorHints=[s.id,'ritual-'+s.id].filter(k=>prior.has(k)).map(k=>{
      const h=prior.get(k);
      return {id:k,remaining:h.remaining,context:h.context};
    });
    const blocked=['confirm modes and grant routes','review context applicability','verify acceptance and recovery'];
    if(!s.classes.length)blocked.push('restricted access review');
    if(!o)blocked.push('missing release ID');
    else if(!o.allowed)blocked.push('outside action allowlist');
    if(!o?.tables.length)blocked.push('no release definition row');
    if(s.tags.includes('ritual')&&!o?.ritualAllowed)blocked.push('outside ritual allowlist');
    const entry={id:s.id,name:s.name,level:s.level,owner:assigned,source:s.source,page:s.page,
      classes:s.classes,optionalClasses:s.optionalClasses,conditionalClasses:s.conditionalClasses??[],
      classDiff:differences(s,o),tags:s.tags,mechanics:mechanics(s,option),batch,option,
      access:accessReview(s),decisions:choices.get(s.id),
      castRanks:s.level?Array.from({length:8-s.level},(_,i)=>s.level+i):[0],
      listed:!!o,definition:!!o?.tables.length,allowed:!!o?.allowed,ritualAllowed:!!o?.ritualAllowed,
      origins:o?.origins??[],priorHints,status,blocked};
    assert(source.has(entry.source));
    spells.push(entry);
    for(const [mode,n,unit] of modes(s))for(const context of contexts){
      const key=[s.id,mode,n,unit,context].join('/');
      const evidence=[];
      for(const t of tests.filter(x=>x.context===context&&x.mode===mode&&x.trigger===(mode==='ritual'?'quiet':unit))){
        const hashKey=hash(t);
        assert(!fixturesSeen.has(hashKey),'duplicate fixture '+key);
        fixturesSeen.add(hashKey);
        evidence.push({actor:t.actor,grant:t.grant,caseSHA256:hashKey});
      }
      reviews.push({key,id:s.id,owner:assigned,mode,baseTime:[n,unit],context,
        applicability:'review',evidence,status:evidence.length?'partial':'unverified'});
    }
  }
  assert.equal(fixturesSeen.size,fixtures.cases.length,'unmatched fixture');
  assert.equal(spells.filter(s=>s.listed).length,released.size);
  assert.equal(spells.length,library.entries.length);
  assert.equal(reviews.length,sum(library.entries.map(s=>s.casting.length+Number(s.tags.includes('ritual'))))*contexts.length);
  const levels=hours.map(([lo,hi],level)=>{
    const rows=spells.filter(x=>x.level===level),keys=unique(rows.map(x=>x.batch));
    return {owner:owner(level),level,total:rows.length,
      ...Object.fromEntries(statuses.map(k=>[k,rows.filter(x=>x.status===k).length])),
      definitions:rows.filter(x=>x.definition).length,allowed:rows.filter(x=>x.allowed).length,
      rituals:rows.filter(x=>x.tags.includes('ritual')).length,
      ritualAllowed:rows.filter(x=>x.ritualAllowed).length,
      grantRefs:sum(rows.map(x=>x.access.candidates.length)),heldRefs:sum(rows.map(x=>x.access.held.length)),
      clauses:sum(rows.map(x=>x.option.clauses.length)),
      structuralModes:sum(rows.map(x=>x.option.modes.length)),
      facetIDs:rows.filter(x=>x.option.facets).length,
      higherSlot:sum(rows.map(x=>x.option.scale.filter(c=>c.kind==='higher-slot').length)),
      characterScale:rows.filter(x=>x.option.characterDice||x.option.beams).length,
      reviewRows:reviews.filter(x=>x.owner===owner(level)).length,
      windows:keys.length,uncorrectedActiveHours:[lo*keys.length,hi*keys.length]};
  });
  const totals=Object.fromEntries(['total',...statuses,'definitions','allowed','rituals','ritualAllowed',
    'clauses','structuralModes','facetIDs','higherSlot','characterScale',
    'reviewRows','windows','grantRefs','heldRefs'].map(k=>[k,sum(levels.map(r=>r[k]))]));
  assert.equal(totals.grantRefs+totals.heldRefs,grants.counts.references);
  assert.deepEqual([totals.clauses,totals.structuralModes,totals.facetIDs,totals.higherSlot,totals.characterScale],
    [1631,304,126,177,24]);
  const candidates=extras.spells.map(({id,name,source,level,page,modes})=>({
    id,name,source,level,page,modes,status:'scope-review',included:false
  }));
  const exceptions={
    classesToCheck:spells.filter(s=>s.classDiff.listOnly.length).map(id),
    noUnrestrictedList:spells.filter(s=>!s.classes.length).map(id),
    ritualTagOnly:spells.filter(s=>s.tags.includes('ritual')&&!s.ritualAllowed).map(id),
    unexpectedRitual:spells.filter(s=>!s.tags.includes('ritual')&&s.ritualAllowed).map(id),
    allowedWithoutDefinition:spells.filter(s=>s.allowed&&!s.definition).map(id),
    releaseDrift:census.drift};
  const sources=raw.sources.filter(x=>spells.some(s=>x.id===s.source)).map(({id,title})=>({id,title}));
  return {schema:'spell-gap/3',edition:library.edition,release:census.release,inputs,sidecars,revision,
    scope:'0.47 census matched to 0.50/50a. Grant references and scene questions require independent proof.',
    sources,levels,totals,exceptions,candidates,spells,reviews};
}
function compare(expected,candidate){
  assert(candidate.revision===expected.revision&&candidate.edition===expected.edition,'stale input revision');
  for(const [list,key] of [['spells',id],['reviews',r=>r.key]]){
    const want=index(expected[list],key),got=index(candidate[list],key);
    for(const [k,row] of want){
      assert(got.has(k),'missing '+k);
      const observed=got.get(k);
      assert(observed.owner===row.owner,'wrong owner '+k);
      assert(hash(observed)===hash(row),'stale or unsupported evidence '+k);
    }
    for(const k of got.keys())assert(want.has(k),'extra '+k);
  }
  assert(hash(candidate)===hash(expected),'stale report');
}
function test(expected){
  const one=expected.reviews.find(x=>x.evidence.length);
  function challenge(pattern,patch){
    const bad={...expected,...patch};
    assert.throws(()=>compare(expected,bad),pattern);
  }
  const changed=row=>expected.reviews.map(x=>x===one?row:x);
  challenge(/missing/,{spells:expected.spells.slice(1)});
  challenge(/missing/,{reviews:expected.reviews.filter(x=>x!==one)});
  challenge(/extra/,{reviews:[...expected.reviews,{...one,key:'unrecognized'}]});
  challenge(/stale/,{edition:'earlier'});
  challenge(/stale/,{reviews:changed({...one,evidence:[{...one.evidence[0],caseSHA256:'stale'}]})});
  challenge(/duplicate/,{reviews:[...expected.reviews,one]});
  challenge(/wrong owner/,{reviews:changed({...one,owner:'6.99'})});
  challenge(/unsupported/,{reviews:changed({...one,status:'proven'})});
  for(const alter of [s=>s.access.candidates.pop(),s=>s.access.held.push('fabricated/1'),
    s=>s.decisions={id:s.id,review:'forged'},s=>s.castRanks.push(8)]){
    const spells=expected.spells.slice();
    spells[0]=structuredClone(spells[0]);
    alter(spells[0]);
    challenge(/unsupported/,{spells});
  }
  assert.throws(()=>joinOptions({...options,baseSha256:'old'},extras),/stale/);
  assert.throws(()=>joinOptions({...options,rows:options.rows.slice(1)},extras),/identity/);
  assert.throws(()=>joinOptions({...options,rows:[...options.rows,options.rows[0]]},extras),/duplicate/);
  assert.throws(()=>joinOptions(options,{...extras,baseSha256:'old'}),/stale/);
  assert.throws(()=>joinOptions(options,{...extras,spells:extras.spells.slice(1)}),assert.AssertionError);
  const grant=structuredClone(extras);
  grant.spells[0].classes=['wizard'];
  assert.throws(()=>joinOptions(options,grant),/candidate grant/);
  compare(expected,JSON.parse(JSON.stringify(expected)));
}
function verify(){
  const report=build();
  test(report);
  if(process.argv[2]==='--record'){
    // Keep each spell or review row on one line for grep, diff and handoff.
    const rows=Object.entries(report).map(([k,v])=>{
      const body=Array.isArray(v)?'[\n    '+v.map(x=>JSON.stringify(x)).join(',\n    ')+'\n  ]':JSON.stringify(v);
      return '  '+JSON.stringify(k)+': '+body;
    });
    fs.writeFileSync(path.join(root,reportPath),'{\n'+rows.join(',\n')+'\n}\n');
  }
  compare(report,JSON.parse(bytes(reportPath)));
  console.table(report.levels);
  console.log(report.totals,report.sidecars);
  console.log('PASS 18 fault injections, live join and saved report',report.revision);
}
if(require.main===module)verify();
module.exports={build,compare};
