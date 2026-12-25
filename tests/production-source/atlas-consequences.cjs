'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {inspect}=require('../../campaign/production-source/atlas-effects.cjs');
const {bind}=require('../../campaign/production-source/atlas-consequences.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const stats={disadvantage:0,forms:0,transitions:0,adjustments:0,restores:0,retries:0,refusals:0,projectionChecks:0,
             pass:0,fail:0,down:0,stable:0,recoveries:0,dead:0};
function deny(fn){assert.throws(fn);stats.refusals++;}
function fixtureFactory(files,raw){
  const cases=JSON.parse(raw).cases,src=JSON.parse(files.regional);
  const world=load(files),comp=inspect(files,raw);
  const names=['actor','observer','other'];
  const party=names.map(id=>({id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[],tools:[]}));
  const make=(entries,pass=false,big=false,penalty=false)=>{
    const visits=entries.map((e,i)=>{
      const q=src.tests.find(x=>x.id===e.decision),facts={},scene={};
      for(const r of q.requires)(r.subject==='scene'?scene:facts)[r.key]=r.is;
      if(q.options.advantage)facts[q.options.advantage]=false;
      const mod=q.options.modifier;
      if(mod)facts[mod.key]=penalty?mod.is:!mod.is;
      return {id:'visit'+i,decision:q.id,region:q.region,variant:0,participants:[{actor:'actor',facts}],
        present:names,witnesses:names.slice(0,2),trigger:q.options.trigger??null,place:q.options.place??null,scene,reports:[]};
    });
    const scope={id:'disposable',party,visits};
    const tour=world.tour(scope);
    let s=tour.start();
    const receipts=[],totals=[];
    for(const [i,v] of visits.entries()){
      const step=(verb,more={})=>s=tour.send(s,
        {revision:s.revision,request:verb+i,actor:'actor',visit:v.id,verb,...more},
        {play:scope.id,revision:s.revision,frame:v});
      const dc=src.tests.find(x=>x.id===v.decision).checks[0].dc;
      step('prepare');
      const roll=[dc-(pass?0:1)];
      if(penalty)roll.push(20);
      step('confirm',{faces:[roll]});
      assert.equal(s.results.at(-1).success,pass);
      const regional=tour.checkpoint(s);
      const trial=comp.prepare(scope,regional.text,regional.head);
      const spec=entries[i].payload;
      const faces=Array(spec.number).fill(big?spec.sides:2);
      if(!big)faces[0]=3;
      const n=faces.reduce((a,b)=>a+b);
      totals.push(pass?Math.floor(n/2):n);
      const calculation=trial.checkpoint(trial.send(trial.start(),
        {revision:0,verb:'compare',request:'calc',target:'actor',faces}));
      receipts.push({regional,calculation});
      step('archive');
    }
    function setup(change={}){
      const sheets=names.map(id=>({id,maximum:999,current:999,temporary:0,immune:[],resistant:[],vulnerable:[]}));
      Object.assign(sheets[0],change);
      return {scope,sheets,restoration:[{grant:'healing',points:8,target:'actor',visit:'visit0'}]};
    }
    return {scope,receipts,totals,setup};
  };
  return {cases,src,make};
}
function test(){
  const {files,raw,original}=JSON.parse(fs.readFileSync(0,'utf8'));
  const {cases,src,make}=fixtureFactory(files,raw);
  const command=(api,s,verb,more={})=>({revision:s.revision,request:'cmd'+s.revision,verb,...api.plan(s),...more});
  const send=(api,s,verb,more={})=>api.send(s,command(api,s,verb,more));
  const resume=(api,s,reader=api)=>{
    const cp=api.checkpoint(s);
    const restored=reader.restore(cp.text,cp.head);
    assert.deepEqual(restored,s);stats.restores++;
    return restored;
  };
  const hit=(api,s)=>{
    const offered=send(api,s,'preview');
    const c=command(api,offered,'confirm');
    const done=api.send(resume(api,offered),c);
    assert.deepEqual(api.send(resume(api,done),c),done);stats.retries++;
    deny(()=>send(api,done,'confirm'));
    deny(()=>send(api,done,'preview'));
    return done;
  };
  // Authoring revision is part of the comparison and settlement heads.
  const first=make([cases[0]]);
  const firstReceipt=first.receipts[0];
  const originalTrial=inspect(files,original).prepare(first.scope,firstReceipt.regional.text,firstReceipt.regional.head);
  const current=firstReceipt.calculation;
  deny(()=>originalTrial.restore(current.text,current.head));
  const old=originalTrial.checkpoint(originalTrial.send(originalTrial.start(),JSON.parse(current.text).entries[0].command));
  const oldReceipts=[{...firstReceipt,calculation:old}];
  const oldApp=bind(files,original,first.setup()).open(oldReceipts);
  const cpOld=oldApp.checkpoint(hit(oldApp,oldApp.start()));
  const nextApp=bind(files,raw,first.setup());
  deny(()=>nextApp.open(oldReceipts));
  deny(()=>nextApp.open(first.receipts).restore(cpOld.text,cpOld.head));
  deny(()=>bind(files,raw+' ',first.setup()));
  for(const entry of cases){
    stats.forms++;
    for(const pass of [false,true]){
      const {receipts,totals,setup}=make([entry],pass);
      stats[pass?'pass':'fail']++;
      const type=entry.payload.category;
      for(let mask=0;mask<8;mask++){
        const cfg={immune:mask&1?[type]:[],resistant:mask&2?[type]:[],vulnerable:mask&4?[type]:[]};
        const expected=mask&1?0:Math.floor(totals[0]/(mask&2?2:1))*(mask&4?2:1);
        for(const temporary of new Set([0,Math.max(0,expected-1),expected,expected+1])){
          const app=bind(files,raw,setup({...cfg,temporary})).open(receipts);
          const s=hit(app,app.start());
          const state=s.members[0];
          assert.equal(state.current,999-Math.max(0,expected-temporary));
          assert.equal(state.temporary,Math.max(0,temporary-expected));
          assert.equal(app.witness(s,'actor')[0].total,expected);
          assert.deepEqual(app.witness(s,'observer'),[]);
          assert.deepEqual(app.witness(s,'other'),[]);
          stats.adjustments++;stats.projectionChecks+=3;
        }
      }
      if(src.tests.find(x=>x.id===entry.decision).options.modifier){
        const alt=make([entry],pass,false,true);
        const gated=bind(files,raw,alt.setup());
        const app=gated.open(alt.receipts);
        assert.equal(hit(app,app.start()).members[0].current,999-alt.totals[0]);
        deny(()=>gated.open(receipts));stats.disadvantage++;
      }
      const host=bind(files,raw,setup());
      const app=host.open(receipts);
      const preview=send(app,app.start(),'preview');
      const cancel=send(app,resume(app,preview),'cancel');
      assert.deepEqual(cancel.members,app.start().members);
      for(const diff of [{target:'other'},{revision:0},{points:1},{seal:'0'.repeat(64)},{verb:'continue'},{verb:'aid'}]){
        deny(()=>send(app,preview,'confirm',diff));
      }
      const done=hit(app,cancel);
      const next=send(app,done,'continue');
      assert.equal(app.plan(next),null);
      deny(()=>send(app,next,'preview'));
      const cp=app.checkpoint(done);
      deny(()=>bind(files,raw,setup({temporary:1})).open(receipts).restore(cp.text,cp.head));
      const altered=structuredClone(done);altered.members[0].current++;
      const text=JSON.stringify(altered);
      deny(()=>app.restore(text,digest(text)));
      for(const name of ['regional','calculation']){
        const forged=structuredClone(receipts);
        forged[0][name].head='e'.repeat(64);
        deny(()=>host.open(forged));
      }
      for(const invalid of [{current:0},{maximum:0},{temporary:-1},{immune:['unknown']},{resistant:[type,type]},{vulnerable:null}]){
        deny(()=>bind(files,raw,setup(invalid)));
      }
    }
    const {receipts,totals:[amount],setup}=make([entry],false,true);
    assert(amount>=4);
    const fallen=(maximum,current=1)=>{
      const app=bind(files,raw,setup({maximum,current})).open(receipts);
      const down=hit(app,app.start());
      assert.deepEqual(app.witness(down,'observer'),[{owner:'observer',visit:'visit0',fallen:true}]);
      assert.deepEqual(app.witness(down,'other'),[]);
      deny(()=>app.witness(down,'unknown'));
      deny(()=>send(app,down,'continue'));
      stats.projectionChecks+=2;stats.down++;
      return [app,down];
    };
    const [dead,end]=fallen(amount-1);
    assert.equal(end.members[0].status,'dead');
    deny(()=>send(dead,end,'aid',{grant:'healing'}));
    deny(()=>send(dead,end,'deathSave',{face:20}));
    stats.dead++;
    const [app,down]=fallen(amount);
    assert.equal(down.members[0].status,'dying');
    const saves=faces=>faces.reduce((s,face)=>resume(app,send(app,s,'deathSave',{face})),down);
    const pendingRoll=command(app,saves([10]),'deathSave',{face:20});
    deny(()=>app.send(saves([9]),pendingRoll));
    const grant=command(app,down,'aid',{grant:'healing'});
    const changed=setup({maximum:amount,current:1});
    changed.restoration[0].points=9;
    const other=bind(files,raw,changed).open(receipts);
    deny(()=>other.send(hit(other,other.start()),grant));
    const stable=saves([10,9,11,19]);
    assert.equal(stable.members[0].status,'stable');
    assert.equal(stable.members[0].passes+stable.members[0].failures,0);
    deny(()=>send(app,stable,'deathSave',{face:20}));
    stats.stable++;
    const fatal=saves([1,9]);
    assert.equal(fatal.members[0].status,'dead');stats.dead++;
    const live=saves([9,20]);
    assert.equal(live.members[0].current,1);
    assert.equal(live.members[0].status,'awake');
    const recovery=resume(app,send(app,stable,'aid',{grant:'healing'}));
    assert.equal(recovery.members[0].current,Math.min(amount,8));
    deny(()=>send(app,recovery,'aid',{grant:'healing'}));
    deny(()=>send(app,down,'aid',{grant:'unknown'}));
    for(const face of [true,1.5,0,21])deny(()=>send(app,down,'deathSave',{face}));
    stats.recoveries+=2;
  }
  // Exercise the final cancellation and the complete five-save sequence
  // from the last available preview, without repeated full replay at setup.
  {
    const {setup,receipts,totals}=make([cases[0]],false,true);
    const trial=bind(files,raw,setup({maximum:totals[0],current:1})).open(receipts);
    const state=trial.start();
    const seed=trial.plan(state);
    const {fingerprint}=require('../../campaign/rules-expansion/record.cjs');
    const stage=send(trial,state,'preview').pending;
    for(let i=0;i<503;i++){
      const verb=i%2?'cancel':'preview';
      const seal=fingerprint(['health-command.2',stage,state]);
      const c={revision:i,request:'cmd'+i,verb,target:seed.target,seal};
      state.entries.push({command:c,result:null});state.revision++;state.pending=i%2?null:stage;
    }
    // Reconstruct the long history in the real reader before taking either branch.
    const prepared=resume(trial,state);
    const closed=send(trial,prepared,'cancel');
    assert(closed.closed&&!closed.pending&&!closed.active&&closed.members[0].current===1);
    assert.equal(trial.plan(closed),null);
    let live=send(trial,prepared,'confirm');
    for(const face of [9,9,10,10,10])live=send(trial,live,'deathSave',{face});
    live=send(trial,live,'aid',{grant:'healing'});
    live=resume(trial,send(trial,live,'continue'));
    assert.equal(live.index,1);stats.finalRevision=live.revision;
  }
  const {setup,receipts,totals}=make(cases);
  const host=bind(files,raw,setup());
  let app=host.open(receipts.slice(0,1)),s=app.start(),expected=999;
  for(let i=0;i<cases.length;i++){
    const next=bind(files,raw,setup()).open(receipts.slice(0,i+1));
    s=resume(app,s,next);app=next;
    s=hit(app,s);expected-=totals[i];
    assert.equal(s.members[0].current,expected);
    s=send(app,s,'continue');stats.transitions++;
  }
  assert.equal(app.plan(s),null);
  const alternate=make(cases,true).receipts;
  deny(()=>host.open([receipts[0],alternate[1]]));
  deny(()=>host.open([receipts[0],receipts[0]]));
  const cp=app.checkpoint(s);
  deny(()=>host.open(alternate).restore(cp.text,cp.head));
  console.log('PASS',JSON.stringify(stats));
}
module.exports={fixtureFactory};
if(require.main===module)try{test()}catch(e){
  const ns=e.stack.split('\n').map(x=>x.match(/(?:atlas-.+|record|regions-v2)\.cjs:(\d+):\d+/)?.[1]).filter(Boolean);
  console.error('STOP '+ns.join(','));process.exitCode=1;
}
