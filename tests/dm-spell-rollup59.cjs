'use strict';
// Archive join only. The r44 digest authenticates its 416 historical pins.
// Read only changed evidence and handoffs, never replay the old comparison.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const docs='design/production/spells-',ev='evidence/production/spells/';
const old='6/r44/coverage.json',base=read(ev+old);
const previous='839ea6ed776a3d65ec8c30e51e2183931adc68ea00551a50af8d51dc88f0af04';
assert.equal(hash(base),previous);
const report=JSON.parse(base),rows=new Map(report.rows.map(r=>[r.id,r])),pins=report.pins;
const words=s=>s.split(' '),sort=s=>[...new Set(s)].sort();
assert.equal(report.revision,44);assert.equal(Object.keys(pins).length,416);
assert.equal(rows.size,479);assert.equal(report.qualified,0);
assert.equal(pins['6/r22/coverage.json'].slice(0,12),'cb0555a966aa');
assert.equal(pins['1.8/r5/worklist.json'].slice(0,12),'c359e79b629f');
assert.equal(report.edition.slice(0,12),'6d41e6897a3c');
pins[old]=previous;
const cache=new Map();
function pin(p,h){
  assert(!p.includes('..')&&!path.isAbsolute(p)&&h?.length>=12,p);
  if(!cache.has(p)){
    const raw=read(ev+p),digest=hash(raw);
    if(Object.hasOwn(pins,p))assert.equal(digest,pins[p],p);
    pins[p]=digest;cache.set(p,raw);
  }
  assert(pins[p].startsWith(h),p);
  return p;
}
function entry(m,p){
  const hits=cache.get(m).split(/\r?\n/).filter(x=>x.endsWith('  '+p));
  assert.equal(hits.length,1,m+' '+p);
  assert.match(hits[0],/^[a-f0-9]{64}  /);
  return hits[0].slice(0,64);
}
function result(m,p,h=entry(m,ev+p)){
  const f=pin(p,h);
  return JSON.parse(cache.get(f));
}
const before=new Map(report.rows.map(r=>[r.id,{status:r.status,writer:r.writer}]));
const csv=read(docs+'rolling.csv'),approved='70625ab6ca3eb066d477748a4760459d751e8d01fa83e1a777e082d6c0dfc96b';
assert.equal(hash(csv),approved);
const lines=csv.trimEnd().split(/\r?\n/);
assert.equal(lines.length,52);
assert.equal(hash(lines.slice(0,28).join('\n')+'\n'),report.rolling);
const books=[null,'integration','world','dm','handoff'].map(n=>n?read(docs+n+'.md').split(/\r?\n/):[]);
function note(k,...terms){
  const lines=books[k].filter(t=>terms.every(s=>t.includes(s)));
  assert.equal(lines.length,1,terms.join(' '));
  return hash(lines[0].replace(/^- \[[ x]\] /,'- '));
}
const edition='6d41e6897a3c',origin='cb0555a966aa',seen=new Set();
const counts={S2:4,S4:5,W2:8,W3:7};
function transfer(packet,a,b){
  const dir=a+' → '+b,clause=packet+' · '+dir+' · r22 '+origin+' · edition '+edition;
  const ack={clause,offer:note(a,'To '+b,packet+' — '+dir),
    accept:note(b,'Accepted from '+a+' · '+clause,'no exclusions'),ids:[]};
  if(a===4){
    ack.confirm=note(1,'Confirmed · '+clause);
    ack.ack=note(4,'Accepted from '+b+' · '+packet, packet==='W2'?'without exclusions':'No exclusions');
    ack.scope=note(4,'Reserved follow-ons',origin,edition);
  }else ack.scope=note(1,'These independent offers',origin,edition);
  return ack;
}
const acceptance=note(1,'Accepted · queue-r53 and W2-access','70625ab6ca3e','51 acknowledged rows');
for(const [i,l] of lines.slice(1).entries()){
  const [packet,a,b,level,batch,id]=l.split(','),r=rows.get(id);
  assert(r&&!seen.has(id));seen.add(id);
  assert.deepEqual([r.review,r.level,r.batch,r.qualified],[+a,+level,batch,false]);
  if(i<27){
    assert.equal(r.writer,+b);assert.equal(r.packet,packet);
    assert(report.transfers[packet].ids.includes(id));
  }else{
    assert(Object.hasOwn(counts,packet));
    assert.deepEqual([r.writer,r.packet,r.status,r.refs,r.samples],[+a,undefined,'absent',[],[]],id);
    const t=report.transfers[packet]??=transfer(packet,+a,+b);
    t.ids.push(id);r.packet=packet;r.writer=+b;
  }
}
for(const [p,n] of Object.entries(counts))assert.equal(report.transfers[p].ids.length,n);
Object.assign(report,{revision:59,rolling:approved,acceptance});
const changed=new Set(),observed=new Set(),appended=[];
function refs(id,...files){
  const r=rows.get(id);assert(r,id);changed.add(id);
  for(const f of files){
    assert(cache.has(f),f);
    if(!r.refs.includes(f))r.refs.push(f);
  }
  r.status='partial';
}
function source(id,owner,inputs,...files){
  const r=rows.get(id);assert.equal(r.writer,owner,id);
  for(const prefix of ['campaign','tests'])
    entry(inputs,prefix+'/spell-levels/'+r.level+'/'+id+'.cjs');
  refs(id,inputs,...files);
}
// The distinct payment route must agree with the actor and rank. A record
// lacking a scene never earns a scene key. Counter branches, continuations,
// secondary casts and narrative summaries stay references only.
function sample(id,p,records,size){
  const row=rows.get(id),local=new Set(),actors=[],ranks=[],unique=new Set();
  let rituals=0,cantrips=0;
  assert.equal(records.length,size,id);
  for(const t of records){
    const {actor,rank,context}=t;
    assert(!t.held&&!t.reply&&(!('id' in t)||t.id===id)&&(!('spell' in t)||t.spell===id));
    assert.match(t.digest??t.receipt??t.journal??t.cast??t.restored??t.paid,/^[0-9a-f]{64}$/,id);
    assert(Number.isInteger(rank)&&rank>=row.level&&rank<=7&&['hero','ally'].includes(actor),id);
    const route=t.mode??(rank===0?'cantrip':'slot');
    assert(['slot','ritual','cantrip'].includes(route));
    if(route==='ritual'){assert.equal(rank,row.level);rituals++}
    if(route==='cantrip'){assert.equal(rank,0);cantrips++}
    if('slotSpent' in t)assert.equal(t.slotSpent,Number(route==='slot'));
    const choices=row.keys.filter(k=>{
      const [,mode,,,place,l,seat]=k.split('/');
      return route===mode&&seat===actor&&+l===rank&&(context===undefined||place===context);
    });
    assert(choices.length>0,id+' '+actor+' '+rank);
    const tuple=[actor,rank,route,context].join('/');
    assert(!unique.has(tuple));unique.add(tuple);
    if(context!==undefined){
      assert.equal(choices.length,1,id);
      const key=choices[0];assert(!observed.has(key));
      assert(!row.samples.some(s=>s.observed?.includes(key)||(!s.observed&&s.ranks?.includes(rank))));
      local.add(key);observed.add(key);
    }
    actors.push(actor);ranks.push(rank);
  }
  const item={p,n:size,ranks:sort(ranks),actors:sort(actors),rituals,cantrips,sceneKeys:local.size,observed:sort(local)};
  refs(id,p);row.samples.push(item);appended.push(item);
}
for(const [dir,sha,receipt,ids] of [
  ['6.2/engine-s5','b0de6f30b5fa','500bd9f941a5','silvery-barbs tashas-caustic-brew'],
  ['6.3/engine-breath-r11','c73dc89f26e4','1db319b807ed','dragons-breath'],
  ['6.3/engine-links-r12','39049872a6f4','1204114c840f','blindness-deafness cloud-of-daggers dust-devil'],
  ['6.3/engine-veil-r13','224d3347dc94','c1330af63f19','invisibility'],
  ['6.8/engine-upper-r11','1ea2ddc8212f','7e431abcdc41','crown-of-stars mordenkainens-sword draconic-transformation divine-word'],
  ['6.8/engine-fields-r12','f28c45269b66','d8423d7a1c08','delayed-blast-fireball forcecage reverse-gravity prismatic-spray tether-essence'],
  ['6.8/engine-final-r13','3c2234bb4b57','7bbbf0c10d8d','sequester symbol whirlwind']
]){
  const m=pin(dir+'/inputs.sha256',sha),f=pin(dir+'/receipt.md',receipt);
  for(const id of words(ids))source(id,4,m,f);
}
for(const [base,sha,receipt,ids] of [
  ['6.2/r49','9b96d60289d4','5bbb085d9681','ceremony'],
  ['6.2/r51','cd52b37f3678','2d64517bde36','encode-thoughts beast-bond distort-value gift-of-alacrity'],
  ['6.8/r52','cacbb140dac4','7f59432d454e','create-magen simulacrum'],
  ['6.3/r53','74a1110cb870','af9db34488f6','find-steed flock-of-familiars summon-beast conjure-celestial resurrection']
]){
  const m=pin(base+'/inputs.sha256',sha),f=pin(base+'/receipt.md',receipt);
  for(const id of words(ids)){
    const dir=rows.get(id).node+'/'+base.split('/')[1],p=dir+'/'+id+'.json',data=result(m,p);
    assert.equal(data.id,id);source(id,3,m,f,p);
    if(dir!==base)refs(id,pin(dir+'/receipt.md',dir==='6.1/r51'?'c9f2db51d404':'ef3c1d5c3644'));
    if(id==='ceremony'){
      assert.equal(data.rows.length,6);
      assert(data.rows.every(t=>!('rank' in t)));
    }else sample(id,p,data.outputs??data.rows,1);
  }
}
const seventh='6.5/r56/',element='conjure-minor-elementals',wood='conjure-woodland-beings';
const rule=pin(seventh+'inputs.sha256','8c5a0cc4bf89'),ruleNote=pin(seventh+'receipt.md','bd006d053b68');
entry(rule,'tests/dm-spell-seventh.cjs');entry(rule,'campaign/dm-spell-conjuration.cjs');
for(const id of [element,wood]){
  assert.equal(rows.get(id).writer,3);refs(id,rule,ruleNote);
  report.limitations[id]='Rank 7 requires a verified private printed-thresholds appointment. '+
    (id===element?'One reviewed fixture. No campaign authority.':'No paid seventh-rank example.');
}
const seventhFile=seventh+element+'.json',paid=result(rule,seventhFile,'99b537e2c90537f400010ec788df276c1747cc33f47c94dcfcb85e51d47e44f6');
assert.equal(paid.id,element);assert.equal(paid.outputs[0].rank,7);
sample(element,seventhFile,paid.outputs,1);

