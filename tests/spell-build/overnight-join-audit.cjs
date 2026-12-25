'use strict';
// Read the original scoped receipts. Never infer a use from a registration or an offer.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const J=require('./overnight-join.cjs'),registry=require('../../campaign/spell-build/bind.cjs');
const root=path.resolve(__dirname,'../..'),base='evidence/production/spells/overnight/',dest=base+'field-join/';
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),pins={};
function input(f){const text=read(f);pins[f]=createHash('sha256').update(text).digest('hex');return text}
const work='evidence/production/spells/1.8/r3/worklist.json',w=JSON.parse(input(work));
const prefix='evidence/production/spells/';
const access=JSON.parse(input(prefix+'engine-v3/access-v3.json'));
function pinned(name){
  const file=prefix+name+'.json',out=JSON.parse(input(file));
  assert.equal(access.pins[name],pins[file]);assert.equal(out.edition,w.edition);return out;
}
const current=pinned('1.8/r8/worklist'),earned=pinned('1.6/r6/earned'),rollup=pinned('6/r59/coverage');
const phone=JSON.parse(input(base+'playable-proof/proof.json'));
assert(earned.rows.length===958&&access.rows.length===479&&current.cases.length===12378);
assert.equal(access.edition,w.edition);assert.equal(earned.revision,access.pins.grants);
for(const seat of ['hero','ally'])for(const step of ['resistance','paid','recovered'])
  assert(phone.events.some(x=>x.step===seat+' '+step));
for(const file of [dest+'integration.patch','campaign/spell-build/integration/overnight-join-time.cjs',
  'campaign/spell-build/integration/overnight-high-more.cjs','tests/spell-build/overnight-join-time.cjs',
  'tests/spell-build/overnight-join-ranks.cjs','tests/spell-build/overnight-join-object.cjs',
  'tests/spell-build/overnight-join-guards.cjs',dest+'guards.log','campaign/spell-reader.cjs','campaign/spell-decision.cjs','campaign/spell-rulings/routes.cjs'])input(file);
const sorted=x=>[...x].sort(),unique=x=>sorted(new Set(x));
// Compare the four feat-only additions against the conserved earlier inventory.
for(const file of [dest+'catalog-before.json',dest+'client.json','game/spell-practice.js',
  'tests/spell-build/overnight-join-client.cjs'])input(file);
const inv=require('./overnight-join-client.cjs').inventory();
for(const file of ['campaign/magic-spells-readers.cjs','campaign/spell-build/bind.cjs','campaign/spell-build/integration/overnight-dispatch.cjs',
  'tests/spell-build/overnight-join.cjs','tests/spell-build/overnight-join-scenes.cjs'])input(file);
for(const dir of ['area','selector','world','dispatch'])input(base+dir+'/coverage.json');
function batches(folder){
  const abs=path.join(root,folder);
  return fs.existsSync(abs)?fs.readdirSync(abs).filter(x=>x.endsWith('.jsonl')).sort().flatMap(name=>
    input(folder+name).trim().split('\n').filter(Boolean).map(t=>({...JSON.parse(t),file:(folder+name).slice(base.length)}))):[];
}
const spells=w.spells.map(r=>r.id);
assert.equal(w.edition,registry.edition);assert.equal(spells.length,479);assert.equal(w.reviews.length,1542);
assert.deepEqual(sorted(spells),sorted(registry.ids));assert.equal(unique(spells).length,479);
const fresh=batches(dest),extra=batches(dest+'timed/'),ranked=batches(dest+'ranks/');
assert.deepEqual(sorted(fresh.map(r=>r.id)),sorted(J.fresh));
assert.equal(ranked.length,4);
for(const row of [...fresh,...extra,...ranked]){
  assert(row.coldRetry&&/^[a-f0-9]{64}$/.test(row.digest)&&row.result?.kind);
  assert(row.mode==='ritual'?!row.pool:Boolean(row.rank)===Boolean(row.pool));
}
assert.deepEqual(sorted(extra.map(r=>r.id)),sorted(require('./overnight-join-time.cjs').ids));
for(const c of extra){
  const r=w.reviews.find(k=>k.id===c.id&&k.mode===c.mode&&k.context==='field'&&(k.id!=='plant-growth'||k.baseTime[1]==='hour'));
  const [count,unit]=r.baseTime;
  assert.equal(c.seconds,count*({minute:60,hour:3600,action:6}[unit])+(c.mode==='ritual'?600:0));
}
const imported=['high-spells','high-more','remaining-field'].flatMap(dir=>{
  const file=dir+'/coverage.json';
  return JSON.parse(input(base+file)).casts.map(r=>({...r,file}));
});
const old=J.prior.filter(r=>r.coldRetry).map(({mode,path,...r})=>({...r,path:mode,file:path+'/coverage.json'}));
const ordinary=[...fresh,...old.filter(x=>x.path==='field'),...imported];
const expected=unique(current.spells.flatMap(r=>r.scenes));
assert.deepEqual(expected,sorted(w.reviews.map(r=>r.key)));
assert.deepEqual(sorted(current.cases),sorted(rollup.rows.flatMap(r=>r.keys)));
assert.equal(unique(current.cases).length,12378);
assert.equal(unique(current.spells.map(x=>x.id)).length,479);
const allCases=new Set(current.cases);
function verify(ids,current,keys,required){
  assert.deepEqual(sorted(ids),sorted(spells),'missing or duplicated ID');
  assert.deepEqual(current,pins,'stale input');
  assert.deepEqual(unique(keys),unique(required),'context mismatch');
}
const bad=f=>{assert.throws(f);return 'detected'};
const ids=ordinary.map(r=>r.id),probe=w.reviews.filter(r=>r.id==='fire-bolt'&&r.context!=='room').map(r=>r.key);
const injections={missing:bad(()=>verify(ids.slice(1),pins,expected,expected)),stale:bad(()=>verify(ids,{...pins,[base+fresh[0].file]:'0'.repeat(64)},expected,expected)),
  oneOfTwo:bad(()=>verify(ids,pins,probe.slice(0,1),probe))};
