'use strict';
// Read-only by default. Individual receipts cover only the stated behavior.
// Every row remains open for the end-to-end checks. R1 and R2 stay with 3.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),ev='evidence/production/spells/',dir='6/r15/';
const read=p=>fs.readFileSync(path.join(root,p));
const sha=p=>crypto.createHash('sha256').update(read(p)).digest('hex');
const csv='design/production/spells-redistribution-r4.csv',frozen='1.8/r5/worklist.json',current='1.8/r8/worklist.json';
const assignments=sha(csv),pins={};
assert.equal(assignments,'1673a7daef74f9bbd9b9119d7c02b573a743800a521c3f11c1e1332a7f765907');
function pin(p){
  assert(!p.includes('..')&&!path.isAbsolute(p));
  pins[p]=sha(ev+p);
  return p;
}
const get=p=>JSON.parse(read(ev+pin(p)));
const w=get(current),r5=get(frozen);
assert.equal(pins[current],'246f88b2ec5cb2ed9d17a4298b8a89a9d48bcd343997d4c31893f48e60ae105d');
assert.equal(pins[frozen],'c359e79b629ffb619f6e52c72ea78e0a222ad29021d363dcf398ef401391a452');
assert(w.edition.startsWith('6d41e6897a3c')&&w.edition===r5.edition);
const rows=new Map(),cases=new Set();
const owner=[1,1,4,2,3,3,2,4],seats=['ally','hero'];
for(const b of w.spells){
  const {id,level,owner:node,source,batch,access,scenes,castRanks}=b,review=owner[level];
  assert(!rows.has(id)&&node==='6.'+(level+1));
  assert.equal(r5.spells.find(r=>r.id===id).batch,batch);
  const grants=Object.fromEntries(Object.entries(access).map(([k,a])=>[k,a.length]));
  const keys=[];
  for(const scene of scenes){
    assert.equal(scene.split('/')[0],id);
    for(const rank of scene.includes('/ritual/')?[level]:castRanks)
      for(const seat of seats)keys.push([scene,rank,seat].join('/'));
  }
  for(const k of keys){assert(!cases.has(k));cases.add(k)}
  rows.set(id,{id,level,node,source,review,writer:review,batch,grants,keys,
    status:b.status,qualified:false,refs:[...new Set(b.entries.map(([p])=>pin(p)))],samples:[]});
}
assert.equal(rows.size,479);
assert.deepEqual([...cases].sort(),[...w.cases].sort());
const packets=new Map();
for(const line of read(csv).toString().trim().split(/\r?\n/).slice(1)){
  const [packet,a,b,l,batch,id]=line.split(','),r=rows.get(id);
  assert(!r.packet&&r.review===+a&&r.level===+l&&r.batch===batch);
  r.packet=packet;
  if(packet.startsWith('R'))continue;
  r.writer=+b;
  if(!packets.has(packet))packets.set(packet,[]);
  packets.get(packet).push(id);
}
const count=filter=>[...rows.values()].filter(filter).length;
assert.equal(count(r=>r.review===3&&r.writer===1),20);
assert.equal(count(r=>r.review===3&&r.writer===4),5);
assert.equal(count(r=>r.packet?.startsWith('R')&&r.writer===3),7);
function note(id,...paths){
  const r=rows.get(id);assert(r,id);
  for(const p of paths)if(!r.refs.includes(p))r.refs.push(pin(p));
  r.status='partial';
}
function sample(id,p,records){
  const r=rows.get(id);
  assert.deepEqual([...new Set(records.map(t=>t.actor))].sort(),seats,p);
  const ranks=new Set();
  for(const t of records){
    assert(!t.id||t.id===id);
    assert(Number.isInteger(t.rank)&&t.rank>=r.level&&t.rank<=7);
    ranks.add(t.rank);
    const c=t.context||t.mode;
    if(['board','field','room'].includes(c))
      assert(r.keys.some(k=>k.endsWith('/'+[c,t.rank,t.actor].join('/'))),p);
  }
  note(id,p);
  r.samples.push({p,n:records.length,ranks:[...ranks].sort()});
}
const groups={A1:'6.4/phone-a1',A2:'6.5/phone-a2',A3:'6.5/engine-a3',B1:'6.4/phone-b1',
  B2:'6.5/phone-b2',B3:'6.4/phone-b3',B4:'6.6/phone-b4',B5:'6.5/engine-b5',
  C1:'6.7/phone-c1',C2:'6.5/phone-c2',C3:'6.6/phone-c3'};
assert.deepEqual([...packets.keys()].sort(),Object.keys(groups).sort());
for(const [key,ids] of packets){
  const base=groups[key]+'/';
  for(const id of ids){
    note(id,base+'receipt.md');
    if(key!=='C1')note(id,base+'inputs.sha256');
    if(key==='A3'&&rows.get(id).level===5)note(id,'6.6/engine-a3/receipt.md');
  }
  if(['A2','B2','B4','C2','C3'].includes(key)){
    const p=base+'casts.json',data=get(p);
    const list=Array.isArray(data)?data.flatMap(t=>t.outputs?t.outputs.map(o=>({...o,id:t.id})):[t]):
      Object.entries(data).flatMap(([id,x])=>x.map(t=>({...t,id})));
    assert.deepEqual([...new Set(list.map(t=>t.id))].sort(),[...ids].sort());
    for(const id of ids){
      const r=rows.get(id),a=list.filter(t=>t.id===id);
      const keys=new Set(a.map(t=>[t.context||t.mode,t.rank,t.actor].join('/')));
      for(const k of r.keys)assert(keys.has(k.split('/').slice(-3).join('/')),id);
      sample(id,p,a);
    }
  }
}
for(const id of ['bless','healing-word','regenerate','detect-magic','fly','counterspell'])
  note(id,'3/r4-integration/receipt.md','3/r4-integration/sequence.jsonl');
