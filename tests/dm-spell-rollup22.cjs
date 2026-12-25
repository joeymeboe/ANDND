'use strict';
// Revision 4, Chat 3. Reconcile the next increments against the frozen r15
// snapshot. This reads saved results only and cannot grant a spell or a level.
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'), ev='evidence/production/spells/', design='design/production/spells-';
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const sorted=a=>[...new Set(a)].sort(),words=s=>s.split(' ');
const old='6/r15/coverage.json', frozen='1.8/r5/worklist.json', current='1.8/r8/worklist.json';
const csv=read(design+'redistribution-r4.csv');
const pins={},data=new Map();
function pin(p,expected){
  assert(!path.isAbsolute(p)&&!p.includes('..'));
  if(!data.has(p)){
    const s=read(ev+p);
    data.set(p,s);
    pins[p]=hash(s);
  }
  if(expected)assert(pins[p].startsWith(expected),p);
  return p;
}
const get=p=>JSON.parse(data.get(pin(p)));
const baseline=get(pin(old,'da66fab9244d1878cafb9fe4f09ba28274f3109ab0e6bc4589cef9019d0b0b7d'));
assert.equal(baseline.revision,15);
for(const [p,digest] of Object.entries(baseline.pins))pin(p,digest);
assert.equal(hash(csv),baseline.assignments);
const r5=get(pin(frozen,'c359e79b629ffb619f6e52c72ea78e0a222ad29021d363dcf398ef401391a452'));
const r8=get(pin(current,'246f88b2ec5cb2ed9d17a4298b8a89a9d48bcd343997d4c31893f48e60ae105d'));
assert.equal(baseline.edition,r8.edition);
assert.equal(r5.edition,r8.edition);
const report=structuredClone(baseline),rows=new Map(report.rows.map(r=>[r.id,r]));
Object.assign(report,{revision:22,pins,transfers:{},heldRechecks:{},limitations:{
  'conjure-minor-elementals':'No rank-seven count approved.',
  'conjure-woodland-beings':'No rank-seven count approved.',
  'contagion':'R2 review r21 excludes the later dispel assertion and unapproved choice fallback.',
  'linked-glyphs':'Alarm, discovered access and a single measured frame only.'
}});
const seats=['ally','hero'],owners=[1,1,4,2,3,3,2,4];
assert.equal(rows.size,479);
assert.equal(report.rows.length,rows.size);
assert.equal(new Set(report.rows.flatMap(r=>r.keys)).size,12378);
assert.deepEqual(report.rows.flatMap(r=>r.keys).sort(),[...r8.cases].sort());
for(const w of [r5,r8]){
  assert.equal(w.spells.length,479);
  assert.equal(new Set(w.spells.map(r=>r.id)).size,479);
  for(const {id,level,owner,batch,source} of w.spells){
    const r=rows.get(id);
    assert.deepEqual([r.level,r.node,r.batch,r.source,r.review,r.qualified],
      [level,owner,batch,source,owners[level],false],id);
  }
}
function refs(id,...paths){
  const r=rows.get(id);assert(r,id);
  for(const p of paths)if(!r.refs.includes(p))r.refs.push(pin(p));
  r.status='partial';
}
// For a new JSON result match both the filename and digest in its owner's
// manifest. Older code hashes in that manifest refer to those versions only.
function listed(manifest,name){
  const a=data.get(pin(manifest)).split(/\r?\n/).filter(l=>l.endsWith('  '+name));
  assert.equal(a.length,1,manifest+' '+name);
  assert.match(a[0],/^[a-f0-9]{64}  /);
  return a[0].slice(0,64);
}
function result(manifest,p){
  return get(pin(p,listed(manifest,ev+p)));
}
function checkTransfers(packet,dm,engine){
  const clause=packet+' · 3 → 4 · CSV 1673a7daef74 rows '+packet+' · input r5 c359e79b629f · edition 6d41e6897a3c';
  const find=(s,key)=>{
    const lines=s.split(/\r?\n/).filter(x=>x.includes(key));
    assert.equal(lines.length,1,key);
    return lines[0];
  };
  const offer=find(dm,clause+' · offered');
  assert(offer.includes('no exclusions'));
  const accept=find(engine,'Accepted from 3 · '+clause+' · accepted.');
  assert(accept.includes('No exclusions.'));
  const ack=find(dm,'Accepted from 4 · '+clause+'.');
  return {clause,offer:hash(offer),accept:hash(accept),ack:hash(ack),ids:[]};
}
const dm=read(design+'dm.md'),engine=read(design+'handoff.md');
for(const p of ['R1','R2'])report.transfers[p]=checkTransfers(p,dm,engine);
const assigned=new Set();
for(const line of csv.trimEnd().split(/\r?\n/).slice(1)){
  const [packet,a,b,l,batch,id]=line.split(','),r=rows.get(id);
  assert(!assigned.has(id));assigned.add(id);
  assert.deepEqual([r.packet,r.review,r.level,r.batch],[packet,+a,+l,batch],id);
  if(!report.transfers[packet]){assert.equal(r.writer,+b);continue}
  assert.deepEqual([r.writer,+a,+b,r.status,r.refs,r.samples],[3,3,4,'absent',[],[]]);
  r.writer=+b;
  report.transfers[packet].ids.push(id);
}
assert.equal(assigned.size,51);
assert.deepEqual(report.transfers.R1.ids,words('fire-shield sickening-radiance storm-sphere'));
assert.deepEqual(report.transfers.R2.ids,words('banishment dominate-beast dominate-person contagion'));
assert.equal(report.rows.filter(r=>r.writer!==r.review).length,51);
const reserve1='6.5/engine-r1/',reserve2='6.5/engine-r2/';
pin(reserve1+'receipt.md','00a7c0ae64d6');
pin(reserve2+'previous/receipt.md.txt','447bfadbec9d');
pin(reserve2+'receipt.md','56573645191a');
pin('6.6/engine-r2/receipt.md','6528c13a9e94');
for(const [p,dir,prefix] of [['R1',reserve1,'54ad19abf0a9'],['R2',reserve2,'6786d9f26e8f']]){
  const manifest=pin(dir+'inputs.sha256',prefix);
  pin(dir+'engine.sha256',listed(manifest,ev+dir+'engine.sha256'));
  const ids=report.transfers[p].ids;
  for(const id of p==='R1'?[...ids,'misty-step']:ids){
    const level=rows.get(id).level;
    for(const area of ['campaign','tests'])listed(manifest,area+'/spell-levels/'+level+'/'+id+'.cjs');
    refs(id,manifest,dir+'engine.sha256',dir+'receipt.md');
    if(p==='R2')refs(id,dir+'previous/receipt.md.txt');
    if(level===5)refs(id,'6.6/engine-r2/receipt.md');
  }
}
// No enumeration from prose. These results attach as scoped references,
// without inventing specific rank, seat, action, scene or successful-cast rows.
for(const [base,ids] of [
  ['8.2/r6-reader','stoneskin compulsion shield-of-faith resistance'],
  ['8.2/r7-reader','steel-wind-strike'],
  ['8.2/r7-ledger','lesser-restoration counterspell'],
  ['8.3/house-r8','guidance healing-word fire-bolt bless'],
  ['4/engine-r6','lightning-bolt wall-of-force stoneskin elemental-bane phantasmal-killer immolation']
]){
  for(const id of words(ids)){
    refs(id,base+'/receipt.md');
    if(!base.endsWith('ledger'))refs(id,base+'/inputs.sha256');
  }
}
const arrivals='5.8/world-r43/',language='5.7/world-r46/';
for(const [base,label,ids] of [
  [arrivals,'actual','steel-wind-strike investiture-of-wind telekinesis mislead'],
  [language,'denials','sending speak-with-dead tongues skywrite']
]){
  const file=base+label+'.json',a=get(file);
  assert.deepEqual(a.map(x=>x.actor).sort(),seats);
  for(const id of words(ids))refs(id,file,base+label+'.sha256');
}
// Distinct variants may use the same review key. Only count a scene when
// supplied by the case. Payment, held rows and repeated receipts are distinct.
function sample(id,p,list,n,top=7){
  const r=rows.get(id);assert(r,id);
  assert.equal(list.length,n,id);
  const variants=new Set(),observed=new Set(),ranks=new Map();
  let rituals=0;
  for(const x of list){
    assert(!('id' in x)||x.id===id);
    assert(!x.held);
    const {rank,actor,context}=x,ritual=x.mode==='ritual';
    assert(Number.isInteger(rank)&&rank>=r.level&&rank<=top&&seats.includes(actor));
    if(ritual){rituals++;assert.equal(rank,r.level)}
    for(const k of ['debit','slotSpent'])if(k in x)assert.equal(x[k],ritual?0:1);
    const sig=JSON.stringify([actor,rank,context,x.mode,x.form,x.pass,x.low,x.origin,x.wall]);
    assert(!variants.has(sig),id+' duplicate '+sig);variants.add(sig);
    if(!ranks.has(rank))ranks.set(rank,new Set());
    ranks.get(rank).add(actor);
    const keys=r.keys.filter(key=>{
      const [,route,,timing,scene,k,seat]=key.split('/');
      return +k===rank&&seat===actor&&route===(ritual?'ritual':'slot')&&
        (context===undefined||context===scene)&&
        (id!=='plant-growth'||timing===(x.mode==='enrichment'?'hour':'action'));
    });
    assert(keys.length,id);
    if(context!==undefined){assert.equal(keys.length,1,id);observed.add(keys[0])}
  }
  for(let k=r.level;k<=top;k++)assert.deepEqual([...(ranks.get(k)||[])].sort(),seats,id);
  refs(id,p);
  r.samples.push({p,n,ranks:[...ranks.keys()].sort(),rituals,sceneKeys:observed.size});
}
const index16=pin('6.5/r16/inputs.sha256','5027588e15bd'),index18=pin('2.6/r18/inputs.sha256','2c3676b1e157');
const index19=pin('6.5/r19/inputs.sha256','bca9e77d3a5b'),index20=pin('6.5/r20/inputs.sha256','2e7b05529ae9');
for(const [version,manifest,counts] of [
  ['r16',index16,{divination:26,commune:8,'commune-with-nature':8,'contact-other-plane':8,'legend-lore':6}],
  ['r18',index18,{awaken:6,'conjure-elemental':6}],
  ['r19',index19,{'conjure-minor-elementals':6,'conjure-woodland-beings':18}]
]){
  for(const [id,n] of Object.entries(counts)){
    const p=rows.get(id).node+'/'+version+'/'+id+'.json',d=result(manifest,p);
    assert.equal(d.id,id);
    assert.equal(d.outputs.filter(x=>x.mode==='ritual').length,
      ['commune','commune-with-nature','contact-other-plane','divination'].includes(id)?2:0);
    sample(id,p,d.outputs,n,version==='r19'?6:7);
    refs(id,manifest,(version==='r18'?'6.6':'6.5')+'/'+version+'/receipt.md');
  }
}
const activation='2.6/r18/activations.json',grants=result(index18,activation);
assert.equal(grants.results.length,6);
for(const [id,price] of [['awaken',5],['conjure-elemental',7],['misty-step',1]]){
  const uses=grants.results.filter(x=>x.id===id);
  assert.deepEqual(uses.map(x=>x.actor).sort(),seats);
  for(const use of uses){
    assert.equal(use.cost,price);
    assert.equal(use.effect,id!=='misty-step');
  }
  refs(id,activation,index18,'2.6/r18/receipt.md');
}
const refresh='4.7/world-r54/',recheck=pin(refresh+'checks.sha256','fc37d54dc559');
const shared=pin(refresh+'inputs.sha256','378d9bd0bdd8');
let repeatedPlacements=0;
for(const [id,forms] of Object.entries({
  'spirit-of-death':'reaper','summon-aberration':'beholderkin slaad star-spawn',
  'summon-elemental':'earth fire water air','summon-construct':'clay metal stone',
  'summon-celestial':'avenger defender','summon-draconic-spirit':'chromatic gem metallic'
})){
  const r=rows.get(id),p=r.node+'/r20/'+id+'.json',copy=refresh+id+'.json';
  const d=result(index20,p);assert.equal(d.id,id);
  assert.deepEqual(sorted(d.outputs.map(x=>x.form)),words(forms).sort());
  sample(id,p,d.outputs,r.keys.length*words(forms).length);
  assert.deepEqual(result(recheck,copy),d);assert.equal(pins[p],pins[copy]);
  repeatedPlacements+=d.outputs.length;
  refs(id,index20,'6.5/r20/receipt.md',copy,shared,recheck);
}
assert.equal(repeatedPlacements,354);
const dragon=pin(reserve2+'dragon-paid.sha256','4a371e5da3c4');
for(const dep of ['campaign/dm-spell-spirits.cjs','campaign/spell-rulings/summons.cjs'])
  assert.equal(listed(dragon,dep),listed(shared,dep));
