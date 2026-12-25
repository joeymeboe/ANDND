'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {sample,regional}=require('../../campaign/production-source/atlas_verdict.cjs');
const {review}=require('../../campaign/production-source/actor_outcomes.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {fixture}=require('./regions-v2.cjs');
const {wire,digest}=require('../../campaign/rules-expansion/record.cjs');
function run(){
  const {files,raw,prior,branches,source}=JSON.parse(fs.readFileSync(0,'utf8'));
  const data=JSON.parse(raw),cases=JSON.parse(files.regional).tests;
  const old=review('editor',prior,source).regionalReader(files);
  const stats={confirmed:0,compared:0,outside:0,priorCompared:0,restores:0,denials:0};
  const deny=fn=>{assert.throws(fn);stats.denials++};
  const refs=new Set();
  for(const row of Object.values(data.rows)){
    const access={role:'rule',entry:row.entry,revision:data.revision,group:row.group};
    const local=row.mode!=='regional',sheet={id:'hero',level:1,skills:[],saves:[],
      scores:{str:10,dex:10,con:10,int:10,wis:10,cha:10}};
    if(row.option.kind==='skill')sheet.skills.push(row.option.skill);
    else sheet.saves.push(row.option.ability);
    const view={play:'sample',actor:'hero',visit:'visit',sheet};
    const make=(who=access,src=raw)=>local?sample(src,who,view):regional(files,branches,src,who);
    for(const patch of [{role:'player'},{role:'story'},{role:'source'},{revision:'other'},
      {group:(row.group+1)%25},{group:true},{entry:row.story},{apply:true}]){
      deny(()=>make({...access,...patch}));
    }
    deny(()=>make(access,raw+' '));
    if(local){
      deny(()=>regional(files,branches,raw,access));
      for(const patch of [{actor:'friend'},{visit:null},{passed:true},{subject:'hero'},{dc:1}]){
        deny(()=>sample(raw,access,{...view,...patch}));
      }
    }else{
      deny(()=>sample(raw,access,view));
      deny(()=>regional(files,branches+' ',raw,access));
    }
    for(const pass of [false,true]){
      const target=row.option.dc-(pass?0:1);
      const held=cp=>({play:view.play,actor:view.actor,visit:view.visit,head:cp.head});
      const cmd=(s,verb,payload={})=>({request:'r'+s.revision,revision:s.revision,verb,
        actor:view.actor,visit:view.visit,...payload});
      let read,api,fresh,send,confirm;
      if(local){
        fresh=()=>make();
        api=fresh();
        send=api.send;
        read=(cp,h=held(cp))=>fresh().inspect(cp,h);
        confirm={face:target-2};
      }else{
        const q=cases.find(z=>z.id===row.decision);
        const {scope,v,faces}=fixture(q,{pass});
        fresh=()=>load(files).tour(scope);
        api=fresh();
        send=(s,c)=>api.send(s,c,{play:scope.id,revision:c.revision,frame:c.verb==='cancel'?null:v});
        read=(cp,h=held(cp))=>make()(scope,cp,h);
        confirm={faces};
      }
      const offered=send(api.start(),cmd(api.start(),'prepare'));
      const cancelled=send(offered,cmd(offered,'cancel'));
      for(const s of [api.start(),offered,cancelled])deny(()=>read(api.checkpoint(s)));
      const prep=send(cancelled,cmd(cancelled,'prepare')),commit=cmd(prep,'confirm',confirm);
      if(local){
        for(const patch of [{face:0},{face:21},{face:true},{actor:'friend'},{visit:'other'},
          {passed:!pass},{modifier:20},{eligible:true},{dc:1},{faces:[]}]){
          deny(()=>send(prep,{...commit,...patch}));
        }
      }
      const state=send(prep,commit);
      assert.deepEqual(send(state,commit),state);
      deny(()=>send(state,cmd(state,'prepare')));
      const cp=api.checkpoint(state),r=read(cp);
      assert.deepEqual(fresh().restore(cp.text,cp.head),state);stats.restores++;
      assert.deepEqual(api.checkpoint(state),cp);assert.deepEqual(read(cp),r);
      if(local){
        assert.equal(state.passed,pass);
        const wrongSheet=structuredClone(view);wrongSheet.sheet.level=2;
        deny(()=>sample(raw,access,wrongSheet).inspect(cp,held(cp)));
        deny(()=>send(state,{...commit,face:pass?1:20}));
      }else{
        const {scope}=fixture(cases.find(z=>z.id===row.decision),{pass});
        const known=old(scope,cp.text,cp.head);
        assert.equal(known.status,pass?'compare':'unknown');
        if(pass)stats.priorCompared++;
        assert.equal(state.results.at(-1).totals[0],target);
        assert.equal(state.results.at(-1).success,pass);
        assert(!state.results.at(-1).effectsApplied&&!state.memories.length);
        deny(()=>read(api.checkpoint(send(state,cmd(state,'archive')))));
      }
      for(const k of ['play','head','visit','actor'])deny(()=>read(cp,{...held(cp),[k]:'other'}));
      deny(()=>read(cp,{...held(cp),success:!pass}));
      const forged=structuredClone(state);
      if(local)forged.passed=!pass;
      else forged.results.at(-1).success=!pass;
      const text=wire(forged);
      deny(()=>read({text,head:digest(text)}));
      assert.deepEqual(Object.keys(r).sort(),['permissions','reference','status','terminal']);
      assert(!r.terminal&&!r.permissions.length);
      if(pass===row.passes){
        assert.equal(r.status,'compare');assert.match(r.reference,/^[a-f0-9]{64}$/);
        assert(!refs.has(r.reference));refs.add(r.reference);stats.compared++;
      }else{assert.equal(r.status,'outside');assert.equal(r.reference,null);stats.outside++}
      for(const id of [row.entry,row.unit,row.story,row.source,row.verdict.pin,row.threshold.pin]){
        assert(!wire(r).includes(id));
      }
      stats.confirmed++;
    }
  }
  return stats;
}
try{process.stdout.write(wire(run()))}
catch(e){
  console.error(String(e.stack).match(/atlas[_-]verdict\.cjs:\d+/g));process.exitCode=1;
}