note('cure-wounds','3/r4-integration/receipt.md');
note('rope-trick','6.3/engine-r6/receipt.md','6.3/engine-r6/inputs.sha256');
for(const id of ['locate-creature','far-step','gravity-sinkhole','raulothims-psychic-lance','negative-energy-flood','synaptic-static']){
  const r=rows.get(id),version=['locate-creature','far-step'].includes(id)?'r11':'r14';
  const p=r.node+'/'+version+'/'+id+'.json',d=get(p);
  assert.equal(id,d.id);assert.equal(r.keys.length,d.outputs.length);
  assert.equal(new Set(d.outputs.map(t=>[t.context,t.rank,t.actor].join('/'))).size,r.keys.length);
  note(id,'6.5/'+version+'/inputs.sha256','6.5/'+version+'/receipt.md',r.node+'/r11/receipt.md');
  sample(id,p,d.outputs);
}
for(const [p,n] of [['6.4/world-r36-influence/cases.json',6],['6.7/world-r39-control/cases.json',4]]){
  const cases=get(p),ids=new Set(cases.map(t=>t.id)),base=path.dirname(p)+'/';
  assert.equal(ids.size,n);
  for(const id of ids){
    sample(id,p,cases.filter(t=>t.id===id));note(id,base+'receipt.md',base+'inputs.sha256');
  }
}
for(const x of get('6.4/world-r36-wards/paid.json')){
  const base='6.4/world-r36-wards/';
  note(x.id,base+'receipt.md',base+'inputs.sha256');
  sample(x.id,base+'paid.json',x.records.map(([actor,rank,context])=>({actor,rank,context})));
}
for(const [base,ids] of [
  ['6.4/world-r39-zones/','sleet-storm stinking-cloud hunger-of-hadar wall-of-sand wall-of-water wind-wall'],
  ['6.7/world-r36-surfaces/','arcane-gate blade-barrier move-earth wall-of-ice wall-of-thorns'],
  ['6.4/world-r41/','tidal-wave conjure-barrage thunder-step pulse-wave gravity-fissure'],
  ['6.7/world-r37/','harm life-transference']]){
  for(const id of ids.split(' ')){
    const p=base+(id==='life-transference'?'transfers':id)+'.json';
    sample(id,p,get(p));
    note(id,base+'inputs.sha256');
    if(base.endsWith('r37/'))note(id,'6.7/world-r38/edges.json','6.7/world-r38/edges.sha256');
    else {
      note(id,base+'results.sha256');
      assert(read(ev+base+'results.sha256').toString().includes(pins[p]));
      if(!base.endsWith('r41/'))note(id,base+'receipt.md');
    }
  }
}

const levels=[],sources={},grants={},scenes={};
for(const [i,n] of [46,79,88,75,53,62,48,28].entries()){
  const a=[...rows.values()].filter(r=>r.level===i);assert.equal(a.length,n);
  const status=Object.fromEntries(['absent','book-only','unverified','partial','proven'].map(k=>[k,a.filter(r=>r.status===k).length]));
  assert.equal(status.proven,0);
  assert.equal(Object.values(status).reduce((a,b)=>a+b),n);
  for(const r of a){
    assert.equal(r.status==='partial',r.refs.length>0);
    const src=sources[r.source]??={ids:0,cases:0,partial:0};
    src.ids++;src.cases+=r.keys.length;src.partial+=Number(r.status==='partial');
    for(const [k,v] of Object.entries(r.grants))grants[k]=(grants[k]||0)+v;
    for(const key of r.keys){const scene=key.split('/').at(-3);scenes[scene]=(scenes[scene]||0)+1}
  }
  levels.push({level:i,ids:n,review:owner[i],cases:a.flatMap(r=>r.keys).length,...status});
}
for(const [k,v] of Object.entries(grants))assert.equal(v,w.totals[k]);
assert.equal(Object.values(scenes).reduce((a,b)=>a+b),12378);
const report={revision:15,edition:w.edition,assignments,pins,sources,grants,scenes,levels,
  qualified:0,rows:[...rows.values()]};
function validate(candidate){assert.deepEqual(candidate,report)}
if(require.main===module){
  const file=dir+'coverage.json';
  if(process.argv[2]==='--write'){
    fs.mkdirSync(path.join(root,ev,dir),{recursive:true});
    fs.writeFileSync(path.join(root,ev,file),JSON.stringify(report)+'\n',{flag:'wx'});
  }
  const saved=JSON.parse(read(ev+file));validate(saved);
  const changes=[
    d=>d.rows.pop(),d=>d.rows[0].keys.pop(),d=>d.rows[0].review++,
    d=>d.rows.find(r=>r.packet==='A2').writer=3,d=>d.rows.find(r=>r.packet==='R2').writer=4,
    d=>d.pins[current]='bad',d=>d.rows[0].qualified=true,d=>d.rows[0].grants.held++,
    d=>d.rows.find(r=>r.samples.length).samples[0].ranks.pop(),
    d=>d.rows.find(r=>r.refs.length).refs.pop(),d=>d.levels[0].partial++,
    d=>d.scenes.board++,d=>d.assignments='bad'
  ];
  for(const change of changes){
    const d=structuredClone(saved);change(d);
    assert.throws(()=>validate(d),assert.AssertionError);
  }
  console.log(JSON.stringify({digest:sha(ev+file),levels,scenes,grants,pins:Object.keys(pins).length,
    partial:count(r=>r.status==='partial'),qualified:0,refusals:changes.length}));
}
module.exports={validate};