refs('summon-draconic-spirit',dragon,reserve2+'dragon-staged.sha256',reserve2+'receipt.md');

// For the two deferred world groups, only a later paid footprint matching
// every earlier held actor, rank, scene and variant may supply observations.
const held=new Map();
for(const [dir,spec] of Object.entries({
  '5.6/world-r39-routes':{'plant-growth':40,'speak-with-plants':30,'meld-into-stone':30,'wind-walk':4,'find-the-path':4},
  '5.5/world-r42-utility':{'create-food-and-water':30,'leomunds-tiny-hut':10,clairvoyance:20,'major-image':30},
  '4.7/world-r44-summons':{'conjure-animals':30,'conjure-fey':8,'summon-lesser-demons':30,
    'phantom-steed':10,'summon-fey':-90,'summon-shadowspawn':-90,'summon-undead':-90,'summon-fiend':-36},
  '5.5/world-r49-raised':{'animate-dead':20,'create-undead':8,'tiny-servant':-10},
  '4.7/world-r51-spirits':{'summon-fey':90,'summon-shadowspawn':90,'summon-undead':90,'summon-fiend':36},
  '5.5/world-r51-tiny':{'tiny-servant':10}
})){
  const p=dir+'/paid.json',m=dir+'/inputs.sha256',a=result(m,p);
  assert.deepEqual(a.map(x=>x.id).sort(),Object.keys(spec).sort());
  for(const {id,records,held:missing} of a){
    if(spec[id]<0){
      assert.deepEqual(records,[]);assert.equal(missing.length,-spec[id]);
      assert(!held.has(id));held.set(id,{missing,p,m,dir});continue;
    }
    assert(!missing);
    if(held.has(id)){
      const before=held.get(id),width=before.missing[0].length;
      const signatures=xs=>xs.map(x=>JSON.stringify(x)).sort();
      assert.deepEqual(signatures(records.map(x=>x.slice(0,width))),signatures(before.missing));
      report.heldRechecks[id]={held:before.p,paid:p,matched:records.length};
      refs(id,before.p,before.m,before.dir+'/receipt.md');
      held.delete(id);
    }
    sample(id,p,records.map(([actor,rank,context,mode])=>({actor,rank,context,mode})),spec[id]);
    refs(id,m,dir+'/receipt.md');
  }
}
assert.equal(held.size,0);
assert.equal(Object.values(report.heldRechecks).reduce((s,x)=>s+x.matched,0),316);
for(const [dir,ids] of Object.entries({
  '6.4/world-r42-forms':'haste slow bestow-curse blink gaseous-form',
  '5.7/world-r44-identity':'tashas-otherworldly-guise tensers-transformation magic-jar planar-ally soul-cage',
  '5.5/world-r49-lasting':'drawmijs-instant-summons programmed-illusion',
  '6.4/world-r51-antagonize':'antagonize'
})){
  const p=dir+'/cases.json',m=dir+'/inputs.sha256',a=result(m,p);
  assert.deepEqual(sorted(a.map(x=>x.id)),words(ids).sort());
  for(const id of words(ids)){
    const n=2*(8-rows.get(id).level)+(id==='drawmijs-instant-summons'?2:0);
    const list=a.filter(x=>x.id===id);
    assert(list.every(x=>x.debit!==undefined));
    sample(id,p,list,n);
    refs(id,m,dir+'/receipt.md');
  }
}
for(const [base,manifest,ids] of [
  ['4.6/world-r42-recurring/','results','ashardalons-stride call-lightning otilukes-freezing-sphere sunbeam'],
  ['5.5/world-r44-environment/','results','bones-of-the-earth druid-grove forbiddance galders-tower globe-of-invulnerability guards-and-wards magic-circle'],
  ['5.5/world-r53/','checks','glyph-of-warding linked-glyphs'],
  ['4.6/world-r52/','checks','aura-of-vitality vampiric-touch']
]){
  const m=base+manifest+'.sha256';
  for(const id of words(ids)){
    const p=base+id+'.json',a=result(m,p);
    const n=({'aura-of-vitality':12,'vampiric-touch':16})[id]||2*(8-rows.get(id).level);
    assert(a.every(x=>x.slotSpent===1||x.digest&&x.mode));
    sample(id,p,a,n);
    refs(id,m,base+'inputs.sha256');
    if(manifest==='results')refs(id,base+'receipt.md');
  }
}
// Later event edges and same-cast rechecks are references only.
const storm='4.6/world-r52-storm/';
assert.equal(result(storm+'results.sha256',storm+'result.json').receipts.length,2);
for(const id of ['storm-sphere','sickening-radiance'])
  refs(id,storm+'results.sha256',storm+'result.json',storm+'receipt.md',storm+'inputs.sha256');
