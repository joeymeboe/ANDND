'use strict';
// Data-only join. No cast, host, provider or save. Never infer another rank,
// payment, terrain or seat from an example with a similar label.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.join(__dirname,'../evidence/production/spells/overnight');
const read=p=>fs.readFileSync(path.join(root,p),'utf8'),json=p=>JSON.parse(read(p));
const hash=x=>crypto.createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const baseline=json('rank-paid/summary.json'),all=new Map(),missing=new Map(),ids=new Map(),added={},memo=new Map();
for(let n=1;n<=7;n++){
 const level=json('rank-paid/level-'+n+'.json');
 a.equal(level.edition,baseline.edition);a.equal(level.level,n);
 for(const entry of level.rows){
  a(!ids.has(entry.id));ids.set(entry.id,n);
  for(const r of [...entry.prior,...entry.added,...entry.missing]){
   a(r.key.startsWith(entry.id+'/')&&!all.has(r.key),r.key);
   all.set(r.key,n);
  }
  for(const r of entry.missing)missing.set(r.key,r.helper);
 }
}
a.equal(all.size,12102);a.equal(missing.size,4837);a.equal(ids.size,433);
const receipts=new Map();
const units=['rank-one-gaps','rank-instant','rank-upper-join','rank-scene','rank-far-join','rank-absence-join','rank-instant-next','rank-time','rank-herds','rank-roster-join','rank-scene-next','rank-events-join','rank-turns','rank-hundred','rank-field-last','rank-heights','rank-direct-last','rank-ritual','rank-ritual-last','rank-hours','rank-revival',...process.argv.slice(2).filter(s=>!s.startsWith('--'))];
for(const unit of units){
 a(/^[a-z0-9-]+$/.test(unit)&&!Object.hasOwn(added,unit));
 const file=n=>unit+'/'+n;
 const patch=hash(read(file('integration.patch')));
 a.equal(patch,json(file('hashes.json')).patch);
 const count=missing.size;
 function accept({key,from,line,hash:pin,helper}){
  a(missing.has(key)&&(!helper||missing.get(key)===helper),key);
  a(/^[\w-]+\.jsonl$/.test(from)&&Number.isSafeInteger(line)&&line>0);
  const f=file(from);
  if(!memo.has(f))memo.set(f,read(f).trim().split('\n'));
  const r=JSON.parse(memo.get(f)[line-1]);a.equal(r.key,key);
  receipts.set(key,{from:f,line});
  if(pin)a.equal(hash(r),pin);
  else {
   a(!r.failed&&r.coldRetry);
   const [spell,payment,count,unitName,area,rankN,seat]=key.split('/');
   if(payment==='ritual'){
    a.equal(r.pool,null);a.equal(r.debit,null);a.equal(r.actor,seat);
    a.equal(r.provider,'class');a.equal(r.unit,unitName);
    a.equal(r.seconds,600+Number(count)*({minute:60,hour:3600,action:6})[unitName]);
    a(Number(rankN)===ids.get(spell)&&['board','room'].includes(area));
    a(r.effect?.fixtureCheck||['provisions','effect'].includes(r.effect?.kind));
    missing.delete(key);return;
   }
   a.equal(payment,'slot');a(r.debit[0]===r.debit[1]+1);
   if(unit==='rank-hours'){
    a(unitName==='hour'&&r.unit===unitName&&r.seconds===Number(count)*3600&&r.pool==='slot-'+rankN);
    a(r.effect.fixtureCheck||spell==='plant-growth'&&r.effect.kind==='enrichment');
   }else if(unit==='rank-time'){
    const [id,mode,n,t,scene,rank]=key.split('/');
    a.equal(missing.get(key),'timed-rank');a.equal(mode,'slot');a.equal(scene,'field');
    a.equal(r.pool,'slot-'+rank);a.equal(r.unit,t);a.equal(r.seconds,+n*({hour:3600,minute:60})[t]);
    if(id==='plant-growth')a(r.effect.kind==='enrichment'&&r.seconds===28800);
    else a(r.effect.fixtureCheck);
   }else a(r.effect.fixtureCheck);
   a.equal(r.actor,key.split('/').at(-1));a.equal(r.provider,'class');
  }
  missing.delete(key);
 }
 if(fs.existsSync(path.join(root,unit,'accepted.json'))){
  for(const [key,[name,line]] of Object.entries(json(file('accepted.json'))))accept({key,from:name+'.jsonl',line});
 }else{
  const combined=json(file('coverage.json'));
  if(unit==='rank-far-join')a.equal(combined.base,json('rank-upper-join/hashes.json').patch);
  else a.equal(combined.edition,baseline.edition);
  a.equal(combined.patch,patch);
  for(const row of combined.rows??[combined])row.added.forEach(accept);
 }
 added[unit]=count-missing.size;
}
const levels=Array.from({length:7},(_,i)=>{
 const level=i+1,keys=[...all].filter(([,n])=>n===level).map(([k])=>k),open=keys.filter(k=>missing.has(k));
 const names=new Set(keys.map(k=>k.split('/')[0])),partial=new Set(open.map(k=>k.split('/')[0]));
 return {level,required:keys.length,matched:keys.length-open.length,open:open.length,ids:names.size,covered:names.size-partial.size};
});
const groups={};for(const [k,v] of missing)(groups[v]??=[]).push(k);
const total={required:all.size,matched:all.size-missing.size,open:missing.size,ids:ids.size,covered:levels.reduce((n,v)=>n+v.covered,0)};
const out={edition:baseline.edition,total,added,levels,groups};
if(process.argv.includes('--index'))out.inventory=require('./overnight_index.cjs')(root,baseline,all,missing,receipts);
if(process.argv.includes('--json'))console.log(JSON.stringify(out,null,1));
else {console.table(levels);console.log(total,added);}
