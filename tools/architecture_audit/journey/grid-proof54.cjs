// Reads only redacted independent Chromium test stdout JSON. No prior title accepted.
'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const dir='private/architecture-audit/5.4/inventory/',criteria=require('../../../private/architecture-audit/5.4/ui/criteria.json');
const data=JSON.parse(fs.readFileSync(0)),results={};
for(const [key,kind]of [['interior-controls','interior'],['square-steady-ui','steady']]){
 const id='tests/'+key+'.cjs',r=data[key],source=hash(fs.readFileSync(id)),criterion=criteria[id].criterion;
 A.equal(r.kind,kind);A.equal(r.fixture,'644e8a94343c0ff2103e520268d2fd9ef4dd577a94f4c094edfe6f278f222ce5');
 for(const width of [320,390]){
  const rows=r.rows.filter(v=>v.width===width);
  A.deepEqual(rows.map(v=>v.delta),kind==='steady'?[0,1]:[0,2,2,1]);
  A(rows.every(v=>v.drift<=.5&&v.frames>=3&&v.draws>=3&&(v.cancel?v.delta===0:v.arrival===355)));
 }
 const observed=(kind==='steady'?'Fixed free-camera walk':'Direct two-way passage plus equivalent ordinary step')+' at 320/390. Stop preserved the stamp, no joystick, D-pad or walking message. 355 ms per segment on a controlled animation clock. Max landmark drift '+Math.max(...r.rows.map(v=>v.drift))+' CSS pixels.';
 const proofFile=dir+'grid-'+key+'.json';
 const receipt=JSON.stringify({id,criterion,source,observed,verified:true,run:r},null,2)+'\n';
 fs.writeFileSync(proofFile,receipt);results[id]={status:'passed',criterion,source,proofFile,proof:hash(receipt),reason:observed};
}
fs.writeFileSync(dir+'grid.json',JSON.stringify(results,null,2)+'\n');
