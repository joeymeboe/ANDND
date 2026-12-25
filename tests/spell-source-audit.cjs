'use strict';
// Independent consumer of public source indexes. Run from the project root.
// Preserve the original mismatch set and reconcile the separate printings.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file));
const sha=file=>createHash('sha256').update(read(file)).digest('hex');
const source=name=>'campaign/dm-spell-'+name+'.json';
const data=name=>JSON.parse(read(source(name)));
const evidence=file=>JSON.parse(read('evidence/production/spells/'+file+'.json'));
const sorted=rows=>[...rows].sort();
function byId(rows){
  const map=new Map(rows.map(r=>[r.id,r]));
  assert.equal(map.size,rows.length);
  return map;
}
const slug=name=>name.normalize('NFKD').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const catalog=data('sources'),aliases=data('aliases'),options=data('options'),modes=data('modes');
const supplement=data('parameters'),grants=data('grants'),extra=data('candidates');
const pubs=evidence('1.1/publications'),collections=evidence('1.1/collections');
const book=evidence('1.4/contents'),work=evidence('1.8/r3/worklist');
const base=sha(source('sources'));
const lib=require('../campaign/spell-library.cjs').open(read(source('sources')),{aliases});
assert.equal(lib.edition,'6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f');
assert.equal(sha(source('parameters')),'ffad59005e50dd4ab7583c02ada31e56a8a000e68ed7302b3a98102cf4f198a2');
for(const r of [pubs,book])assert.equal(r.referenceSha256,base);
for(const r of [options,modes,supplement,grants,extra])assert.equal(r.baseSha256,base);
assert.equal(modes.optionSha256,sha(source('options')));
assert.equal(supplement.modeSha256,sha(source('modes')));
assert.equal(grants.edition,'2014');
assert.equal(work.edition,lib.edition);
const sources=byId(catalog.sources),spells=byId(catalog.spells),ids=sorted(spells.keys());
const books=new Set([...pubs.publication,...Object.values(pubs.localLabels),
  ...Object.keys(pubs.remoteSupplements),...pubs.supplemental]);
assert.equal(books.size,179);
assert.deepEqual(sorted(books),sorted(sources.keys()));
const definitions=catalog.sources.filter(r=>r.disposition==='definitions').map(r=>r.id);
assert.deepEqual(sorted(definitions),sorted(new Set(catalog.spells.map(r=>r.source))));
assert.equal(definitions.length,14);
assert.deepEqual(sorted(pubs.dedicated.filter(id=>!definitions.includes(id))),['au','efa','frhof','wow','xphb']);
for(const s of sources.values()){
  assert(s.reason&&s.reference&&s.title);
  assert.equal(s.edition,s.disposition==='excluded'?'later':'2014');
  if(definitions.includes(s.id))assert(pubs.publicationBlobs['spells/spells-'+s.id+'.json']);
}
assert.equal(catalog.sources.filter(x=>x.edition==='later').length,43);
const printings=new Set(),ordinary=new Map(),high=[];
for(const [ref,name,level,school,classes] of book.independent){
  const id=slug(name),s=spells.get(id);
  if(level>7){assert(!s);high.push([ref,id,level].join('/'));continue}
  assert(s&&(s.source===ref||s.reprints.includes(ref)),ref+'/'+id);
  assert.equal(s.level,level);
  assert.equal(s.school,school.toLowerCase());
  printings.add(ref+'/'+id);
  if(s.source===ref)ordinary.set(id,classes.filter(c=>c!=='triton'&&!c.includes('(')));
}
assert.deepEqual(sorted(new Set(high.map(k=>k.split('/').slice(1).join('/')))),
  sorted(book.above.map(r=>r.slice(1,3).join('/'))));
for(const r of book.above)assert(high.includes(r.slice(0,3).join('/')));
assert.deepEqual(sorted(ordinary.keys()),ids);
const missing={},levelCounts=Array(8).fill(0),aliasCounts=Array(8).fill(0);
const differences=[],indexedAliases=[];
for(const s of spells.values()){
  levelCounts[s.level]++;
  assert(s.page>0&&s.school&&Array.isArray(s.tags));
  const labels=new Set(ordinary.get(s.id)),canonical=s.conditionalClasses||s.classes;
  const more=canonical.filter(x=>!labels.has(x)),less=[...labels].filter(x=>!canonical.includes(x));
  if(more.length||less.length)differences.push({id:s.id,more,less});
  for(const ref of s.reprints){
    assert.equal(sources.get(ref).edition,'2014');
    if(!printings.has(ref+'/'+s.id))(missing[ref]??=[]).push(s.id);
  }
  for(const alias of s.aliases){
    assert(!spells.has(alias)&&lib.lookup(alias).id===s.id);
    indexedAliases.push([alias,s.id]);
    aliasCounts[s.level]++;
  }
}
assert.deepEqual(differences.sort((a,b)=>a.id.localeCompare(b.id)),
  book.exceptions.map(({id,more,less})=>({id,more,less})).sort((a,b)=>a.id.localeCompare(b.id)));
