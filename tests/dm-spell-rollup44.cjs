'use strict';
// Chat 3 inventory r44. Read archived receipts only. A sampled key never
// certifies an entire effect, grant, scene, level or shared feature.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),ev='evidence/production/spells/',docs='design/production/spells-';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const sorted=a=>[...new Set(a)].sort(),words=s=>s.split(' ');
const pins={},data=new Map(),seats=['ally','hero'];
function pin(p,digest){
  assert(!path.isAbsolute(p)&&!p.includes('..'));
  if(!data.has(p)){
    const text=read(ev+p);
    data.set(p,text);pins[p]=hash(text);
  }
  if(digest)assert(pins[p].startsWith(digest),p);
  return p;
}
const get=p=>JSON.parse(data.get(pin(p)));
function listed(manifest,p){
  const matches=data.get(pin(manifest)).split(/\r?\n/).filter(l=>l.endsWith('  '+p));
  assert.equal(matches.length,1,manifest+' '+p);
  assert.match(matches[0],/^[0-9a-f]{64}  /);
  return matches[0].slice(0,64);
}
const checked=(m,p)=>get(pin(p,listed(m,ev+p)));
const old='6/r22/coverage.json',file='6/r44/coverage.json';
const baseline=get(pin(old,'cb0555a966aadb32af0e9486d90099fdbcedfe0d7139871ece3e14c27e76ef74'));
assert.equal(baseline.revision,22);
for(const [p,h] of Object.entries(baseline.pins))pin(p,h);
assert.equal(hash(read(docs+'redistribution-r4.csv')),baseline.assignments);
const report=structuredClone(baseline),rows=new Map(report.rows.map(r=>[r.id,r]));
Object.assign(report,{revision:44,pins});
const r5=get(pin('1.8/r5/worklist.json','c359e79b629f'));
const r8=get(pin('1.8/r8/worklist.json','246f88b2ec5c'));
const owners=[1,1,4,2,3,3,2,4];
assert.equal(report.rows.length,479);assert.equal(rows.size,479);
const keys=report.rows.flatMap(r=>r.keys).sort();
assert.equal(keys.length,12378);assert.equal(new Set(keys).size,12378);
assert.deepEqual(keys,[...r8.cases].sort());
for(const w of [r5,r8]){
  assert.equal(w.edition,report.edition);
  assert.equal(w.spells.length,479);
  for(const {id,owner,source,level,batch} of w.spells){
    const r=rows.get(id);
    assert.deepEqual([r.source,r.level,r.node,r.batch,r.review,r.qualified],
      [source,level,owner,batch,owners[level],false],id);
  }
}
const wf=pin('5/world-r56/coverage.json','4cfedaaabe03'),world=get(wf);
assert.equal(world.edition,report.edition);assert.equal(world.roster,report.assignments);
assert.equal(world.rows.length,123);
for(const row of world.rows){
  const r=rows.get(row.id);
  assert([3,6].includes(r.level)&&r.keys.length===row.expected&&row.status==='partial');
  for(const k of ['source','level','review','writer','node','batch','grants','qualified'])
    assert.deepEqual(r[k],row[k],row.id+' '+k);
}
// Validate only the frozen packet rows. Later packets can append to the queue.
// Checkboxes may be acknowledged later without changing the original text.
const groups={S1:5,S3:4,'routes-r30':5,'zones-r35':6,'travel-r7':5,S5:2};
const lines=read(docs+'rolling.csv').trimEnd().split(/\r?\n/);
const selected=lines.filter((l,i)=>!i||Object.hasOwn(groups,l.split(',')[0]));
const roster=selected.join('\n')+'\n';
assert.equal(hash(roster),'448c4e1d15d0095cd2e34d46a645ddd0123acfe2643125d1c6d1ee07cfd2dbad');
report.rolling=hash(roster);
const notes=['','integration','world','dm','handoff'].map((p,i)=>i?read(docs+p+'.md'):'');
function line(text,...keys){
  const hits=text.split(/\r?\n/).filter(l=>keys.every(k=>l.includes(k)));
  assert.equal(hits.length,1,keys[0]);
  return hits[0].replace(/^- \[[ x]\] /,'- ');
}
function approvals(packet,a,b,books){
  const direction=a+' → '+b,clause=packet+' · '+direction+' · r22 cb0555a966aa · edition 6d41e6897a3c';
  const offer=line(books[a],packet+' —',direction,a===1?'To 4':a===4?'To 2':b===2?'To 1,2':'To 4');
  const accept=line(books[b],'Accepted from '+a+' · '+clause);
  assert(/no exclusions/i.test(accept));
  if(packet!=='S5')assert(offer.includes('cb0555a966aa')&&offer.includes('6d41e6897a3c'));
  else assert(offer.includes('Accepted without exclusions'));
  const t={clause,offer:hash(offer),accept:hash(accept),ids:[]};
  if(a!==1){
    t.confirm=hash(line(books[1],packet==='zones-r35'?'zones-r35 —':'Confirmed · '+clause,
      direction,'cb0555a966aa','6d41e6897a3c'));
    t.ack=hash(line(books[a],packet==='routes-r30'?'Accepted from 2 and confirmed by 1':'Accepted from '+b,clause));
  }
  return t;
}
for(const l of selected.slice(1)){
  const [packet,a,b,level,batch,id]=l.split(','),r=rows.get(id);
  assert.deepEqual([r.review,r.writer,r.packet,r.level,r.batch,r.status,r.refs,r.samples],
    [+a,+a,undefined,+level,batch,'absent',[],[]],id);
  const transfer=report.transfers[packet]??=approvals(packet,+a,+b,notes);
  transfer.ids.push(id);r.packet=packet;r.writer=+b;
}
for(const [packet,n] of Object.entries(groups))assert.equal(report.transfers[packet].ids.length,n);
assert.equal(report.rows.filter(r=>r.writer!==r.review).length,78);
function refs(id,...paths){
  const r=rows.get(id);assert(r,id);
  for(const p of paths)if(!r.refs.includes(p))r.refs.push(pin(p));
  r.status='partial';
}
function modules(id,m){
  const r=rows.get(id);
  for(const prefix of ['tests','campaign'])listed(m,prefix+'/spell-levels/'+r.level+'/'+id+'.cjs');
}
// Prose evidence stays a scoped reference. In particular, "one restored
// room example" supplies no specific actor or payment key by itself.
for(const [m,digest,ids] of [
  ['6.1/engine-s1/inputs','86ec4e6e391d','mind-sliver sapping-sting sword-burst'],
  ['6.2/engine-s1/inputs','882d28ca10d0','frost-fingers magnify-gravity'],
  ['6.1/engine-s3/inputs','03a071659481','booming-blade green-flame-blade'],
  ['6.1/engine-s3/bonus','7853d266089c','magic-stone zephyr-strike'],
  ['6.5/engine-zones-r35/inputs','1f03d6a46324','evards-black-tentacles wall-of-fire'],
  ['6.6/engine-zones-r35/inputs','ef596825860d','cloudkill dawn insect-plague maelstrom'],
  ['6.6/engine-r21/inputs','249b91b57a26','contagion']
]){
  const manifest=pin(m+'.sha256',digest);
  for(const id of words(ids)){
    modules(id,manifest);refs(id,manifest,path.posix.dirname(m)+'/receipt.md');
    if(id==='zephyr-strike')refs(id,'6.2/engine-s3/receipt.md');
  }
}
report.limitations.contagion='R2 preserved. Use engine-r21 for explicit delegation, pending choice and dispel. Live host prompting remains open.';
for(const [dir,ids] of [['8.3/house-r9','bless detect-magic'],['7.8/r10','scorching-ray']])
  for(const id of words(ids))refs(id,dir+'/receipt.md',dir+'/inputs.sha256');
