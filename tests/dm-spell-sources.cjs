'use strict';
// Offline identity, index coverage and ordinary-list comparison. Does not authorize a grant.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const pub = require('../evidence/production/spells/1.1/publications.json');
const book = require('../evidence/production/spells/1.4/contents.json');
const aliases = require('../campaign/dm-spell-aliases.json');
const raw = fs.readFileSync(require.resolve('../campaign/dm-spell-sources.json'));
const catalog = JSON.parse(raw);
const unique = a => [...new Set(a)].sort();
const ids = a => a.map(x => x.id);
const slug = name=>name.normalize('NFKD').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
const levels = list => Array.from({length:8},(_,i)=>list.filter(s=>s.level===i).length);
const same = (a,b) => assert.deepEqual(unique(a),unique(b));
function check({sources,spells,revision},reg,contents) {
  assert.equal(revision,1);
  const defs = sources.filter(r=>r.disposition==='definitions');
  const a=reg.publication, b=unique([...Object.values(reg.localLabels),...Object.keys(reg.remoteSupplements)]);
  assert.deepEqual(reg.both,a.filter(x=>b.includes(x)));
  assert.deepEqual(reg.publicationOnly,a.filter(x=>!b.includes(x)));
  assert.deepEqual(reg.supplementOnly,b.filter(x=>!a.includes(x)));
  same(ids(sources),[...a,...b,...reg.supplemental]);
  same(reg.dedicated,ids(sources.filter(s=>s.indices.includes('spells'))));
  same(reg.unresolved,ids(sources.filter(s=>s.disposition==='review')));
  assert.equal(sources.length,new Set(ids(sources)).size);
  for(const s of sources) {
    assert(s.reason && s.title && s.edition && s.disposition);
    assert(/^(https:\/\/|game\/)/.test(s.reference) && !s.reference.includes('undefined'));
    assert.equal(s.edition==='later', s.disposition==='excluded');
    assert.equal(s.disposition==='definitions',reg.dedicated.includes(s.id)&&s.edition==='2014');
    assert.equal(s.indices.includes('publication'),a.includes(s.id));
    assert.equal(s.indices.includes('local'),Object.values(reg.localLabels).includes(s.id));
    assert.equal(s.indices.includes('supplements'),Object.hasOwn(reg.remoteSupplements,s.id));
    assert.equal(s.count??0,spells.filter(x=>x.source===s.id).length);
    assert.equal(s.above??0,contents.above.filter(x=>x[0]===s.id).length);
    assert.equal(s.reprintCount??0,spells.filter(x=>x.reprints.includes(s.id)).length);
    if(s.count) assert(reg.publicationBlobs['spells/spells-'+s.id+'.json']);
  }
  for(const hash of [...Object.values(reg.publicationBlobs),...Object.values(reg.auroraBlobs)]) assert.match(hash,/^[a-f0-9]{40}$/);
  assert.equal(spells.length,new Set(ids(spells)).size);
  assert.deepEqual(levels(spells),[46,79,88,75,53,62,48,28]);
  const eligible = contents.independent.filter(r=>r[2]<=7);
  same(eligible.map(r=>slug(r[1])),ids(spells));
  same(contents.independent.filter(r=>r[2]>7).map(r=>slug(r[1])),contents.above.map(r=>r[1]));
  for(const [ref,id,l] of contents.above) {
    assert(l===8||l===9);
    assert(contents.independent.some(r=>r[0]===ref && slug(r[1])===id && r[2]===l));
    assert(!ids(spells).includes(id));
  }
  const differences=[];
  for(const s of spells) {
    assert.equal(slug(s.name),s.id);
    assert(ids(defs).includes(s.source) && Number.isInteger(s.page) && s.page>0);
    assert(s.reprints.every(x=>ids(sources).includes(x)&&x!==s.source));
    assert.equal(s.tags.includes('restricted'),!s.classes.length);
    const rr=eligible.filter(r=>slug(r[1])===s.id);
    for(const [ref,,level,school] of rr) {
      assert(ref===s.source||s.reprints.includes(ref));
      assert.equal(s.level,level);
      assert.equal(s.school,school.toLowerCase());
    }
    const ref=rr.find(r=>r[0]===s.source);
    assert(ref);
    const list=unique(ref[4].filter(x=>!x.includes('(')&&x!=='triton'));
    const ordinary=s.conditionalClasses||s.classes;
    const more=ordinary.filter(x=>!list.includes(x)),less=list.filter(x=>!ordinary.includes(x));
    if(more.length||less.length) differences.push({id:s.id,more,less,decision:s.source==='egw'?'require-specialization':'confirmed-class-list'});
    for(const alias of s.aliases)assert.equal(aliases[alias],s.id);
  }
  const byId=(a,b)=>a.id.localeCompare(b.id);
  assert.deepEqual(differences.sort(byId),[...contents.exceptions].sort(byId));
  for(const [key,id] of Object.entries(aliases))assert(!ids(spells).includes(key)&&ids(spells).includes(id));
  assert.deepEqual(ids(spells.filter(x=>x.conditionalClasses)),['linked-glyphs']);
  assert.equal(spells.filter(s=>!s.classes.length).length,13);
  return {publications:sources.length,definitionSources:defs.length,independentRows:eligible.length,levels:levels(spells),
    aliases:Object.keys(aliases).length,explained:differences.length,unresolvedCollections:reg.unresolved};
}
assert.equal(createHash('sha256').update(raw).digest('hex'),pub.referenceSha256);
assert.equal(book.referenceSha256,pub.referenceSha256);
const result=check(catalog,pub,book);
const faults=[
 (c,p)=>p.publicationOnly.pop(), c=>c.sources.pop(), c=>c.spells.push(c.spells[0]),
 c=>c.spells[0].level++, c=>c.spells[0].classes.pop(), c=>c.spells.find(s=>s.source==='egw').classes.push('wizard'),
 (c,p,b)=>b.independent.find(r=>r[2]===1)[3]='unknown', (c,p,b)=>b.above.pop()
];
for(const change of faults){
 const args=structuredClone([catalog,pub,book]);
 change(...args);
 assert.throws(()=>check(...args),assert.AssertionError);
}
console.log(JSON.stringify({...result,rejected:faults.length}));
