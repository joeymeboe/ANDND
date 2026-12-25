'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {inspect}=require('../../campaign/production-source/atlas-effects.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const stats={branches:0,totals:0,restores:0,retries:0,denials:0,applied:0};
const deny=f=>{assert.throws(f);stats.denials++};
function test(){
  const {files,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
  const atlas=JSON.parse(raw),source=JSON.parse(files.regional);
  const open=inspect(files,raw),world=load(files);
  assert.equal(atlas.cases.length,4);
  deny(()=>inspect(files,raw+' '));
  deny(()=>inspect({...files,regional:files.regional+' '},raw));
  for(const entry of atlas.cases){
    const q=source.tests.find(x=>x.id===entry.decision),spec=entry.payload;
    const facts={},scene={},id='actor';
    for(const r of q.requires)(r.subject==='scene'?scene:facts)[r.key]=r.is;
    if(q.options.advantage)facts[q.options.advantage]=false;
    const visit={id:'visit',decision:q.id,region:q.region,variant:0,participants:[{actor:id,facts}],
      present:[id],witnesses:[id],trigger:q.options.trigger??null,place:q.options.place??null,scene,reports:[]};
    const party=[{id,level:1,scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10},skills:[],saves:[],tools:[]}];
    const scope={id:'disposable',party,visits:[visit]};
    const reader=world.tour(scope);
    const send=(s,verb,more={})=>reader.send(s,
      {request:verb,revision:s.revision,actor:id,visit:visit.id,verb,...more},
      {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:visit});
    const pending=send(reader.start(),'prepare');
    function rejectCheckpoint(s){
      const cp=reader.checkpoint(s);
      deny(()=>open.prepare(scope,cp.text,cp.head));
    }
    rejectCheckpoint(pending);
    rejectCheckpoint(send(pending,'cancel'));
    let prior=null;
    for(const pass of [false,true]){
      const target=q.checks[0].dc-(pass?0:1);
      const done=send(pending,'confirm',{faces:[[target]]});
      const cp=reader.checkpoint(done);
      assert.equal(done.results.at(-1).success,pass);
      const api=open.prepare(scope,cp.text,cp.head);
      assert.equal(api.plan.target,id);
      deny(()=>open.prepare(scope,cp.text,'f'.repeat(64)));
      const fake=structuredClone(done);fake.results.at(-1).success=!pass;
      const modified=JSON.stringify(fake);
      deny(()=>open.prepare(scope,modified,digest(modified)));
      rejectCheckpoint(send(done,'archive'));
      if(prior)deny(()=>api.restore(prior.text,prior.head));
      for(let total=spec.number;total<=spec.sides*spec.number;total++){
        let left=total-spec.number;
        const faces=Array.from({length:spec.number},()=>{
          const n=Math.min(left,spec.sides-1);
          left-=n;
          return n+1;
        });
        const c={request:'choose',verb:'compare',target:id,revision:0,faces};
        const s=api.send(api.start(),c);
        const receipt=api.checkpoint(s);
        prior=receipt;
        assert.equal(s.outcome.amount,pass?(total>>1):total);
        assert.equal(s.outcome.target,id);
        assert.equal(s.outcome.applied,false);
        assert.deepEqual(api.send(s,c),s);
        assert.deepEqual(api.restore(receipt.text,receipt.head),s);
        stats.totals++; stats.retries++; stats.restores++;
        deny(()=>api.send(s,{...c,revision:1,request:'repeat'}));
        if(total!==spec.number)continue;
        for(const diff of [{target:'bystander'},{faces:[]},{faces:[...faces,1]},{faces:[0,...faces.slice(1)]},
          {faces:[spec.sides+1,...faces.slice(1)]},{faces:[true,...faces.slice(1)]},{faces:[1.5,...faces.slice(1)]},
          {applied:true},{success:pass},{revision:1},{amount:total},{verb:'apply'}]){
          deny(()=>api.send(api.start(),{...c,...diff}));
        }
        const bad=structuredClone(s);bad.outcome.amount++;
        const edited=JSON.stringify(bad);
        deny(()=>api.restore(edited,digest(edited)));
      }
      assert.deepEqual(reader.checkpoint(done),cp);
      stats.branches++;
    }
  }
  console.log('PASS',JSON.stringify(stats));
}
try{test()}catch(e){console.error('STOP save outcome comparison',e.stack.split('\n').filter(x=>x.includes('atlas-effects.cjs')).map(x=>x.match(/:(\d+):\d+\)?$/)?.[1]).filter(Boolean));process.exitCode=1;}
