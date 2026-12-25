'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {openBook}=require('../../campaign/production-source/atlas-rulebook.cjs');
const {fixture}=require('./regions-v2.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {digest,fingerprint}=require('../../campaign/rules-expansion/record.cjs');
const stats={matched:0,missed:0,withheld:0,unknown:0,dimensions:0,items:0,returns:0,comparisons:0,reloads:0,retries:0,refusals:0};
function deny(fn){assert.throws(fn);stats.refusals++}
function check(){
  const {files,branches,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
  const api=openBook(files,branches,raw),data=JSON.parse(raw);
  const world=load(files),cases=JSON.parse(files.regional).tests;
  deny(()=>openBook(files,branches,raw+' '));
  let wrong;
  for(const [name,r] of Object.entries(data.rules)){
    if(r.width){
      for(const offset of [-1,0,1]){
        const delta=api.measure(name,r.width+offset,r.limit?r.limit+offset:null);
        assert.equal(delta.width,offset);assert.equal(delta.weight,r.limit?offset:null);
        assert.equal(delta.unresolved,true);assert.deepEqual(delta.permissions,[]);
        stats.dimensions++;
      }
      deny(()=>api.measure(name,0,0));deny(()=>api.measure(name,1,1.5));
    }
    const choices=r.status==='site-match'?r.alternatives.filter(x=>r.sites.includes(x.place)):
      r.status==='single-comparison'?r.alternatives:[];
    if(!choices.length){
      stats.withheld++;
      deny(()=>api.rule({name,condition:r.condition??null,site:r.sites[0]??null,observed:null,visit:null},null,null));continue;
    }
    for(const pick of choices)for(const site of pick.place?[pick.place]:r.sites.length?r.sites:[null]){
      const req={name,site,condition:r.condition??null,observed:null,visit:null};
      for(const observed of [false,null]){
        const trial=api.rule({...req,observed},null,null);
        assert.equal(trial.verdict,observed===null?'unknown':'not-eligible');stats.unknown++;
      }
      for(const pass of [false,true]){
        const q=cases.find(z=>z.id===pick.id);
        const {scope,v,faces}=fixture(q,{pass});
        const reader=world.tour(scope),cmd={...req,observed:true,visit:v.id};
        const move=(s,verb,more={})=>reader.send(s,{request:verb,verb,actor:'hero',revision:s.revision,visit:v.id,...more},
          {play:scope.id,revision:s.revision,frame:v});
        const wait=move(reader.start(),'prepare');
        deny(()=>api.rule(cmd,scope,reader.checkpoint(wait)));
        const done=move(wait,'confirm',{faces}),cp=reader.checkpoint(done);
        const actual=api.rule(cmd,scope,cp);
        assert.equal(actual.verdict,pass?'met':'missed');assert.deepEqual(actual.permissions,[]);
        stats[pass?'matched':'missed']++;
        assert.deepEqual(actual,openBook(files,branches,raw).rule(cmd,scope,cp));
        deny(()=>api.rule({...cmd,site:'other'},scope,cp));deny(()=>api.rule({...cmd,condition:'other'},scope,cp));
        deny(()=>api.rule({...cmd,observed:false},scope,cp));deny(()=>api.rule(cmd,scope,{...cp,head:'mismatch'}));
        if(wrong&&wrong.id!==q.id)deny(()=>api.rule(cmd,wrong.scope,wrong.cp));
        wrong={id:q.id,scope,cp};
      }
    }
  }
  const reader=()=>api.custody('fixture',['one','two']);
  let current=reader().start();
  for(const [item,row] of Object.entries(data.items)){
    function step(verb,actor='one',at=row.at){
      const proof=fingerprint([digest(raw),row.citation,row.search,item,at,actor,verb]);
      return {verb,actor,item,at,revision:current.revision,request:'m'+current.revision,proof};
    }
    function submit(cmd){
      current=reader().send(current,cmd);
      assert.deepEqual(current.entries.at(-1).result.permissions,[]);
      const cp=reader().checkpoint(current);
      assert.deepEqual(reader().restore(cp.text,cp.head),current);stats.reloads++;
      assert.deepEqual(reader().send(current,cmd),current);stats.retries++;
      const changed=structuredClone(current);changed.held.push({item,actor:'two'});
      const raw=JSON.stringify(changed);
      deny(()=>reader().restore(raw,digest(raw)));
    }
    const refuse=(...args)=>deny(()=>reader().send(current,step(...args)));
    refuse('carry');refuse('observe','one','other');refuse('observe','guest');
    if(!row.quantity){refuse('observe');continue;}
    stats.items++;
    deny(()=>reader().send(current,{...step('observe'),proof:'absent'}));
    submit(step('observe'));refuse('carry','two');refuse('observe');
    submit(step('carry'));refuse('carry');refuse('observe','two');refuse('return','one','other');
    if(row.rest){
      refuse('return','two',row.rest);
      submit(step('return','one',row.rest));refuse('return','one',row.rest);refuse('observe');stats.returns++;
    }else if(row.opens){
      refuse('compare','two',row.opens);submit(step('compare','one',row.opens));stats.comparisons++;
    }
  }
  assert.equal(stats.matched,stats.missed);assert.equal(stats.items,5);assert.equal(stats.returns,2);
  process.stdout.write(JSON.stringify(stats));
}
try{check()}catch(e){process.stderr.write((e.stack||'').split('\n').filter(l=>l.includes('atlas-rulebook.cjs:')).map(l=>l.match(/:(\d+):\d+/)?.[1]).join(','));process.exitCode=1;}