assert.equal(probe.length,2);
const seen=new Set(),seatSeen=new Set(),map=new Map();
for(const c of [...ordinary,...old.filter(x=>x.path!=='field'),...extra,...ranked]){
  const channel=c.path||'field',context=channel==='reaction'?(['silvery-barbs','temporal-shunt'].includes(c.id)?'board':'field'):channel;
  const mode=c.mode??(c.rank?'slot':'cantrip');
  const keys=w.reviews.filter(r=>r.id===c.id&&r.context===context&&r.mode===mode&&
    (c.id!=='plant-growth'||r.baseTime[1]===(c.seconds===28800?'hour':'action')));
  assert.equal(keys.length,1,c.id);const key=keys[0].key;
  seen.add(key);
  const rows=map.get(c.id)??[];
  const actor=c.actor??(c.id==='counterspell'?'ally':'hero'),seatKey=key+'/'+c.rank+'/'+actor;
  assert(allCases.has(seatKey)&&!seatSeen.has(seatKey),seatKey);seatSeen.add(seatKey);
  rows.push({key,seatKey,rank:c.rank,cls:c.cls,provider:c.provider,source:c.file,channel,outcome:c.result?.kind});
  map.set(c.id,rows);
}
const matrix=current.spells.map(({id,owner,castRanks,access:refs,decisions,level,scenes})=>{
  const {option,tags}=w.spells.find(r=>r.id===id);
  const prior=rollup.rows.find(r=>r.id===id),inventory=access.rows.find(r=>r.id===id);
  const histories=earned.rows.filter(r=>r.id===id).map(({actor,ref,cls,ranks,ritual,acquired})=>({actor,ref,cls,ranks,ritual,acquired}));
  assert.deepEqual(sorted(histories.map(r=>r.actor)),['ally','hero']);
  for(const row of histories)assert(inventory.earned.some(x=>x.ref===row.ref&&x.actor===row.actor&&x.acquired===row.acquired));
  assert.deepEqual(unique(prior.keys.map(k=>k.split('/').slice(0,5).join('/'))),sorted(scenes));
  const evidence=map.get(id),reviews=w.reviews.filter(r=>r.id===id);
  const choices=inv.filter(v=>v.id===id).map(({source,status,mode,reason})=>({source,status,mode,reason}));
  const unmatched=reviews.filter(r=>!seen.has(r.key)).map(r=>r.key);
  const ranks=evidence.filter(c=>!c.key.includes('/ritual/')).map(c=>c.rank);
  assert(ranks.every(n=>castRanks.includes(n)),id);
  const unresolvedCases=prior.keys.filter(key=>!evidence.some(e=>e.seatKey===key));
  const clientProof=['bless','resistance'].includes(id)?'playable-proof/proof.json':undefined;
  return {id,owner,level,evidence,unmatched,unresolvedCases,unobservedRanks:castRanks.filter(n=>!ranks.includes(n)),
    thresholdsToReview:tags.includes('cantrip-scaling')?[1,5,11,17]:undefined,
    choicesToReview:decisions.facets,modeRefs:option.modes,grantRefs:refs,histories,worldNeeds:inventory.needs,priorReview:inventory.review,
    priorLinks:prior.refs,clientProof,
    client:choices.some(c=>c.status==='playable')?'listed':choices.length?'held':'unlisted',choices};
});
const unmatched=matrix.flatMap(r=>r.unmatched);
const tally=rows=>({ids:rows.length,field:rows.filter(r=>r.evidence[0].channel==='field').length,
  room:rows.filter(r=>r.evidence[0].channel==='room').length,hostReaction:rows.filter(r=>r.evidence[0].channel==='reaction').length,
  rituals:rows.filter(r=>r.evidence.some(e=>e.key.includes('/ritual/'))).length,
  unmatchedCases:rows.flatMap(r=>r.unresolvedCases).length,cases:rows.flatMap(r=>r.evidence).length,keys:unique(rows.flatMap(r=>r.evidence).map(e=>e.key)).length,unmatched:rows.flatMap(r=>r.unmatched).length,
  ranksUnobserved:rows.flatMap(r=>r.unobservedRanks).length,clientListed:rows.filter(r=>r.client==='listed').length,
  held:rows.filter(r=>r.client==='held').length,unlisted:rows.filter(r=>r.client==='unlisted').length});
