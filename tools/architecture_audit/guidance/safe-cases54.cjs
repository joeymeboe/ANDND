// Reviewed, public inputs only. No implicit directory scan or generated check list.
'use strict';
const fs=require('fs'),{spawnSync}=require('child_process'),{hash}=require('./policy.cjs'),A=require('assert/strict');
const dir='private/architecture-audit/5.4/ui/',criteria=JSON.parse(fs.readFileSync(dir+'criteria.json'));
const temporary=fs.mkdtempSync('/tmp/andnd-cases54-'),checks={};
const list=['buffs','field-quote','room-quote','ward-quote','tactical-aid','magic-map-reply','focus-joined'];
for(const name of list){
 const id='tests/overnight-'+name+'.cjs',path=temporary+'/'+name;
 const fd=fs.openSync(path,'wx',0o600),opts={stdio:['ignore',fd,fd],timeout:45000};
 const paths=['game','campaign',id];
 if(name==='focus-joined')paths.push('tests/classes-board-fixture.cjs','tests/class-board54.cjs');
 if(name==='field-quote')paths.push('evidence/production/spells/overnight/mystic-concentration-join/holder-result.json');
 if(name==='magic-map-reply')paths.push('tests/overnight-magic-map-fixtures.cjs','evidence/production/animation-engine/v1/approved.json');
 const args=['--permission',...paths.map(p=>'--allow-fs-read='+p),id];
 const r=spawnSync(process.execPath,args,opts);
 fs.closeSync(fd);const text=fs.readFileSync(path,'utf8');fs.unlinkSync(path);
 const verified=r.status===0&&(name==='buffs'?text.includes('{'):text.includes('PASS'));
 const observed=(verified?text.slice(-480):text.slice(0,360)).trim();
 const source=hash(fs.readFileSync(id)),proofFile=dir+'run-'+name+'.json';
 const raw=JSON.stringify({id,verified,observed,args,source,exit:r.status});
 fs.writeFileSync(proofFile,raw);
 A(criteria[id]);
 checks[id]={status:verified?'passed':'open',reason:observed,criterion:criteria[id].criterion,source,proofFile,proof:hash(raw)};
 console.log(id,r.status,observed.slice(0,92));
}
fs.rmdirSync(temporary);fs.writeFileSync(dir+'safe-cases.json',JSON.stringify(checks,null,1));
