'use strict';
// Consume scoped logs only. Archive-only callers cannot certify a live path.
const fs=require('node:fs'),A=require('node:assert/strict'),{hash}=require('./policy.cjs'),g=require('./gate.cjs');
const base='private/architecture-audit/5.4/',u=base+'ui/',read=p=>JSON.parse(fs.readFileSync(p));
const c=g.full(g.contracts()),extra=read(u+'supplement.json'),desktop=read(base+'inventory/supplemental.json');
const logNames='advancement44 classes-board44 combat-projection hound44 magic-projection overnight-darkvision overnight-preview-more overnight-preview poker44 production-casting25 production-powers43 seamless-feedback spell-cases'.split(' ');
const outcomes={};
for(const [id,row] of Object.entries(extra.checks)){
 const source=hash(fs.readFileSync(id)),name=id.split('/').at(-1).slice(0,-4);
 let result=desktop[id]??{status:'open',criterion:c.checks[id],reason:row.intent};
 if(name==='overnight-diagonals'){
   const log=u+'diagonal-public.log',b=fs.readFileSync(log);
   A(String(b).includes('private survey excluded')&&String(b).includes('cold replay'));
   result={...result,scope:'Public --public branch only. Price, corner exclusion, stale preferences and restore. Survey remains outside this evidence.',log,output:hash(b)};
 }
 if(logNames.includes(name)){
   const log=u+name+'.log',b=fs.readFileSync(log),txt=String(b),proofFile=u+'supplement-'+name+'.json';
   const tap=txt.match(/^# pass (\d+)$/m);
   A(tap?Number(tap[1])>0&&/^# fail 0$/m.test(txt)&&/^# skipped 0$/m.test(txt):/PASS|checks passed/.test(txt),id);
   const observed=tap?row.intent+' ('+tap[1]+' TAP cases)':txt.split('\n').filter(x=>/PASS|checks passed/.test(x)).at(-1);
   const proof={id,verified:true,source,observed,log,output:hash(b),scope:'Public shared rule fixture only. No legacy standalone campaign, packaging or publication evidence.'};
   if(name==='classes-board44')proof.fixture=hash(fs.readFileSync('tests/pugilist44-board.cjs'));
   if(fs.existsSync(proofFile))A.deepEqual(read(proofFile),proof,'Changed evidence needs scoped refresh '+name);
   else fs.writeFileSync(proofFile,JSON.stringify(proof));
   result={status:'passed',source,proofFile,proof:hash(fs.readFileSync(proofFile)),criterion:c.checks[id]};
 }
 A.equal(result.criterion,c.checks[id]);
 if(result.status==='passed'){
   const b=fs.readFileSync(result.proofFile),p=JSON.parse(b);
   A.equal(hash(b),result.proof);A(p.verified&&p.observed&&p.id===id);if(p.source)A.equal(p.source,source);
 }
 outcomes[id]=result;
}
fs.writeFileSync(u+'additional.json',JSON.stringify(outcomes,null,1));
console.log(Object.values(outcomes).filter(r=>r.status==='passed').length,'of',Object.keys(outcomes).length);
