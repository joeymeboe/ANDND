'use strict';
// Capture a single isolated test or the named group. Only explicit test IDs can run.
const fs=require('fs'),A=require('assert/strict'),{hash}=require('./policy.cjs');
const base='private/architecture-audit/5.4/ui/',read=name=>JSON.parse(fs.readFileSync(base+name+'.json'));
const out=fs.existsSync(base+'probes.json')?read('probes'):{},criteria=read('criteria');
const checks={
 'interpretation68-source':/^68[.]1 [0-9]+ [0-9]+/m,
 'resolve63-native':/^resolve63 native attribution passed/m,
 'resolve63-interval':/^resolve63 intervals, native wraps, action partitions and complete table passed/m,
 'overnight-tactical-focus':/^# pass 7$/m,
 'seamless-spatial':/^PASS .*blocked panel.*pursuit.*re-entry/m,
 'room-passages':/^PASS one walk, refused requests, zero-prefix Stop, desktop replay, redelivery, projection/m
};
for(const key of process.argv.slice(2)){
 A(Object.hasOwn(checks,key));
 const id='tests/'+key+'.cjs',source=hash(fs.readFileSync(id));
 const log=base+'probe-'+key+'.log',fd=fs.openSync(log,'w');
 const run=require('child_process').spawnSync(process.execPath,[id],{stdio:['ignore',fd,fd],env:{...process.env,ANDND_AUDIT_53:'1'},encoding:'utf8'});
 fs.closeSync(fd);run.stdout=fs.readFileSync(log,'utf8');
 A.equal(run.status,0,key);A.match(run.stdout,checks[key]);A.equal(hash(fs.readFileSync(id)),source);
 if(key==='overnight-tactical-focus'){A.match(run.stdout,/^# fail 0$/m);A.match(run.stdout,/^# skipped 0$/m)}
 const proofFile=base+'probe-'+key+'.json';
 const observed=run.stdout.split('\n').filter(line=>/^resolve63 |^68[.]1 |^ok |^PASS |^# (pass|fail|skipped)/.test(line)).join('\n');
 fs.writeFileSync(proofFile,JSON.stringify({id,source,verified:true,observed,outputHash:hash(run.stdout),exit:run.status}));
 out[id]={source,status:'passed',criterion:criteria[id].criterion,proofFile,proof:hash(fs.readFileSync(proofFile))};
 fs.writeFileSync(base+'probes.json',JSON.stringify(out,null,1));console.log(key,observed.split('\n')[0]);
}