const overlaps='4.6/world-r45/',checked=overlaps+'rechecks.sha256';
assert.equal(result(checked,overlaps+'overlap.json').length,12);
for(const id of words('harm gravity-fissure conjure-barrage pulse-wave tidal-wave thunder-step')){
  const p=overlaps+id+'.json',a=result(checked,p);
  assert.deepEqual(sorted(a.map(x=>x.actor)),seats);
  refs(id,checked,p,overlaps+'overlap.json',overlaps+'overlap.sha256');
}
refs('life-transference',checked,overlaps+'overlap.json',overlaps+'overlap.sha256');
for(const r of rows.values()){
  assert.equal(r.status==='partial',r.refs.length>0);
  assert.equal(r.refs.length,new Set(r.refs).size);
  assert(r.refs.every(p=>pins[p]));
  assert.equal(r.qualified,false);
}
for(const level of report.levels){
  const out=report.rows.filter(r=>r.level===level.level);
  for(const k of ['partial','absent','book-only','unverified','proven'])
    level[k]=out.filter(r=>r.status===k).length;
  assert.equal(level.proven,0);
  assert.equal(level.ids,level.partial+level.absent+level['book-only']+level.unverified);
}
for(const [name,source] of Object.entries(report.sources))
  source.partial=report.rows.filter(r=>r.source===name&&r.status==='partial').length;
