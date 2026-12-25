'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {rules}=require('../../campaign/production-source/decisions.cjs');
const {inspectReview}=require('../../campaign/production-world-audit.cjs');
const totals={denied:0,thresholds:0,restores:0,contexts:0,linked:0,groups:0,terms:0,variants:0,decisions:0};
function denied(fn){assert.throws(fn);totals.denied++;}
function fixture(r,variant,plus,pass){
  const q=r.checks[variant], passive=q.kind==='passive', trained=r.kind==='tool';
  const proof={},m=[],faces=[],want=[];
  const count=r.kind==='group'?2:1;
  for(let j=0;j<count;j++){
    const success=pass&&j===count-1;
    const bonus=passive?q.dc-10-(success?0:1):q.dc>=25?5:2;
    const scores={str:10,dex:10,con:10,int:10,wis:10,cha:10};
    const skills=passive&&bonus>5?[q.skill]:[];
    scores[q.ability]=10+2*(bonus-(trained||skills.length?2:0));
    const sheet={id:'actor'+j,level:1,scores,skills,saves:[],tools:trained?['trained-tools']:[]};
    const facts={};
    for(const p of r.all){
      const key=p.key;
      (p.subject==='scene'?proof:facts)[key]=r.variantGate&&variant===1&&key==='on-shore'?false:p.is;
    }
    if(r.variantGate)proof[r.variantGate]=variant===1;
    if(r.advantage)facts[r.advantage]=plus;
    m.push({sheet,facts});
    const target=q.dc-(success?0:1);
    faces.push(passive?[]:plus?[1,target-bonus]:[target-bonus]);
    want.push(target);
  }
  return {scope:{play:'trial',event:'sample',decision:r.id,members:m,variant,proof},faces,want};
}
function faults(db,r,input){
  const modify=fn=>{const c=structuredClone(input);fn(c);denied(()=>db.prepare(c));};
  modify(c=>c.proof.extra=true);
  modify(c=>c.variant=5);
  modify(c=>c.members[0].sheet.hp=0);
  modify(c=>c.members.push(c.members[0]));
  if(r.kind==='tool')modify(c=>c.members[0].sheet.tools=[]);
  for(const [i,subject] of [input.proof,...input.members.map(a=>a.facts)].entries()){
    for(const key of Object.keys(subject)){
      totals.terms++;
      const target=c=>i?c.members[i-1].facts:c.proof;
      modify(c=>delete target(c)[key]);
      modify(c=>target(c)[key]=1);
      if(key!==r.advantage)modify(c=>target(c)[key]=!target(c)[key]);
    }
  }
}
function exercise(db,record,siblings,variant,plus,pass){
  const {scope,faces,want}=fixture(record,variant,plus,pass);
  if(pass)faults(db,record,scope);
  const api=db.prepare(scope);
  let state=api.start();
  const prepare={verb:'prepare',revision:0,request:'a',event:'sample'};
  const commit={verb:'commit',revision:1,request:'b',event:'sample',faces};
  denied(()=>api.send(state,{...prepare,event:'different'}));
  denied(()=>api.send(state,{...prepare,faces:[]}));
  state=api.send(state,prepare);
  assert.deepEqual(api.send(state,prepare),state);
  const cancel=api.send(state,{verb:'cancel',revision:1,request:'cancel',event:'sample'});
  assert(!cancel.pending&&!cancel.resolved&&!cancel.outcome);
  const pending=api.checkpoint(state);
  state=db.prepare(scope).restore(pending.text,pending.head);
  denied(()=>api.send(state,{...commit,faces:[]}));
  denied(()=>api.send(state,{...commit,faces:[[0]]}));
  denied(()=>api.send(state,{...commit,outcome:true}));
  denied(()=>api.send(state,{...commit,revision:0}));
  if(record.margin){
    const extreme=api.send(state,{...commit,faces:[[1]]});
    assert(extreme.outcome.severe);
  }
  state=api.send(state,commit);
  assert.deepEqual(state.outcome.totals,want);
  assert.equal(state.outcome.success,pass);
  assert(!state.outcome.severe&&!state.outcome.effectsApplied);
  const expected=[record,...siblings].map(r=>pass?r.passFlag:r.failFlag).filter(Boolean);
  assert.deepEqual(state.outcome.flags,expected);
  assert.deepEqual(api.send(state,commit),state);
  denied(()=>api.send(state,{...prepare,request:'next',revision:2}));
  const cp=api.checkpoint(state);
  assert.deepEqual(db.prepare(scope).restore(cp.text,cp.head),state);
  denied(()=>db.prepare({...scope,play:'other'}).restore(cp.text,cp.head));
  const fake=structuredClone(state);fake.outcome.flags.push('forged');
  denied(()=>api.checkpoint(fake));
  totals.restores+=2;totals.thresholds+=want.length;totals.contexts++;
}
function main(){
  const {raw,expected,regions}=JSON.parse(fs.readFileSync(0,'utf8'));
  denied(()=>rules(raw+' ',expected));
  const db=rules(raw,expected);
  const records=JSON.parse(raw).entries;
  for(const r of records){
    if(r.linked){
      denied(()=>db.prepare(fixture(r,0,false,true).scope));
      totals.linked++;continue;
    }
    totals.decisions++;
    if(r.kind==='group')totals.groups++;
    for(const q of r.checks.keys()){
      for(const plus of r.advantage?[false,true]:[false]){
        totals.variants++;
        for(const pass of [false,true])exercise(db,r,records.filter(x=>x.linked===r.id),q,plus,pass);
      }
    }
  }
  totals.audit=inspectReview(regions);
  const bad=structuredClone(regions);
  bad.regions[0].authority='runtime';
  denied(()=>inspectReview(bad));
  const overlap=structuredClone(regions);
  overlap.regions[1].units.push(overlap.regions[0].units[0]);
  denied(()=>inspectReview(overlap));
  console.log(JSON.stringify(totals));
}
try{main();}catch(e){
  const frames=String(e.stack).match(/decisions\.cjs:(\d+):/g);
  console.error('Review-only gate failure at '+frames?.join(','));
  process.exitCode=1;
}
