'use strict';
// A join of source references only. Do not import this in a live reader.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const lib=require('./spell-source-join.cjs');
const catalog=require('../campaign/dm-spell-sources.json');
const doc=require('../campaign/dm-spell-grants.json');
const lookup=require('../evidence/production/spells/1.6/r3/lists.json');
const xml=require('../evidence/production/spells/1.6/r3/local.json');
const sha256='b12bce505b5f547cdfa044bd424e5e85693c07aa1cdb22f68ca7255d3c0954bd';
const unique=xs=>[...new Set(xs)].sort();
const minus=(a,b)=>unique(a.filter(s=>!b.includes(s)));
const names=g=>g.routes.flatMap(t=>t.spells);
const levels=lib.entries.map(s=>s.id);
const label=(id,i)=>id+'/'+(i+1);
function check(m=doc,b=lookup,x=xml) {
  assert.equal(m.revision,3);
  assert.equal(m.edition,'2014');
  assert.equal(m.baseSha256,lib.hash);
  assert.equal(m.purpose,'eligibility-index-only');
  const groups=new Map(),bySpell=Object.fromEntries(levels.map(s=>[s,[]]));
  const get=id=>{assert(groups.has(id),id);return groups.get(id)};
  for(const g of m.groups) {
    assert(!groups.has(g.id)&&g.routes.length&&catalog.sources.some(s=>s.id===g.source&&s.edition==='2014'));
    groups.set(g.id,g);
    assert(['list','project-list','conditional','review','gated-list'].includes(g.scope));
    assert.equal(g.scope==='review',!!g.review);
    for(const [i,t] of g.routes.entries()){
      assert(t.spells.length&&t.spells.length===unique(t.spells).length);
      if(!['item','reward'].includes(g.kind)&&!g.id.startsWith('item-')&&!t.makerMin)
        assert(Number.isInteger(t.min)&&t.min>=1&&t.min<=20,g.id);
      if(t.castRank>7)assert.equal(g.review,'fixed-cast-above-horizon');
      for(const id of t.spells){
        assert(Object.hasOwn(bySpell,id),id);
        if(t.rank!==undefined)assert.equal(t.rank,lib.lookup(id).level,g.id+' '+id);
        bySpell[id].push(label(g.id,i));
      }
    }
  }
  for(const s of catalog.spells){
    const candidates=m.groups.filter(g=>['class','exception'].includes(g.kind)&&names(g).includes(s.id));
    const list=filter=>unique(candidates.filter(filter).map(g=>g.class));
    assert.deepEqual(list(g=>g.kind==='class'),s.classes);
    assert.deepEqual(list(g=>g.gate==='optional-feature'),s.optionalClasses);
    assert.deepEqual(list(g=>g.gate==='documented-discovery'),s.conditionalClasses||[]);
    assert(bySpell[s.id].length);
    if(!s.classes.length){
      const expected=s.source==='egw'?'subclass-egw-wizard-chronurgy':s.id==='encode-thoughts'?'background-ggr-dimir-operative':'discovery-cleric';
      assert(names(get(expected)).includes(s.id));
    }
  }
  assert.equal(b.ordinary.length,9);
  for(const {owner,spells} of b.ordinary){
    const expected=unique([...spells,...b.alt.filter(a=>a.owner===owner).flatMap(x=>x.spells)]);
    const actual=m.groups.filter(g=>['class','exception'].includes(g.kind)&&g.class===owner).flatMap(names);
    assert.equal(actual.length,expected.length);
    assert.deepEqual(actual.sort(),expected);
    for(const t of get('class-'+owner).routes)for(const id of t.spells){
      const extra=b.alt.find(a=>a.owner===owner&&a.spells.includes(id));
      assert.equal(t.requiresList,spells.includes(id)?'base':extra?.book==='tce'?'tce-additions':extra?.book);
    }
  }
  const independent=new Map(b.extra.map(e=>[e.id,e.spells]));
  assert.equal(independent.size,302);
  const mismatches=[];
  for(const g of m.groups){
    if(!g.index||['item','itemGroup','magicvariant','class'].includes(g.index))continue;
    const ids=independent.get(g.id)||[];
    const more=minus(names(g),ids),less=minus(ids,names(g));
    if(more.length||less.length)mismatches.push({id:g.id,more,less});
    independent.delete(g.id);
  }
  assert.equal(independent.size,0);
  const normalize=xs=>xs.map(v=>({id:v.id,more:unique(v.more),less:unique(v.less)})).sort((a,b)=>a.id.localeCompare(b.id));
  assert.deepEqual(normalize(mismatches),normalize(b.delta));
  assert.equal(mismatches.length,11);
  let matched=0,beyond=0,symbolic=0,items=0;
  assert.equal(x.rows.length,209);
  for(const [i,row] of x.rows.entries()){
    assert.equal(row.index,i);
    for(const [id,action,min,prepared,rank] of row.edges){
      if(rank<0){assert(['cleric','cleric-optional','druid-optional','paladin-optional'].includes(id));symbolic++;continue}
      if(rank>7){assert(!lib.lookup(id));beyond++;continue}
      assert.equal(lib.lookup(id).level,rank);
      if(row.owner==='association'){
        assert(m.groups.some(g=>g.id==='xml-item-'+i&&g.source===row.src&&names(g).includes(id)));
        items++;continue;
      }
      const g=get(row.owner);
      let options=g.routes.filter(t=>t.spells.includes(id));
      if(!options.length&&row.owner.startsWith('tce-additions-')){
        assert.equal(lib.lookup(id).source,'tce');
        options=get('class-'+g.class).routes.filter(t=>t.spells.includes(id));
      }
      assert(options.length,row.owner+' '+id);
      if(min)assert(options.some(t=>t.min===min));
      if(prepared&&id!=='chill-touch')assert(options.some(t=>t.access==='always-prepared'));
      if(prepared&&id==='chill-touch')assert(row.owner==='subclass-tce-druid-spores'&&rank===0);
      assert(['extend','grant'].includes(action));matched++;
    }
  }
  assert.deepEqual([matched,items,symbolic,beyond],[1043,4,4,10]);
  const tar=fs.readFileSync(require.resolve('../game/expanded-classes44.js'),'utf8');
  const local=[...tar.matchAll(/words\('([^']+)'\)/g)].slice(0,4).map(a=>a[1].split(' '));
  assert.deepEqual(get('andnd-tarocchi').routes.map(t=>t.spells),local);
  assert.deepEqual(names(get('andnd-pugilist-hand-of-dread')),['blade-ward','eldritch-blast','prestidigitation']);
  assert.equal(get('andnd-pugilist-hand-of-dread').ability,'con');
  assert.equal(get('class-warlock').routes.find(t=>t.rank===7).access,'arcanum-choice');
  assert.equal(get('class-paladin').routes.find(t=>t.rank===1).min,2);
  assert.equal(get('class-artificer').routes.find(t=>t.rank===1).min,1);
  return {bySpell,groups,counts:{spells:levels.length,groups:groups.size,routes:m.groups.flatMap(g=>g.routes).length,
    references:Object.values(bySpell).flat().length,reviewOnly:m.groups.filter(g=>g.review).length,
    reverseDifferences:mismatches.length,matched,items,symbolic,beyond}};
}
function index(){
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(require.resolve('../campaign/dm-spell-grants.json'))).digest('hex'),sha256);
  return check();
}
if(require.main===module){
 const valid=index();
 const failures=[
  m=>m.revision++,m=>m.baseSha256='stale',m=>m.groups.push(m.groups[0]),
  m=>m.groups[0].routes[0].spells.push('nonexistent'),m=>m.groups[0].routes[0].spells.pop(),
  m=>m.groups.find(g=>g.id==='class-wizard').routes[0].spells.push('sapping-sting'),
  m=>m.groups.find(g=>g.id==='class-paladin').routes[0].min=1,
  m=>delete m.groups.find(g=>g.review).review,(m,b)=>b.extra.pop(),
  (m,b)=>b.delta.pop(),(m,b,x)=>x.rows[0].edges[0][2]=17
 ];
 for(const change of failures){
   const args=structuredClone([doc,lookup,xml]);change(...args);
   assert.throws(()=>check(...args),assert.AssertionError);
 }
 console.log(JSON.stringify({...valid.counts,rejected:failures.length}));
}
module.exports={index,sha256};
