'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const base='private/architecture-audit/5.4/',dir=base+'code/',criteria=JSON.parse(fs.readFileSync(base+'ui/criteria.json'));
const names='combat65 expedition-source65 house-class-coverage43 spell-inventory-audit spell-targets spell-levels/2/beast-sense spell-world/encounter spell-world/field-clocks spell-world/field spell-world/scenes spell-world/world-holds tactics-quest tactics tactics-map combat'.split(' ');
names.push(...Object.keys(JSON.parse(fs.readFileSync(dir+'class-origins.json'))).map(k=>k.slice(6,-4)));
const digest=b=>crypto.createHash('sha256').update(b).digest('hex'),hash=p=>digest(fs.readFileSync(p));
const report={};
const selected=new Set(process.argv.slice(2));
const past=selected.size?JSON.parse(fs.readFileSync(dir+'checks.json')):{};
const notes={
 combat:'Practice-only wolf timings retired. Current range, locked turn, controlled die tape and confirmation checks.',
 combat65:'Retired fixed-stat combat replaced by authored campaign, forged enemy rejection, battle completion and resume. Supplemental edges.json holds potion and jewel unit checks.',
 'tactics-quest':'Bell-specific quest flags have no current authority. Check real phone journal, party identity, corruption and stale commands.',
 tactics:'Historical board gestures are obsolete. Current room turn, spell and control checks cover equivalent decisions.',
 'house-class-coverage43':'Frozen option census assumed the retired Square.create and a prior class manifest. Superseded by live ordered-party matrix plus coverage54 grant and action join. Historical per-feature assertions remain historical, not current proof for every subclass.'
};
const old=JSON.parse(fs.readFileSync(dir+'prior-tests.json'));
fs.mkdirSync(dir+'observations',{recursive:true});
for(const name of names){
 const id='tests/'+name+'.cjs',c=criteria[id],proofFile=dir+'observations/'+name.replaceAll('/','_')+'.json';
 assert(c);const source=hash(id);
 const superseded=name==='house-class-coverage43';
 const runner=superseded?'tools/architecture_audit/code/coverage54.cjs':id;
 if(selected.size&&!selected.has(name)&&past[id]?.source===source&&past[id].proof===hash(proofFile)){
    report[id]=past[id];continue;
 }
 const logs=[proofFile+'.stdout',proofFile+'.stderr'];
 const files=logs.map(p=>fs.openSync(p,'w',0o600));
 let r;
 try{r=spawnSync(process.execPath,[runner],{env:{LANG:'C'},stdio:['ignore',...files],timeout:180000})}
 finally{files.forEach(f=>fs.closeSync(f))}
 [r.stdout,r.stderr]=logs.map(p=>fs.readFileSync(p,'utf8'));
 assert(!r.error,String(r.error));
 const error=(r.stderr||r.stdout).replaceAll(process.cwd()+'/','').split('\n').filter(x=>/Error:|\.cjs:\d+|not ok|PASS|^# pass|^# fail/.test(x)).slice(0,4);
 const observed='node '+runner+' exit '+r.status+' '+(error.join(' ')||r.stdout.split('\n')[0]).slice(0,350);
 console.log(observed);
 const p={id,observed,runner,runnerHash:hash(runner),historical:old[id],helper:hash('tests/class-board54.cjs'),verified:r.status===0,exit:r.status,source,criterion:c.criterion,stdout:digest(r.stdout),stderr:digest(r.stderr)};
 fs.writeFileSync(proofFile,JSON.stringify(p,null,1));
 report[id]={status:p.verified?(superseded?'superseded':'passed'):'open',...(superseded?{replacement:'tests/production-party-matrix43.cjs'}:{}),criterion:c.criterion,proof:hash(proofFile),proofFile,source,reason:notes[name]||observed};
}
fs.writeFileSync(dir+'checks.json',JSON.stringify(report,null,1));