assert.deepEqual(sorted(indexedAliases),sorted(Object.entries(aliases)));
assert.deepEqual(levelCounts,[46,79,88,75,53,62,48,28]);
assert.deepEqual(aliasCounts,[1,2,2,1,5,2,3,2]);
for(const id of missing.eepc||[])assert(printings.has('pota/'+id));
const collectionIds=Object.keys(collections).map(k=>k==='adventurers-league'?'al':k);
assert.deepEqual(sorted(collectionIds),sorted(pubs.unresolved));
const files=Object.values(collections).flatMap(c=>c.files);
assert.equal(files.length,17);
const newIds=files.flatMap(f=>f.spells.map(slug)).filter(id=>!spells.has(id));
assert.deepEqual(sorted(newIds),sorted(byId(extra.spells).keys()));
assert.deepEqual(sorted(newIds),sorted(byId(work.candidates).keys()));
assert.deepEqual(extra.spells.map(s=>s.level),[4,7]);
assert(work.candidates.every(r=>!r.included)&&extra.spells.every(s=>s.source==='dragon-plus-26'&&
  s.page===1&&!s.classes.length&&!s.optionalClasses.length&&!aliases[s.id]));

const opts=byId(options.rows),baseModes=byId(modes.rows),patch=byId(supplement.rows),inventory=byId(work.spells);
for(const index of [opts,baseModes,inventory])assert.deepEqual(sorted(index.keys()),ids);
assert.deepEqual(sorted(patch.keys()),sorted(modes.rows.filter(r=>r.review).map(r=>r.id)));
const access=new Map(ids.map(id=>[id,{candidates:[],held:[]}]));
for(const g of byId(grants.groups).values()){
  assert.equal(sources.get(g.source).edition,'2014');
  g.routes.forEach((route,i)=>{
    for(const id of route.spells)access.get(id)[g.scope==='review'?'held':'candidates'].push(g.id+'/'+(i+1));
  });
}
const {decisions}=require('./spell-levels.cjs');
let locations=0,structure=0,flags=0;
for(const s of spells.values()){
  const id=s.id,r=inventory.get(id),o=opts.get(id),m=baseModes.get(id),effective=patch.get(id)||m;
  for(const k of ['level','source','page','tags'])assert.deepEqual(r[k],s[k]);
  assert.deepEqual(r.option,o);
  assert.deepEqual(r.decisions,m);
  if(patch.has(id))assert.deepEqual(effective.ref,[s.source,s.page]);
  assert.deepEqual(decisions(id),effective);
  assert(!effective.review&&(effective.subject||effective.facets||effective.parameters||effective.structure));
  const paths=new Set(o.clauses.map(([p])=>p));
  assert.equal(paths.size,o.clauses.length);
  assert(paths.size);
  for(const [p,tags] of o.clauses)if(p.startsWith('h.')||tags.includes('scaling'))
    assert(o.scale.some(a=>a.path===p));
  for(const scale of o.scale)assert(paths.has(scale.path));
  assert.equal(s.tags.includes('higher-slot'),o.scale.some(a=>a.kind==='higher-slot'));
  assert.equal(s.tags.includes('cantrip-scaling'),!!o.characterDice);
  assert.deepEqual((effective.structure||[]).map(x=>x[0]),o.modes.map(x=>x[0]));
  assert.deepEqual((effective.facets||[]).map(x=>x[0]),o.facets||[]);
  for(const [p] of o.modes)assert([...paths].some(k=>k===p||k.startsWith(p+'.')));
  locations+=paths.size;structure+=o.modes.length;flags+=Number(!!m.review);
  for(const key of ['candidates','held'])assert.deepEqual(sorted(r.access[key]),sorted(access.get(id)[key]));
  assert(r.access.candidates.length);
}
assert.deepEqual([locations,structure,flags],[1631,304,172]);
console.log('Canonical IDs, aliases, independent printings, above ceiling',ids.length,indexedAliases.length,printings.size,high.length);
console.log('Locations, structure, reviewed decisions',locations,structure,flags);
console.log('Grant groups, held groups',grants.groups.length,grants.groups.filter(g=>g.scope==='review').length);
// Compare the effective book gate against the original contents sweep.
// A race association can remain a grant without counting as a printing.
const extras=data('printings'),{hasSource}=require('../campaign/dm-spell-lists.cjs');
assert.equal(extras.baseSha256,base);
assert.equal(sha(source('printings')),'27a07dd58d946de5fa2111caa10698b22275036dbc53b7e611b9b2cf572b3775');
assert.deepEqual(missing,evidence('1.4/r4-audit/unmatched'));
const exceptions=new Map([
  ['erlw/gust','race-erlw-half-elf-variant-mark-of-storm'],
  ['egw/shape-water','race-eepc-genasi-water'],
  ['mot/wall-of-water','race-mot-triton'],
  ['tce/gust',null]
]);
const remaining=new Set(Object.entries(missing).flatMap(([k,v])=>v.map(id=>k+'/'+id)));
for(const r of extras.rows){
  const key=r.book+'/'+r.id;
  assert(remaining.delete(key),key);
  assert.equal(hasSource(spells.get(r.id),[r.book]),!exceptions.has(key),key);
  if(exceptions.has(key)){
    const origin=exceptions.get(key);
    assert.equal(r.kind,origin?'trait':'exclude');
    assert.equal(r.route??null,origin);
    if(origin)assert(grants.groups.find(g=>g.id===origin)?.routes.some(t=>t.spells.includes(r.id)));
    assert(hasSource(spells.get(r.id),['xge']));
  }else{
    assert.equal(r.kind,'spell');
    assert(printings.has(({eepc:'pota',rmr:'phb','aitfr-fcd':'aitfr-avt'})[r.book]+'/'+r.id),key);
  }
}
assert.equal(remaining.size,0);
assert.equal(extras.rows.length,101);
console.log('101 alternate references reconciled, 97 printings, 3 ancestry routes, 1 exclusion');