const added=report.rows.filter((r,i)=>r.status!==baseline.rows[i].status);
assert(added.every(r=>r.status==='partial'));
assert.equal(report.qualified,0);
const validate=candidate=>assert.deepEqual(candidate,report);
if(require.main===module){
  let refusals=0;
  function reject(fn){
    assert.throws(fn,assert.AssertionError);refusals++;
  }
  for(const packet of ['R1','R2']){
    const t=report.transfers[packet];
    reject(()=>checkTransfers(packet,dm.replace(t.clause,t.clause+' superseded'),engine));
    reject(()=>checkTransfers(packet,dm,engine.replace(t.clause,t.clause.replace('3 → 4','4 → 3'))));
    reject(()=>checkTransfers(packet,dm,engine.replace(t.clause,t.clause.replace('c359e79b629f','other'))));
  }
  const p='6.5/r19/conjure-woodland-beings.json',d=get(p);
  reject(()=>result(index18,p));
  for(const invalid of [{rank:7},{actor:'bystander'},{mode:'ritual'},{context:'any'},{held:true},{debit:0},{id:'banishment'},d.outputs[1]]){
    const list=structuredClone(d.outputs);Object.assign(list[0],invalid);
    reject(()=>sample(d.id,p,list,18,6));
  }
  const file='6/r22/coverage.json';
  if(process.argv[2]==='--write'){
    fs.mkdirSync(path.dirname(path.join(root,ev,file)),{recursive:true});
    fs.writeFileSync(path.join(root,ev,file),JSON.stringify(report)+'\n',{flag:'wx'});
  }
  const saved=JSON.parse(read(ev+file));validate(saved);
  for(const change of [
    x=>x.rows.pop(),x=>x.rows[0].keys.pop(),x=>x.rows[0].qualified=true,
    x=>x.rows.find(r=>r.packet==='R1').review=4,x=>x.rows.find(r=>r.packet==='R2').writer=3,
    x=>x.transfers.R2.ids.pop(),x=>x.rows.find(r=>r.id==='summon-fey').samples.at(-1).n*=2,
    x=>x.heldRechecks['tiny-servant'].matched=0,x=>x.pins[old]='bad',
    x=>delete x.limitations.contagion,x=>x.levels[4].partial++,x=>x.grants.held++
  ]){
    const v=structuredClone(saved);change(v);reject(()=>validate(v));
  }
  console.log(JSON.stringify({digest:hash(read(ev+file)),pins:Object.keys(pins).length,levels:report.levels,
    added:added.length,partial:report.rows.filter(x=>x.status==='partial').length,
    qualified:report.qualified,repeatedPlacements,refusals}));
}
module.exports={validate};
