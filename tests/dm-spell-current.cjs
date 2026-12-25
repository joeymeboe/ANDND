'use strict';
// Read-only successor to the original 1.8 comparison. This is a worklist,
// never actor authorization. A partial receipt does not verify a scene.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const lib=require('./spell-source-join.cjs'),L=require('./spell-levels.cjs');
const G=require('./dm-spell-grants.cjs'),W=require('../campaign/dm-spell-wands.cjs');
const shape=require('./spell-cases.cjs').shape;
const index=G.index(),root=path.join(__dirname,'..'),dir='evidence/production/spells/';
const read=f=>fs.readFileSync(path.join(root,f)),hash=f=>createHash('sha256').update(read(f)).digest('hex');
const inputs={};
function pin(f,expected){
  const actual=hash(f);
  if(expected!==undefined)assert.equal(actual,expected,f);
  inputs[f]=actual;return actual;
}
function source(f,h){pin(f,h);return JSON.parse(read(f))}
const base=source(dir+'1.8/r3/worklist.json','800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677');
const earlier=source(dir+'6/r4/receipts.json','5286559b9732795ad656bdea6052eb2361832892fcd5b7d146fdea7d3c7b287d');
const conditions=source('campaign/dm-spell-conditions.json',W.sha256);
const printings=source('campaign/dm-spell-printings.json','27a07dd58d946de5fa2111caa10698b22275036dbc53b7e611b9b2cf572b3775');
pin('campaign/dm-spell-parameters.json','ffad59005e50dd4ab7583c02ada31e56a8a000e68ed7302b3a98102cf4f198a2');
pin('campaign/dm-spell-grants.json',G.sha256);
assert.equal(earlier.inventory,inputs[dir+'1.8/r3/worklist.json']);
assert.equal(earlier.edition,lib.edition);assert.equal(base.edition,lib.edition);
assert.equal(conditions.grantSha256,G.sha256);
for(const [file,h] of Object.entries(earlier.inputs))pin(dir+file,h);
const rules=new Map(conditions.rows.map(r=>[r.id,r]));
const supplements=[
  ['6.5/r5/receipt.md','paid host and effect','blight ice-storm vitriolic-sphere'],
  ['6.6/r5/receipt.md','paid host and effect','cone-of-cold'],
  ['6.5/r5/reversion.json','prior form and ray','polymorph disintegrate death-ward'],
  ['4.6/world-r20/trace.json','contact and resumption','spirit-guardians'],
  ['5.5/world-r21/objects.json','one object or fastener','mending arcane-lock knock'],
  ['5.5/world-r21/passages.json','trusted removal','wall-of-force disintegrate'],
  ['5.5/world-r21/combat.json','paid ray','disintegrate'],
  ['5.7/world-r19/heroes-feast.json','bounded condition','heroes-feast'],
  ['5.7/world-r19/create-homunculus.json','bounded condition','create-homunculus']
];
for(const [file] of supplements)pin(dir+file);
const provenance=source(dir+'6.4/world-r22/earned.json','1d0b153b988a0e28bcb2eb36728860d21610b47b474f5b061d6505c8835cc92c');
const seats=['hero','ally'],classes=new Map();
assert.deepEqual(provenance.map(r=>r.actor),seats);
for(const {actor,lists} of provenance){
  let n=0;
  for(const {cls,ranks} of lists)for(const [id,rs] of Object.entries(ranks)){
    const s=base.spells.find(x=>x.id===id);
    assert(s.classes.includes(cls));assert.deepEqual(rs,s.castRanks);
    if(!classes.has(id))classes.set(id,[]);
    classes.get(id).push([actor,cls]);n+=rs.length;
  }
  assert.equal(n,82);
}
function rights(s){
  const {candidates,held}=s.access;
  const access={candidates,conditional:[],held:[],aliases:[]};
  for(const ref of held){
    const [group,slot]=ref.split('/'),row=rules.get(group);
    assert(index.groups.get(group).routes[slot-1].spells.includes(s.id));
    if(row.disposition==='alias'){
      const to=row.to+'/1';
      assert(held.includes(to)&&rules.get(row.to).disposition==='hold');
      access.aliases.push([ref,to]);
    }else if(row.disposition==='conditional'){
      assert.equal(row.authority,'held-attuned-wand');
      access.conditional.push(ref);
    }else{assert.equal(row.disposition,'hold');access.held.push(ref)}
  }
  assert.deepEqual([...candidates,...held].sort(),[...index.bySpell[s.id]].sort());
  return access;
}
// One row per cast-time, context, rank and actor. Grants, targeting and
// subsequent prompts remain orthogonal to avoid inventing a cross product.
function report(){
  const spells=[],levels=[],cases=[];
  const sources=lib.entries.map(s=>s.id);
  assert.deepEqual(sources,base.spells.map(s=>s.id));
  assert.deepEqual(sources,earlier.spells.map(s=>s.id));
  for(const [i,s] of base.spells.entries()){
    const id=s.id,prior=earlier.spells[i],d=lib.lookup(id),owner='6.'+(d.level+1);
    assert.equal(s.owner,owner);assert.equal(prior.owner,owner);
    const entries=[...prior.entries,...supplements.filter(x=>x[2].split(' ').includes(id)).map(x=>x.slice(0,2))];
    assert(entries.every(([f])=>inputs[dir+f]));
    assert.equal(new Set(entries.map(x=>x[0])).size,entries.length);
    const decisions=L.decisions(id);
    assert.equal(decisions.id,id);assert(!decisions.review);
    const status=entries.length?'partial':s.status;
    assert(status!=='proven');
    const access=rights(s);
    const open=[...s.blocked.filter(t=>t!=='confirm modes and grant routes'),'verify decision and funding cases'];
    if(access.held.length)open.push('resolve held sources');
    if(access.conditional.length)open.push('confirm held item and physical charge settlement');
    const scenes=base.reviews.filter(r=>r.id===id);
    const modes=s.level?['slot']:['cantrip'];if(d.tags.includes('ritual'))modes.push('ritual');
    const keys=d.casting.flatMap(([n,t])=>modes.flatMap(m=>['board','field','room'].map(context=>
      [id,m,n,t,context].join('/'))));
    assert.deepEqual(scenes.map(r=>r.key).sort(),keys.sort());
    for(const r of scenes){
      assert.equal(r.owner,owner);
      for(const rank of r.mode==='ritual'?[s.level]:s.castRanks)for(const actor of seats)
        cases.push(r.key+'/'+rank+'/'+actor);
    }
    spells.push({id,owner,level:d.level,source:s.source,page:s.page,printings:printings.rows.filter(r=>r.id===id),
      batch:s.batch,mechanics:s.mechanics,decisions,access,castRanks:s.castRanks,scenes:keys,
      reconstructed:classes.get(id)||[],releaseStatus:s.status,status,entries,open});
  }
  assert.equal(new Set(cases).size,12378);
  for(const level of base.levels){
    const rows=spells.filter(r=>r.level===level.level);
    const tally={};
    for(const name of ['candidates','conditional','held','aliases'])
      tally[name]=rows.reduce((n,r)=>n+r.access[name].length,0);
    for(const name of ['absent','book-only','unverified','partial','proven'])
      tally[name]=rows.filter(x=>x.status===name).length;
    assert.equal(rows.length,level.total);
    levels.push({owner:level.owner,total:rows.length,scenes:level.reviewRows,windows:level.windows,
      uncorrectedActiveHours:level.uncorrectedActiveHours,...tally});
  }
  const totals=Object.fromEntries(['total','scenes','windows','candidates','conditional','held','aliases',
    'absent','book-only','unverified','partial','proven'].map(k=>[k,levels.reduce((n,r)=>n+r[k],0)]));
  assert.deepEqual([totals.total,totals.scenes,totals.candidates,totals.conditional,totals.held,totals.aliases],
    [479,1542,8004,6,1069,2]);
  return {edition:lib.edition,revision:5,inputs,release:base.release,
    excluded:base.candidates.map(c=>({id:c.id,reason:'custom-only'})),levels,totals,spells,cases};
}
// The vector contains an expected cost. Derive authority independently
// from the trusted inventory and actual paid before/after states.
function conditional(q,items,grant,debit){
  shape(q);assert.equal(q.edition,lib.edition);assert.equal(q.mode,'use');
  assert.equal(q.route,'exception');assert.equal(q.cost.slot,0);
  const s=base.spells.find(r=>r.id===q.spell);assert(s);
  assert(rights(s).conditional.includes(q.grantRef));
  const group=q.grantRef.split('/')[0];
  assert.equal(q.grant,group);
  const item=items.find(i=>i.instance===q.instance);
  assert(item&&item.group===group&&grant.itemInstance===item.instance);
  assert.equal(grant.id,q.spell);assert.equal(grant.rank,q.rank);
  assert.equal(q.cost.charges,grant.charges);
  assert.equal(q.cost.actions,1);assert.equal(q.cost.seconds,q.context==='board'?0:6);
  assert(W.exempt({spellItems:items},q.actor,grant,debit));
}
const expected=report();
function validate(saved){
  assert(require('node:util').isDeepStrictEqual(saved,expected),'worklist drift');
}
function one(id){
  const r=expected.spells.find(x=>x.id===id);assert(r);
  return structuredClone(r);
}
module.exports={one,validate,conditional};

