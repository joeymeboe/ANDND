'use strict';
// Read-only grant and cast-case comparison. The original matrix remains the
// address space. A reviewed route is never evidence of a particular owner.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const G=require('./dm-spell-grants.cjs'),lib=require('./spell-source-join.cjs');
const A=require('../campaign/dm-spell-awards.cjs');
const root=path.join(__dirname,'..'),dir='evidence/production/spells/';
const input={},read=p=>fs.readFileSync(path.join(root,p));
function pin(p,hash){
  const b=read(p),h=createHash('sha256').update(b).digest('hex');
  if(hash)assert.equal(h,hash,p);
  input[p]=h;
  return b;
}
const doc=(p,h)=>JSON.parse(pin(p,h)),data=(p,h)=>doc(dir+p,h);
const base=data('1.8/r5/worklist.json','c359e79b629ffb619f6e52c72ea78e0a222ad29021d363dcf398ef401391a452');
const index=G.index();
pin('campaign/dm-spell-grants.json',G.sha256);
for(const p of ['lists','local'])pin(dir+'1.6/r3/'+p+'.json');
const conditions=doc('campaign/dm-spell-conditions.json','44a63958c542dcc6da7ec30124ea43a614632d514344488f7acf0d0abae2297c');
const staff=doc('campaign/dm-spell-staff.json','e5ae3935fb8b09f77bf6f1be57691f2b846e81df88f8e11a5250aa50136aa728');
pin('campaign/dm-spell-awards.cjs','3b8868900c1be5a8e0d24f49bb555b98076924b00f431dde3c32b3a20bfb56a2');
assert.equal(conditions.grantSha256,G.sha256);
assert.equal(base.edition,lib.edition);
const seats=['hero','ally'];
const count=(rows,key)=>rows.reduce((v,r)=>{const k=key(r);v[k]=(v[k]||0)+1;return v},{});
const ref=(id,i)=>id+'/'+(i+1);
function origins(){
  const rows=[],prior=new Map(conditions.rows.map(x=>[x.id,x]));
  const upgrades=new Map(),aliases=[],conditionsById={};
  function bind(group,i,id,rank,units,activation,hold){
    const route=index.groups.get(group).routes[i-1],key=ref(group,i-1);
    assert(route.spells.includes(id)&&rank>=lib.lookup(id).level&&rank<=7);
    assert.equal(prior.get(group).disposition,'hold');
    const edge=key+':'+id;
    if(!upgrades.has(edge))upgrades.set(edge,{id,ref:key,activation,hold,variants:[]});
    const v=upgrades.get(edge);
    assert(!v.variants.some(x=>x.rank===rank));
    v.variants.push({rank,units});
  }
  for(const g of staff.rows)for(const [i,id,rank,n] of g.bindings)
    bind(g.id,i,id,rank,n,'staff',['awaken','conjure-elemental'].includes(id));
  for(const n of [468,469,470,473,475,481]){
    const group='dmg-reward-'+n,proof={group,instance:'gift',actor:'hero',revision:G.sha256,verified:true};
    const offers=A.offers(proof,A.issued(proof),proof.actor);
    for(const o of offers){
      const i=index.groups.get(group).routes.findIndex(t=>t.spells.includes(o.id));
      bind(group,i+1,o.id,o.rank,o.units,'award',n===468);
    }
  }
  assert.equal(upgrades.size,58);
  for(const g of index.groups.values()){
    const c=prior.get(g.id);
    assert.equal(!!c,g.scope==='review');
    const routes=g.routes.map((t,i)=>{
      const key=ref(g.id,i),spells=t.spells;
      let kind,reason;
      if(!c){kind='candidates';reason=g.gate||g.scope}
      else if(c.disposition==='alias'){
        kind='aliases';reason=c.to+'/1';
        assert.deepEqual(spells,index.groups.get(c.to).routes[0].spells);
        aliases.push([key,reason]);
      }else if(c.disposition==='conditional'){
        kind='conditional';reason=c.authority;
      }else if(spells.every(id=>upgrades.has(key+':'+id))){
        kind='conditional';reason=upgrades.get(key+':'+spells[0]).activation;
      }else{
        assert(spells.every(id=>!upgrades.has(key+':'+id)));
        kind='held';reason=c.authority;
        // Three groups mix ninth-rank and ordinary effects. Only the
        // ninth-rank rows fail the horizon. Siblings need item proof.
        if(reason==='beyond-rank'&&!(t.castRank>7))reason='specific-instance';
      }
      assert(reason);
      for(const id of spells){
        const a=conditionsById[id]??={candidates:[],conditional:[],aliases:[],held:[]};
        a[kind].push(kind==='aliases'?[key,reason]:key);
      }
      return {key,kind,reason,count:spells.length};
    });
    rows.push({id:g.id,source:g.source,kind:g.kind,routes});
  }
  assert.equal(rows.length,649);
  const routes=rows.flatMap(r=>r.routes),links=routes.flatMap(r=>Array(r.count).fill(r));
  const held=count(links.filter(r=>r.kind==='held'),r=>r.reason);
  assert.equal(held['beyond-rank'],3);
  for(const s of base.spells){
    const a=conditionsById[s.id],all=[...a.candidates,...a.conditional,...a.held,...a.aliases.map(x=>x[0])];
    assert.deepEqual(all.sort(),[...index.bySpell[s.id]].sort());
    assert.deepEqual(a.candidates,s.access.candidates);
    assert.deepEqual(a.aliases,s.access.aliases);
    for(const [from,to] of a.aliases)assert(a.conditional.includes(to)&&!a.conditional.includes(from));
    assert.deepEqual([...a.conditional,...a.held].sort(),[...s.access.conditional,...s.access.held].sort());
  }
  const summary=count(links,r=>r.kind);
  assert.deepEqual(summary,{candidates:8004,conditional:64,aliases:2,held:1011});
  return {register:{revision:8,edition:base.edition,inputs:{...input},counts:index.counts,summary,held,
    heldGroups:rows.filter(g=>g.routes.some(t=>t.kind==='held')).length,aliases,
    changed:[...upgrades.values()],rows},conditionsById};
}
const joined=origins();
function report(){
  const earned=data('1.6/r6/earned.json','99815febda08928e30fdb65ffedc7fae22c970917ea755949f442a4d16ff5e1d');
  const world=data('5/world-r28/world.json','4db6c4495ea5e7f1599116881cb0b6d0108377e294029db193e07e31f8648f3a');
  const scales=data('6/r6/scales.json','972534fd6ac290643b072f474ab7bd8337fd986d65158409c396add5f7004866');
  const placements=data('6.5/r6/casts.json');
  const line='6.4/world-r32/paid.json',ignition=data(line,'78764ff67a305a190fa62466ea1fffaca452be066eb6df9d6060d145c9b15d13');
  assert.deepEqual(ignition,data('6.4/world-r27/proposal.json'));
  for(const p of ['5.3/world-r29/intervals','5.8/world-r31/joins'])pin(dir+p+'.json');
  for(const d of [earned,world,scales])assert.equal(d.edition,base.edition);
  assert.equal(earned.revision,G.sha256);
  const worlds=world.levels.flatMap(t=>t.result);
  assert.equal(worlds.length,123);assert.equal(placements.length,156);
  assert.equal(earned.rows.length,958);assert.equal(scales.rows.length,115);
  const cases=[],spells=structuredClone(base.spells),levels=structuredClone(base.levels);
  assert.deepEqual(spells.map(s=>s.id),lib.entries.map(s=>s.id));
  let funded=0,scaled=0;
  for(const s of spells){
    const {id,level}=s;
    assert.equal(s.owner,'6.'+(level+1));
    assert.equal(s.level,lib.lookup(id).level);
    s.access=joined.conditionsById[id];
    s.earned=earned.rows.filter(r=>r.id===id).map(({actor,ref,cls,ranks,ritual})=>{
      assert(s.access.candidates.includes(ref));
      assert.deepEqual(ranks,s.castRanks);
      assert.equal(ritual,s.scenes.some(x=>x.includes('/ritual/')));
      funded+=ranks.length+Number(ritual);
      return {actor,ref,cls,ranks,ritual};
    });
    assert.deepEqual(s.earned.map(r=>r.actor),seats);
    if(id==='greater-invisibility'){
      assert.deepEqual(s.decisions.parameters,['willing-recipient']);
      s.decisions.parameters=['self-or-touched-creature'];
    }
    if([4,5].includes(level)){
      const q=scales.rows.find(r=>r.id===id);
      assert.equal(q.owner,s.owner);
      const checks=q.checks.map(a=>[a.actor,a.mode,a.rank].join('/'));
      const expected=s.earned.flatMap(a=>[...a.ranks.map(k=>[a.actor,'slot',k].join('/')),
        ...(a.ritual?[[a.actor,'ritual',level].join('/')]:[])]);
      assert.deepEqual(checks.sort(),expected.sort());
      s.scaleCases=checks.length;
      s.scaleVariants=q.checks.reduce((n,x)=>n+x.values.length,0);
      scaled+=s.scaleVariants;
    }
    const add=(file,kind)=>{
      if(!s.entries.some(([p])=>p===file))s.entries.push([file,kind]);
    };
    if([3,6].includes(level)){
      const w=worlds.find(x=>x.id===id);
      assert.equal(w.owner,s.owner);assert.deepEqual(w.source,[s.source,s.page]);
      assert.equal(w.qualified,false);
      assert.deepEqual(w.ranks,s.castRanks);assert.deepEqual(w.sceneKeys,s.scenes);
      for(const p of w.isolated){
        assert(world.files[p]);pin(dir+p,world.files[p]);add(p,'world subset');
      }
      s.world=w.requires;
    }
    if(id==='lightning-bolt')add(line,'loose and carried objects on shared reader');
    const local=placements.filter(r=>r.id===id);
    if(local.length){
      assert.deepEqual([...new Set(local.map(x=>x.actor))].sort(),[...seats].sort());
      for(const r of local)assert(s.castRanks.includes(r.rank));
      add('6.5/r6/casts.json','disposable placement reader');
    }
    s.open=s.open.filter(x=>!['resolve held sources','confirm held item and physical charge settlement'].includes(x));
    if(s.access.held.length)s.open.push('resolve held sources');
    if(s.access.conditional.length)s.open.push('verify issued award or item, activation and settlement');
    if(s.entries.length)s.status='partial';
    assert.notEqual(s.status,'proven');
    for(const scene of s.scenes){
      assert.equal(scene.split('/')[0],id);
      for(const rank of scene.includes('/ritual/')?[level]:s.castRanks)
        for(const actor of seats)cases.push([scene,rank,actor].join('/'));
    }
  }
  assert.deepEqual([funded,scaled],[4116,810]);
  assert.deepEqual(cases.sort(),[...base.cases].sort());
  assert.equal(new Set(cases).size,12378);
  for(const t of levels){
    const group=spells.filter(s=>s.owner===t.owner);
    assert.equal(group.length,t.total);
    for(const k of ['candidates','conditional','held','aliases'])t[k]=group.reduce((v,s)=>v+s.access[k].length,0);
    for(const k of ['absent','book-only','unverified','partial','proven'])t[k]=group.filter(s=>s.status===k).length;
    t.cases=cases.filter(c=>group.some(s=>s.id===c.split('/')[0])).length;
  }
  const totals=Object.fromEntries([...Object.keys(base.totals),'cases'].map(k=>[k,levels.reduce((v,t)=>v+t[k],0)]));
  return {revision:8,edition:base.edition,inputs:{...input},release:base.release,excluded:base.excluded,
    levels,totals,spells,cases:base.cases};
}
const files=['1.6/r8/origins.json','1.8/r8/worklist.json'];
const expected=[joined.register,report()];
function validate(register,worklist){
  assert.deepEqual(register,expected[0]);
  assert.deepEqual(worklist,expected[1]);
}
if(require.main===module){
  if(process.argv[2]==='--write'){
    for(const [i,f] of files.entries()){
      const p=path.join(root,dir+f);
      fs.mkdirSync(path.dirname(p),{recursive:true});
      fs.writeFileSync(p,JSON.stringify(expected[i])+'\n',{flag:'wx'});
    }
  }
  const saved=files.map(f=>JSON.parse(read(dir+f)));
  validate(...saved);
  const bad=[
    a=>a.changed[0].variants[0].units=-1,a=>a.aliases.pop(),a=>a.rows.pop(),
    a=>a.changed.find(x=>x.hold).hold=false,
    (_,w)=>w.spells.find(x=>x.id==='greater-invisibility').decisions.parameters=['willing-recipient'],
    (_,w)=>w.spells[0].access.candidates.push('xml-item-2/1'),
    (_,w)=>w.spells[0].earned[1].actor='hero',(_,w)=>w.cases[0]=w.cases[1],
    (_,w)=>w.spells[0].status='proven',(_,w)=>w.spells[0].owner='6.2',
    (_,w)=>w.inputs[dir+'1.8/r5/worklist.json']='stale'
  ];
  for(const mutate of bad){
    const clone=structuredClone(saved);mutate(...clone);
    assert.throws(()=>validate(...clone),assert.AssertionError);
  }
  console.log(JSON.stringify({totals:saved[1].totals,held:saved[0].held,heldGroups:saved[0].heldGroups,
    blocked:saved[0].changed.filter(x=>x.hold).map(x=>x.id),refused:bad.length}));
}
module.exports={validate};
