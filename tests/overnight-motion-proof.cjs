'use strict';
// Verify only the public motion fixtures whose transitive inputs have changed.
// The evidence directory is dedicated to this receipt. No prior evidence is overwritten.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'evidence/production/spells/overnight/movement-proof');
const jobs=['movement','late-contacts','late-fields','controlled-descent','site-motion'];
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
if(process.argv[2]){
  const name=process.argv[2];
  assert(jobs.includes(name));
  require('./spell-world/'+name+'.cjs');
  const deps=Object.keys(require.cache).map(p=>path.relative(root,p)).sort();
  assert(deps.every(p=>/^(campaign|tests|evidence|game)\//.test(p)&&!p.includes('private/')));
  process.stderr.write(JSON.stringify(Object.fromEntries(deps.map(p=>[p,hash(path.join(root,p))]))));
}else{
  fs.mkdirSync(dir,{recursive:true});
  const report={};
  for(const name of jobs){
    const file=path.join(dir,name+'.json');
    if(fs.existsSync(file)){
      const {inputs,result}=JSON.parse(fs.readFileSync(file));
      if(Object.keys(inputs).length&&Object.keys(inputs).every(p=>/^(campaign|tests|evidence|game)\//.test(p)&&!p.includes('..')&&
        !p.includes('private/')&&hash(path.join(root,p))===inputs[p])){
        report[name]=result;console.log(name,'reused');continue;
      }
    }
    const r=spawnSync(process.execPath,['--no-warnings',__filename,name],{cwd:root,encoding:'utf8'});
    if(r.error)throw r.error;
    if(r.status!==0)throw Error(name+' '+r.stderr.slice(0,600));
    const result=JSON.parse(r.stdout),inputs=JSON.parse(r.stderr);
    assert(result.length);
    fs.writeFileSync(file,JSON.stringify({inputs,result},null,2)+'\n');
    report[name]=result;
    console.log(name,result.length,'cases',Object.keys(inputs).length,'dependencies');
  }
  const trail=report.movement;
  assert.deepEqual(trail.map(row=>row.events.map(e=>e.reason)),[[],['enter','stopped'],[],['start'],['enter'],[],[],[],['start'],[],[]]);
  assert(report['late-contacts'].every(r=>r.reentry===r.entry));
  assert(report['controlled-descent'].every(r=>r.resumed&&r.blocked));
  assert(report['late-fields'].some(r=>r.id==='forcecage'&&r.blocked&&r.suppressionRestored));
  console.log('PASS triggered entries, re-entry, blocked movement, vertical, stationary, expiry');
}
