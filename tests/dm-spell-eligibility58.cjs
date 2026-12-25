'use strict';
// Add the last 29 unsampled r43 origins without re-executing old gameplay.
// The status records evidence, never a grant or release qualification.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../evidence/production/spells'),inputs={};
function get(ref,pin){
  const b=fs.readFileSync(path.resolve(root,ref));
  inputs[ref]=require('node:crypto').createHash('sha256').update(b).digest('hex');
  assert.equal(inputs[ref],pin);
  return JSON.parse(b);
}
const prior=get('2.8/r43/eligibility.json','f26f792ecb09b6c4b9c2bb5690e1f6878ec55e74326f8e2ad67d1b887a33c909');
const origins=prior.origins,byId=new Map(origins.map(x=>[x.id,x]));
const status=(n,id,rows)=>{
  if(n===54){
    assert(rows.every(t=>['profile','inherited','refused','private-payment'].includes(t.status)));
    return rows.map(({actor,status})=>({actor,status}));
  }
  if(id==='feat-scc-strixhaven-mascot')return 'ritual-preflight';
  if(id==='feat-bgg-rune-shaper')return 'inscribed';
  if(id==='subclass-phb-monk-open-hand')return 'rest-ward';
  return ({45:'stored',46:'setting',48:'trigger',50:'feat',55:'self'})[n];
};
const samples=[];
for(const [n,pin] of [
  [45,'b6ea13dae750b3936dbac24f54476dd07145992fe9df76bb190930df54e5e022'],
  [46,'4b53e31d899bfdd667829aa4a137d906af0ba0fd98a6e2d431979c7afe58515f'],
  [48,'877cf094fc3d50d81594f2267734e5e63bc4f44c8987a9f57c8d18cbe4b70b9c'],
  [50,'0f8dc6eb5ec0f553c094b106ce77fd20c0ef64ea08b783ba1b380034acf53cad'],
  [54,'bec7b02c357fdb3f0be4a819ad083b7044d1a62fee7adc37ae2242fb06f3ac35'],
  [55,'e28c2cfe821135d42f830b81ea86ce402378057fe65e3e26200d9b34bce00e79']
]){
  const path='2.6/r'+n+(n===45?'/storage.json':'/results.json'),source=get(path,pin);
  assert.equal(source.edition,prior.edition);
  const groups=[...new Set(source.rows.map(t=>t.group))];
  assert.equal(groups.length,source.groups);
  for(const id of groups){
    const o=byId.get(id);assert.equal(o?.status,'no-sample',id);
    const rows=source.rows.filter(t=>t.group===id);
    const seats=[...new Set(rows.map(t=>t.actor))].sort();
    assert(seats.length>0&&seats.every(k=>['hero','ally'].includes(k)));
    const scope=status(n,id,rows);assert(scope);
    samples.push({id,path,scope,seats});
    o.status='sampled';o.records.push(path);
  }
}
assert.deepEqual(samples.map(t=>t.id).sort(),[...prior.remaining].sort());
const joined=get('2/r57/joined.json','6a3b2b48128df13ce5bb9e8b434e6061d69227b231b1ba678ee4ed4f9c27d20f');
assert.equal(joined.edition,prior.edition);
const totalsByOrigin={sampled:0,held:0,alias:0};
for(const o of origins)totalsByOrigin[o.status]++;
assert.deepEqual(totalsByOrigin,{sampled:277,held:370,alias:2});
const singleSeat=samples.filter(r=>r.seats.length===1).map(t=>t.id);
console.log(JSON.stringify({revision:58,edition:prior.edition,grants:prior.grants,totalsByOrigin,
  singleSeat,inputs,samples,origins},null,2));