for(const [dir,p,ids] of [
  ['4.6/world-r58','contacts','spirit-guardians'],
  ['4.6/world-r63','motion','compulsion'],['4.6/world-r63','strike-motion','booming-blade zephyr-strike'],
  ['5.4/world-r60','clairvoyance','clairvoyance'],['5.8/world-r59','misty','misty-step'],
  ['5.8/world-r62-arrivals','routes','gravity-sinkhole far-step']
]){
  const m=dir+(p==='routes'?'/results.sha256':'/checks.sha256'),f=dir+'/'+p+'.json';
  checked(m,f);
  for(const id of words(ids))refs(id,m,f,dir+'/inputs.sha256');
}
const access=pin('2.8/r24/eligibility.json','5c4e488c46b2');
assert.equal(get(access).edition,report.edition);
for(const dir of ['2.8/r24','2.4/r21','2.6/r25','2.6/r28','2.6/r29','2.6/r30','2.6/r32','2.6/r35']){
  pin(dir+'/inputs.sha256');pin(dir+'/receipt.md');
}

// Do not synthesize a missing seat, scene, rank or payment from another row.
// Validate the recorded variants independently of their shared worklist key.
const observed=new Set(),appended=[];
function match(id,list,n){
  const row=rows.get(id),ranks=new Set(),variants=new Set(),local=new Set(),actors=new Set();
  assert.equal(list.length,n,id);
  let rituals=0;
  for(const x of list){
    const {actor,rank,context}=x,ritual=x.mode==='ritual';
    assert(!x.held&&(!Object.hasOwn(x,'id')||id===x.id),id);
    assert(seats.includes(actor)&&Number.isInteger(rank)&&rank>=row.level&&rank<=7);
    assert(!('mode' in x)||['slot','ritual'].includes(x.mode),id);
    if(ritual){assert.equal(rank,row.level);rituals++}
    for(const k of ['paid','slotSpent','debit'])if(k in x)assert.equal(x[k],ritual?0:1,id);
    assert.match(x.digest??x.journal??x.restored,/^[0-9a-f]{64}$/,id);
    const available=row.keys.filter(k=>{
      const [,route,,,place,l,seat]=k.split('/');
      return route===(ritual?'ritual':'slot')&&seat===actor&&+l===rank&&
        (context===undefined||place===context);
    });
    assert(available.length,id);
    if(context!==undefined){assert.equal(available.length,1,id);local.add(available[0])}
    const signature=JSON.stringify([actor,rank,context,ritual,x.variant]);
    assert(!variants.has(signature),id+' duplicate '+signature);
    variants.add(signature);ranks.add(rank);actors.add(actor);
  }
  return {n,ranks:sorted(ranks),actors:sorted(actors),rituals,sceneKeys:local.size,observed:sorted(local)};
}
function sample(id,p,list,n){
  const r=rows.get(id);assert.equal(r.samples.length,0,id);
  const record={p,...match(id,list,n)};
  for(const key of record.observed){assert(!observed.has(key));observed.add(key)}
  refs(id,p);r.samples.push(record);appended.push(record);
}
// A few result files were linked directly in receipts. Keep their exact
// content hash independently of the source-only inputs manifests.
const individual={
  'grasping-vine':'7a3d39afd51440696d682c028c51a9a45352b0ada2491584c21567cf684283a0',
  'otilukes-resilient-sphere':'e9445920f5b56fa1f087e56b5527369514ca50e256d5c92f0351fe1df48acde7',
  'watery-sphere':'a4b9824fe4b2f641d86a97b436b0566b9d7bacfcef534bc44e232759628b8da2',
  'temporal-shunt':'f9792b76d396b7ad72a2de7d9917d05e52480207a9320b97c912a19510428d4e',
  'conjure-volley':'c57d4638bf182b583edec996ab54dfaa3881d3223a4c8403cb1aa57a9f4ed3d3',
  'swift-quiver':'21e81ef488b15f9e0ee0c9f221fec5674fe7d4f79de0f33e65857dd205eb884a'
};
for(const [base,digest,counts] of [
  ['6.6/r26','3dd657601bef',{'raise-dead':6,reincarnate:6}],
  ['6.5/r27','b2b9aab5fedf',{fabricate:8,'stone-shape':24,'create-spelljamming-helm':18,creation:6}],
  ['6.6/r31','00bfeaebdf6d',{dream:6,geas:6,'modify-memory':18,'rarys-telepathic-bond':20}],
  ['6.5/r33','ddc905a6370a',{'grasping-vine':24,'otilukes-resilient-sphere':24,'watery-sphere':24}],
  ['6.5/r34','8cb62a61efa1',{'find-greater-steed':8,'giant-insect':24,'summon-greater-demon':24,
    'danse-macabre':18,'infernal-calling':6,'planar-binding':12}],
  ['6.5/r36','36572fc02f9d',{'hallucinatory-terrain':8,'mordenkainens-private-sanctum':8,scrying:6}],
  ['6.5/r37','df050b1e96ed',{confusion:4,'mordenkainens-faithful-hound':4,'bigbys-hand':3,enervation:3}],
  ['6.5/r38','e17bf15004e0',{'control-water':4,'control-winds':18,'wrath-of-nature':18}],
  ['6.6/r39','4f7cd9a148ce',{hallow:1,'wall-of-light':1,'wall-of-stone':1}],
  ['6.5/r40','e73c6c041efa',{'galders-speedy-courier':24,'leomunds-secret-chest':24}],
  ['6.6/r41','325d2de3b85e',{'temporal-shunt':12}],
  ['6.6/r42','67590c5670a2',{'conjure-volley':1,'swift-quiver':1}]
]){
  const version=base.split('/')[1],manifest=pin(base+'/inputs.sha256',digest);
  const m=['r34','r38'].includes(version)?base+'/results.sha256':manifest;
  for(const [id,n] of Object.entries(counts)){
    const r=rows.get(id),p=r.node+'/'+version+'/'+id+'.json';
    assert.equal(r.writer,3);modules(id,manifest);
    const d=individual[id]?get(pin(p,individual[id])):checked(m,p);
    assert.equal(d.id,id);
    const list=version==='r39'?[d]:d.outputs;
    sample(id,p,list.map(x=>{
      if(id==='control-water'){
        assert(['flood','wave','redirect','whirlpool'].includes(x.mode));
        return {...x,variant:x.mode,mode:'slot'};
      }
      if(id==='planar-binding'){assert.equal(typeof x.save,'boolean');return {...x,variant:x.save}}
      if(id==='temporal-shunt'){assert(['casting','attack'].includes(x.kind));return {...x,variant:x.kind}}
      return x;
    }),n);
    refs(id,manifest,m,base+'/receipt.md');
    if(version==='r37'&&r.level===5)refs(id,'6.6/r37/receipt.md');
  }
}
for(const [p,m,ids] of [
  ['6.6/r31/joined.json','6.6/r31/inputs.sha256','dream geas modify-memory rarys-telepathic-bond'],
  ['6.6/r37/joined.json','6.5/r37/inputs.sha256','bigbys-hand'],
  ['6.6/r39/counter.json','6.6/r39/inputs.sha256','wall-of-light']
]){
  const x=checked(m,p);
  assert.deepEqual(sorted([x].flat().map(t=>t.id)),words(ids).sort());
  for(const id of words(ids))refs(id,p);
}
const continuations=pin('6.5/r33/continuations.json','45a606ba5d30');
for(const id of words('grasping-vine watery-sphere otilukes-resilient-sphere')){
  assert.deepEqual(get(continuations).results.filter(x=>x.id===id&&x.veto).map(x=>x.actor).sort(),seats);
  refs(id,continuations);
}
// Explicit actor and rank are required for the paid rows. A reported scene
// is credited only where the owner printed it, independently from a variant.
for(const [id,dir,name,which,n] of [
  ['gate-seal','r61-seal','cases','inputs',8],
  ['passwall','r61-passwall','passwall','results',6],
  ['teleportation-circle','r61-circle','teleportation-circle','checks',6],
  ['transmute-rock','r61-rock','transmute-rock','results',48],
  ['tree-stride','r61-tree','tree-stride','checks',18],
  ['dream-of-the-blue-veil','r64-dream','dream-of-the-blue-veil','checks',4],
  ['teleport','r64-teleport','teleport','checks',12],
  ['plane-shift','r64-plane','cases','inputs',2],
  ['etherealness','r64-ethereal','cases','results',2],
  ['mordenkainens-magnificent-mansion','r64-mansion','mordenkainens-magnificent-mansion','results',2]
]){
  const r=rows.get(id);assert.equal(r.writer,2);
  const base=r.node+'/world-'+dir+'/',p=base+name+'.json',m=base+which+'.sha256';
  const inputs=base+'inputs.sha256',d=checked(m,p);
  modules(id,inputs);refs(id,p,m,inputs);
  if(which!=='checks')refs(id,base+'receipt.md');
  if(which==='results')for(const f of [inputs,base+'receipt.md'])pin(f,listed(m,ev+f));
  if(id==='teleport'||id==='dream-of-the-blue-veil'){
    const list=d.rows||d;
    assert.equal(list.length,n);
    assert.deepEqual(sorted(list.map(x=>x.actor)),seats);
    assert(list.every(x=>!('rank' in x)));
    continue;
  }
  let list=d.outputs||d;
  if(id==='tree-stride')list=d.map(x=>({...x,context:x.mode,mode:'slot'}));
  if(id==='transmute-rock'){
    assert.equal(d.id,id);
    list=d.records.map(([actor,rank,context,variant,digest])=>({actor,rank,context,variant,digest}));
  }
  sample(id,p,list,n);
}