if(require.main===module){
  const f=dir+'1.8/r5/worklist.json';
  if(process.argv[2]==='--write'){
    fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});
    fs.writeFileSync(path.join(root,f),JSON.stringify(expected)+'\n',{flag:'wx'});
  }
  const saved=JSON.parse(read(f));
  validate(saved);
  const mutations=[
    r=>r.spells.pop(),r=>r.spells[2]=r.spells[3],r=>r.spells[0].level++,
    r=>r.spells[4].owner='6.7',r=>r.spells[0].status='proven',
    r=>r.spells[0].mechanics.pop(),r=>r.spells[0].decisions={},
    r=>r.spells.find(x=>x.entries.length).entries.pop(),
    r=>r.spells.find(x=>x.access.aliases.length).access.aliases.pop(),
    r=>r.spells.find(x=>x.access.conditional.length).access.conditional.pop(),
    r=>r.spells.find(x=>x.access.held.length).access.held.pop(),
    r=>r.spells.find(x=>x.printings.length).printings.pop(),
    r=>r.spells.find(x=>x.reconstructed.length).reconstructed.pop(),
    r=>r.excluded.pop(),r=>r.cases.pop(),r=>r.cases[0]=r.cases[1],
    r=>r.inputs['campaign/dm-spell-grants.json']='stale'
  ];
  for(const mutate of mutations){
    const v=structuredClone(saved);mutate(v);assert.throws(()=>validate(v));
  }
  let allowed=0,rejected=0;
  for(const actor of seats)for(const g of rules.values())if(g.disposition==='conditional'){
    const item={group:g.id,instance:'wand',holder:actor,held:true,remaining:g.max,
      attunedTo:actor,attunementVerified:true,spellcasterVerified:true};
    for(const grant of W.offers(item,actor)){
      const ref=one(grant.id).access.conditional.find(x=>x.startsWith(g.id+'/'));
      const q={actor,edition:lib.edition,spell:grant.id,mode:'use',rank:grant.rank,
        grant:g.id,grantRef:ref,instance:item.instance,context:'board',route:'exception',
        trigger:'action',target:'fixture',cost:{slot:0,charges:grant.charges,actions:1,seconds:0},
        end:{remaining:item.remaining-grant.charges},rolls:[],visible:[],reject:'stale'};
      const debit={pool:grant.pool,before:item.remaining,units:grant.charges,after:q.end.remaining};
      conditional(q,[item],grant,debit);allowed++;
      for(const [change,items=[item],offer=grant,d=debit] of [
        [{grantRef:'xml-item-2/1'}],[{grantRef:'dmg-reward-469/1'}],[{instance:'other'}],
        [{spell:'bless'}],[{rank:q.rank+1}],[{edition:'stale'}],[{cost:{...q.cost,charges:0}}],
        [{},[item,item]],[{},[{...item,remaining:item.remaining-1}]],[{},[{...item,held:false}]],
        [{},[item],{...grant,dc:21}],[{},[item],grant,{...debit,after:item.remaining}]
      ]){
        assert.throws(()=>conditional({...q,...change},items,offer,d));rejected++;
      }
    }
  }
  assert.equal(allowed,28);assert.equal(rejected,336);
  console.log(JSON.stringify({sha256:hash(f),totals:expected.totals,cases:expected.cases.length,
    drift:mutations.length,allowed,rejected}));
}
