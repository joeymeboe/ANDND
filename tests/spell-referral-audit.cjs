// Chat 1 independent check of the published ledgers. No producer imports.
'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const base=path.join(__dirname,'../evidence/production/spells');
function read(file,digest){
  const bytes=fs.readFileSync(path.join(base,file));
  A.equal(createHash('sha256').update(bytes).digest('hex'),digest,file);
  return JSON.parse(bytes);
}
const inventory='800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677';
const work=read('1.8/r3/worklist.json',inventory);
const ids=list=>list.map(r=>r.id).sort();
const defs=new Map(work.spells.map(s=>[s.id,s]));
A.equal(defs.size,479);
function matrix(task,digest,expected){
  const m=read(task+'/world-r12/matrix.json',digest);
  A.equal(m.task,task);A.equal(m.edition,work.edition);A.equal(m.inventory,inventory);
  A.equal(m.total,expected.length);A.deepEqual(ids(m.records),ids(expected));
  A.equal(m.qualified,0);
  return m;
}
for(const [level,digest,count,partial] of [
  [3,'c6b543f83e41fb981eeed7e81322b12f15a2c53a067d237f7a966bfaf101e764',246,7],
  [6,'de4a858dc7c186174841d822998c53123a3800c4e2a405b3ad24b6cf319dfa70',150,4]]){
  const task='6.'+(level+1);
  const m=matrix(task,digest,work.spells.filter(s=>s.level===level));
  let scenes=0,seen=0;
  for(const r of m.records){
    const s=defs.get(r.id);A.equal(s.owner,task);
    A.deepEqual([r.book,r.page,r.ranks,r.grants,r.decisions,r.shared,r.prior,r.open],
      [s.source,s.page,s.castRanks,s.access,s.decisions,s.mechanics,s.status,s.blocked],r.id);
    A.deepEqual([...r.scenes].sort(),work.reviews.filter(q=>q.id===s.id).map(q=>q.key).sort());
    scenes+=r.scenes.length;
    A.equal(r.scope,r.evidence?'partial':'unverified');
    if(r.evidence){
      A.match(r.evidence.file,/^\d\.\d\/world-r\d+\/[a-z-]+\.json$/);
      A.ok(read(r.evidence.file,r.evidence.sha256));
      seen++;
    }
  }
  A.equal(scenes,count);A.equal(seen,partial);A.equal(m.partial,seen);
  console.log('PASS',task,m.total,'IDs,',scenes,'scene keys,',seen,'partial rows, 0 qualified');
}
const queue=matrix('5.7','2bdd4bd4ca58ba061fd2abeb030b4faefdff0f6ff87092aaa742d58d6099a66c',
  work.spells.filter(s=>s.mechanics.includes('5.7')));
const marked=new Set(ids(queue.records));
A.equal(marked.size,440);A.equal(queue.partial,0);
for(const r of queue.records){
  const s=defs.get(r.id);
  A.deepEqual([r.owner,r.source,r.page,r.facets,r.clauses,r.needsManualReading,r.verified],
    [s.owner,s.source,s.page,s.decisions,s.option.clauses.map(c=>c[0]),s.decisions.review==='check-prose',false]);
}
// Look for referrals by the independent source review and by decision type,
// even where the generator has no 5.7 marker.
const rulings=fs.readFileSync(path.join(base,'1.4/r3/rulings.md'),'utf8');
const referred=[...rulings.matchAll(/^\| (.+?) · PHB (\d+) \|/gm)];
A.equal(referred.length,5);
for(const [,name,page] of referred){
  const s=work.spells.find(r=>r.name===name&&r.source==='phb'&&r.page===Number(page));
  A.ok(s&&marked.has(s.id),name);
}
const decisions=read('../../../campaign/dm-spell-modes.json','e5400715789695348b5a44ab752ffcda2b49eb3eb88b2718e8381cd39710e5a9');
const extra=read('../../../campaign/dm-spell-parameters.json','ffad59005e50dd4ab7583c02ada31e56a8a000e68ed7302b3a98102cf4f198a2');
A.equal(extra.baseSha256,decisions.baseSha256);
A.equal(extra.modeSha256,'e5400715789695348b5a44ab752ffcda2b49eb3eb88b2718e8381cd39710e5a9');
A.deepEqual(ids(decisions.rows),ids(work.spells));
A.deepEqual(ids(extra.rows),ids(decisions.rows.filter(d=>d.review)));
let dm=0;
for(const d of decisions.rows){
  const tags=[...(d.facets||[]),...(d.structure||[])].map(t=>t[1]);
  if(tags.length||d.review==='check-prose')A.ok(marked.has(d.id),d.id);
  if(tags.some(t=>['adjudicate','dm-result','roll-or-dm'].includes(t)))dm++;
}
A.equal(dm,7);
for(const d of extra.rows){
  const s=defs.get(d.id);
  A.deepEqual(d.ref,[s.source,s.page],d.id);
  A.ok(d.subject);
}
const supplemental=extra.rows.filter(d=>d.parameters||d.follow);
const outside=ids([...supplemental,...decisions.rows.filter(d=>d.parameters)].filter(d=>!marked.has(d.id)));
A.deepEqual(outside,['arcane-eye','aura-of-vitality','beast-sense','create-homunculus','expeditious-retreat',
  'far-step','heroes-feast','skywrite','swift-quiver','tidal-wave','unseen-servant','wall-of-sand','wristpocket']);
console.log('PASS 440 markers, 5 source referrals, 7 explicit adjudication IDs,',extra.rows.length,'supplemental references');
console.log('REVIEW parameters or later choices outside the 5.7 marker set:',outside.join(', '));