const ward='6.6/world-r65-circle/';
checked(ward+'checks.sha256',ward+'portal-ward.json');
for(const id of ['gate-seal','teleportation-circle'])
  refs(id,ward+'inputs.sha256',ward+'portal-ward.json',ward+'checks.sha256');
for(const r of rows.values()){
  assert.equal(r.status==='partial',r.refs.length>0);
  assert.equal(r.refs.length,new Set(r.refs).size);
  assert(r.refs.every(p=>pins[p]));
  assert.equal(r.qualified,false);
  if([4,5].includes(r.level))assert.equal(r.status,'partial',r.id);
}
const added=report.rows.filter((r,i)=>baseline.rows[i].status!==r.status);
assert(added.every(r=>r.status==='partial'&&r.writer===rows.get(r.id).writer));
for(const l of report.levels){
  const level=report.rows.filter(r=>r.level===l.level);
  for(const k of ['partial','absent','book-only','unverified','proven'])
    l[k]=level.filter(r=>r.status===k).length;
  assert.equal(l.proven,0);
  assert.equal(l.ids,l.partial+l.absent+l['book-only']+l.unverified);
}
for(const [id,totals] of Object.entries(report.sources))
  totals.partial=report.rows.filter(r=>r.source===id&&r.status==='partial').length;
