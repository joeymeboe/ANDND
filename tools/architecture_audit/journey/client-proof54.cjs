'use strict';
// Join only successful, redacted fixture outputs. No deployment or historical APK execution.
const fs=require('node:fs'),assert=require('node:assert/strict');
const base='private/architecture-audit/5.4/',dir=base+'inventory/',rows={};
const criteria=JSON.parse(fs.readFileSync(base+'ui/criteria.json'));
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const runs=JSON.parse(fs.readFileSync(0));
const inputs=['tools/architecture_audit/journey/fixture53.cjs','tests/current-client54.cjs'];
for(const [name,kind,delta,observed] of [
 ['classes-ui44','classes',0,'Creator editor at both widths, 12 validated synthetic advances each with Back and restored choices. In-memory advancement receiver only.'],
 ['production-growth-paired43','growth',5,'Two actors progressed under current award queue. Cancel retained offer. Dropped committed response, exact cold stamp, both level two and both journals.'],
 ['production-house-phone43','house',1,'Verified QA A prefix downloaded through checkpoint codec, cancelled promotion, dropped response after commit, exact cold actor, level and stamp, journal return.'],
 ['production-powers-phone43','powers',4,'Spell preview cancellation spent nothing. Lost confirmation reloaded exact committed stamp, ten berries and one remaining slot, journal Back.'],
 ['production-paired-map43','map',2,'Map Back kept actor and stamp, pin submitted one walk with two journal rows across the boundary. See grid evidence separately for Stop and reverse.']
]){
 const id='tests/'+name+'.cjs',criterion=criteria[id].criterion,source=hash(fs.readFileSync(id));
 const lines=runs[kind].trim().split('\n');
 assert.deepEqual(lines,[320,390].map(w=>delta?'PASS '+kind+' '+w+' delta '+delta:'PASS '+w+' '+(w===320?568:844)+' three class paths, 12 accepted advances, restored choices, dimensions and desktop replay'));
 const proofFile=dir+'client-'+kind+'.json';
 const proof=JSON.stringify({id,criterion,source,observed,verified:true,lines,inputs:Object.fromEntries(inputs.slice(0,delta?2:1).map(f=>[f,hash(fs.readFileSync(f))])),scope:'Current controls only. No retired implementation, signed delivery or remote protocol claim.'},null,2)+'\n';
 fs.writeFileSync(proofFile,proof);
 rows[id]={status:'passed',criterion,source,proofFile,proof:hash(proof),reason:observed};
}
fs.writeFileSync(dir+'client-review.json',JSON.stringify(rows,null,2)+'\n');