for(const [dir,kind,digest,inputs,receipt,ids,name] of [
  ['6.1/world-r66-earth','checks','0f3d346d07d3','29ae92efddfa','cedb5ed9bf92','mold-earth'],
  ['6.1/world-r66-flames','results','dc22e067d51b','fe9d959148f6','2f2801a393ec','control-flames','cases'],
  ['6.1/world-r66-lure','inputs','cc67162d9f37','cc67162d9f37','e3169f521ee6','lightning-lure','cases'],
  ['6.1/world-r66-water','results','6dd3a0fc6572','69badda7966a','f8b638f1a36e','shape-water','cases'],
  ['6.3/world-r69-detection','results','7900a11a7c58','e5bdbae3c676','04169ccc4c4e','air-bubble warp-sense'],
  ['6.3/world-r69-jaunt','checks','a81a26730a43','672157d6be72',null,'kinetic-jaunt'],
  ['6.3/world-r69-objects','inputs','54e6533b64f3','54e6533b64f3','ad93a91b73b9','immovable-object wristpocket','cases'],
  ['6.8/world-r69-image','checks','3af237f8ed9b','0de1237d40ae',null,'project-image'],
  ['6.8/world-r69-sites','results','e5f102a28350','b301b79702e2','1f1dd8275951','mirage-arcane temple-of-the-gods']
]){
  const m=pin(dir+'/'+kind+'.sha256',digest),a=pin(dir+'/inputs.sha256',inputs);
  const files=receipt?[pin(dir+'/receipt.md',receipt)]:[];
  if(kind==='results')for(const p of [a,...files])assert.equal(pins[p],entry(m,ev+p));
  for(const id of words(ids)){
    const p=dir+'/'+(name??id)+'.json',data=result(m,p);
    source(id,2,a,m,p,...files);
    if(data.id)assert.equal(data.id,id);
    let records=data.cases??data.rows??data;
    if(id==='mold-earth'){
      assert(records.every(t=>!('rank' in t)));
      continue;
    }
    if(id==='control-flames')records=records.map(t=>({...t,digest:t.visuals.journal}));
    if(id==='shape-water')records=records.map(t=>({...t,digest:t.freeze}));
    if(id==='immovable-object'||id==='wristpocket'){
      assert.equal(records.length,34);
      assert.equal(records.filter(t=>!!t.reply).length,8);
      records=records.filter(t=>t.spell===id&&!t.reply);
    }
    if(id==='project-image')records=records.map(t=>({...t,context:t.mode,mode:'slot'}));
    const n=id==='wristpocket'?14:id==='project-image'?6:rows.get(id).level===2?12:2;
    assert.deepEqual(sort(records.map(t=>t.actor)),['ally','hero']);
    sample(id,p,records,n);
  }
}
// Additional boundary checks refer only to existing examples. R67 has
// identical payments to the original r64 rows, never count them twice.
for(const [dir,inputs,checks,file,ids] of [
  ['4.6/world-r65','5003eafffda0','98d08ed7c0a9','field-contact','evards-black-tentacles insect-plague'],
  ['4.6/world-r68','44af548c9914','3c4a04365cea','draconic-flight','draconic-transformation'],
  ['5.4/world-r70','8d3bc57cfaa4','34d7ed97f933','concealment','invisibility greater-invisibility sequester'],
  ['5.4/world-r71','03832a077c16','8f1ce947c148','sensor-privacy','clairvoyance temple-of-the-gods mordenkainens-private-sanctum'],
  ['6.8/world-r67-journey','bd6eb63bb82f','f98615cceebd',null,'teleport dream-of-the-blue-veil']
]){
  const m=pin(dir+'/checks.sha256',checks),a=pin(dir+'/inputs.sha256',inputs);
  for(const id of words(ids)){
    const p=dir+'/'+(file??id)+'.json';
    result(m,p);
    const row=rows.get(id);
    assert.equal(row.status,'partial',id);
    if(!file)assert(row.refs.some(f=>pins[f]===pins[p]));
    refs(id,a,m,p);
  }
}
const added=[],referenceOnly=[],owners={};
for(const r of report.rows){
  const prior=before.get(r.id);
  assert(!r.qualified&&r.review===report.levels[r.level].review);
  if(r.writer!==r.review)owners[r.writer]=(owners[r.writer]??0)+1;
  if(prior.writer!==r.writer)assert(Object.hasOwn(counts,r.packet));
  if(seen.has(r.id))assert.equal(r.status,'partial',r.id);
  if(!changed.has(r.id))continue;
  assert.equal(r.status,'partial');
  assert.equal(r.refs.length,new Set(r.refs).size);
  assert(r.refs.every(f=>pins[f]));
  if(r.status!==prior.status){
    added.push(r.id);
    if(!r.samples.length)referenceOnly.push(r.id);
  }
}
assert.equal(Object.values(owners).reduce((a,b)=>a+b,0),102);
const remaining={};
for(const l of report.levels){
  const at=report.rows.filter(r=>r.level===l.level);
  for(const k of ['partial','absent','book-only','unverified','proven'])l[k]=at.filter(r=>r.status===k).length;
  assert.equal(l.proven,0);
  assert.equal(l.ids,l.partial+l.absent+l['book-only']+l.unverified);
  if(l.partial<l.ids)remaining[l.level]=at.filter(r=>r.status!=='partial').map(r=>r.id);
}
for(const [book,o] of Object.entries(report.sources))o.partial=report.rows.filter(r=>r.source===book&&r.status==='partial').length;
const sum=k=>appended.reduce((a,v)=>a+v[k],0);
assert.equal(sum('sceneKeys'),observed.size);
report.increment={transferred:24,added:added.length,files:new Set(appended.map(v=>v.p)).size,
  samples:sum('n'),rituals:sum('rituals'),cantrips:sum('cantrips'),sceneKeys:observed.size};
report.delta59={previous,owners,changed:sort(changed),referenceOnly:sort(referenceOnly),remaining};
const output=JSON.stringify(report)+'\n';
const destination=path.join(__dirname,'..',ev,'6/r59/coverage.json');
if(process.argv[2]==='--write'){
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.writeFileSync(destination,output,{flag:'wx'});
}else assert.equal(hash(fs.readFileSync(destination)),hash(output));
console.log(JSON.stringify({digest:hash(output),pins:Object.keys(pins).length,levels:report.levels,owners,
  changed:changed.size,references:referenceOnly.length,...report.increment,
  partial:report.rows.filter(r=>r.status==='partial').length,qualified:report.qualified}));