assert.equal(report.qualified,0);
assert.deepEqual(report.grants,{candidates:8004,conditional:64,aliases:2,held:1011});
const count=name=>appended.reduce((sum,item)=>sum+item[name],0);
report.increment={transferred:selected.length-1,added:added.length,files:appended.length,
  samples:count('n'),rituals:count('rituals'),sceneKeys:observed.size};
assert.equal(count('sceneKeys'),observed.size);
const validate=candidate=>assert.deepEqual(candidate,report);
if(require.main===module){
  let refusals=0;
  function reject(f){assert.throws(f,assert.AssertionError);refusals++}
  const grp='zones-r35',without=notes.slice();
  without[4]=without[4].replace('Accepted from 3 · zones-r35','Pending from 3 · zones-r35');
  reject(()=>approvals(grp,3,4,without));
  const audit=get('6.5/r37/confusion.json').outputs;
  for(const delta of [{actor:'unearned'},{rank:3},{context:'unknown'},{mode:'ritual'},{held:true},{paid:0},audit[1]])
    reject(()=>match('confusion',[{...audit[0],...delta},...audit.slice(1)],4));
  if(process.argv[2]==='--write'){
    fs.mkdirSync(path.dirname(path.join(root,ev,file)),{recursive:true});
    fs.writeFileSync(path.join(root,ev,file),JSON.stringify(report)+'\n',{flag:'wx'});
  }
  const saved=JSON.parse(read(ev+file));validate(saved);
  for(const mutate of [
    x=>x.transfers.S5.ids.pop(),x=>x.rows.find(r=>r.id==='passwall').review=2,
    x=>x.rows.find(r=>r.id==='passwall').writer=3,x=>x.grants.held--,
    x=>x.rows.find(r=>r.id==='confusion').qualified=true,x=>x.increment.sceneKeys++
  ]){
    const v=structuredClone(saved);mutate(v);reject(()=>validate(v));
  }
  console.log(JSON.stringify({digest:hash(read(ev+file)),pins:Object.keys(pins).length,levels:report.levels,
    ...report.increment,partial:report.rows.filter(r=>r.status==='partial').length,
    qualified:report.qualified,refusals}));
}
module.exports={validate};