// N95. Compare the whole accepted trio, never a mixed or locally edited set.
// Reverse application to a disposable copy proved the stored preimage.
const accepted=JSON.parse(read(dest+'accepted.json'));
assert.equal(pins[dest+'integration.patch'],accepted.patch);
const matches=revision=>Object.entries(revision).every(([f,digest])=>pins[f]===digest);
assert.deepEqual(sorted(Object.keys(accepted.before)),sorted(Object.keys(accepted.after)));
if(matches(accepted.after)) Object.assign(pins,accepted.before);
else assert(matches(accepted.before),'partial or stale N76 integration');
const report={edition:w.edition,worklist:current.revision,prior:rollup.revision,
  fieldResidual:matrix.filter(r=>!r.evidence.some(e=>e.channel==='field')).map(r=>r.id),
  ritualResidual:current.cases.filter(k=>k.includes('/ritual/')&&k.includes('/field/')&&k.endsWith('/hero')&&!seatSeen.has(k)),
  acceptance:'Open. Unresolved cases are unjoined by the scoped receipts and can include inapplicable contexts or prior partial work.',scope:'Offline branch evidence. Each unmatched review needs applicability or proof. Client listings are separate and confer no acceptance.',
  fresh:fresh.length,menuOnlyConverted:fresh.filter(r=>!J.prior.some(p=>p.id===r.id)).length,
  total:tally(matrix),levels:Object.fromEntries(unique(matrix.map(r=>r.owner)).map(owner=>[owner,tally(matrix.filter(r=>r.owner===owner))])),
  injections,pins,matrix};
assert.deepEqual(report.ritualResidual,[]);
assert.equal(report.menuOnlyConverted,245);assert.equal(report.total.field,469);
const catalog=JSON.parse(read(dest+'client.json'));
assert.deepEqual(inv.filter(r=>r.mode==='feat/wood-elf-magic'),catalog.additionalModes);
assert.equal(catalog.held,report.total.held);assert.equal(catalog.listed,report.total.clientListed);
assert.equal(catalog.unlisted,report.total.unlisted);
const target=path.join(root,dest,'coverage.json');
const existing=fs.existsSync(target)&&JSON.parse(read(dest+'coverage.json'));
verify(ids,existing?existing.pins:pins,[...seen,...unmatched],expected);
assert.equal(seen.size+unmatched.length,expected.length);
const combined=matrix.flatMap(r=>[...r.evidence.map(e=>e.seatKey),...r.unresolvedCases]);
assert.deepEqual(sorted(combined),sorted(current.cases));
if(existing)assert.deepEqual(JSON.parse(JSON.stringify(report)),existing,'unmatched cached report');
if(process.argv.includes('--write')&&!existing)fs.writeFileSync(target,JSON.stringify(report,null,1)+'\n',{flag:'wx'});
console.log(JSON.stringify({total:report.total,levels:report.levels,injections}));
