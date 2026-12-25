'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const C=vm.runInNewContext(['spell-data','characters'].map(n=>
  fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n')+'\nCharacters');
const {controls}=require('../campaign/conversion/variants.cjs');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const M=require('../campaign/rules-expansion/modifiers.cjs').createModifiers(C);
function run({text,head,trials,prior}){
  const host=controls(C,text,head),records=[];
  let denials=0;
  const reject=fn=>{assert.throws(fn);denials++;};
  reject(()=>controls(C,text+' ',head));
  reject(()=>controls(C,text,'0'.repeat(64)));
  for(const mutate of [x=>x.scope='active',x=>x.items[0].modifier.mode='automatic',
    x=>x.items[0].modifier.is=1,x=>x.items[1]=x.items[0],x=>x.items[1].all=[]]){
    const d=JSON.parse(text);mutate(d);
    const bad=JSON.stringify(d)+'\n';
    reject(()=>controls(C,bad,digest(bad)));
  }
  for(const [i,{ctx,faces,bonus}] of trials.entries()){
    const s=host.open(ctx);
    for(const change of [{trigger:'other'},{actor:'outsider'},{proof:'unknown'},
      {play:''},{task:'missing'},{mode:'normal'},{facts:[]},{support:{}}])
      reject(()=>host.open({...ctx,...change}));
    for(let k=0;k<ctx.facts.length;k++){
      for(const change of [a=>a.splice(k,1),a=>a[k].value=Number(a[k].value),a=>a[k].id='wrong',
        a=>a[k].key='unknown',a=>a[k]=a[(k+1)%a.length]]){
        const copy=structuredClone(ctx);
        change(copy.facts);
        reject(()=>host.open(copy));
      }
      if(k<ctx.facts.length-1){
        const bad=structuredClone(ctx);
        bad.facts[k].value=!bad.facts[k].value;
        reject(()=>host.open(bad));
      }
    }
    if(ctx.support)for(const k of Object.keys(ctx.support))
      reject(()=>host.open({...ctx,support:{...ctx.support,[k]:k==='helper'?ctx.actor:false}}));
    const command=(verb,revision,extra)=>({verb,revision,request:'op'+revision,actor:ctx.actor,decision:ctx.task,...extra});
    const pending=s.send(s.start(),command('prepare',0));
    const roll=command('roll',1,{faces});
    const locked=s.send(pending,roll);
    const cp=s.checkpoint(locked);
    const old=prior?prior[i].locked:cp;
    assert.deepEqual(cp,old);
    const state=s.restore(old.text,old.head);
    assert.deepEqual(s.send(state,roll),state);
    reject(()=>s.send(state,command('cancel',2)));
    reject(()=>s.send(state,command('roll',2,{faces})));
    reject(()=>s.send(state,command('confirm',2,{bonus:{guidance:4}})));
    reject(()=>host.open({...ctx,play:'foreign'}).restore(cp.text,cp.head));
    const other=trials.find(t=>t.ctx.task===ctx.task&&
      t.ctx.facts.at(-1).value!==ctx.facts.at(-1).value&&Boolean(t.ctx.support)===Boolean(ctx.support));
    reject(()=>host.open({...other.ctx,play:ctx.play}).restore(cp.text,cp.head));
    const confirm=command('confirm',2,{bonus});
    const final=s.send(state,confirm);
    assert.deepEqual(s.send(final,confirm),final);
    const done=s.checkpoint(final);
    const previous=prior?prior[i].done:done;
    assert.deepEqual(done,previous);
    const restored=s.restore(previous.text,previous.head);
    const result=restored.entries.at(-1).result;
    assert.equal(restored.revision,3);
    assert.equal(restored.pending,null);
    const forged=structuredClone(restored);
    forged.entries.at(-1).result.total++;
    const raw=JSON.stringify(forged);
    reject(()=>s.restore(raw,digest(raw)));
    records.push({locked:cp,done,result});
  }
  // Verify the overlay separately at the proficiency boundary.
  const spec={kind:'ability',ability:'dex',dc:12};
  for(const a of [C.intro('wizard'),C.create(C.defaults('wizard'))]){
    assert.equal(M.preview(a,spec,{trainedTool:true,jack:true}).modifier,a.level===1?4:5);
    for(const extra of [{kind:'save'},{kind:'passive'},{kind:'skill',skill:'Stealth'}])
      reject(()=>M.preview(a,{...spec,...extra},{trainedTool:true}));
    reject(()=>M.preview(a,spec,{trainedTool:true,expertise:true}));
  }
  return {records,denials};
}
try{process.stdout.write(JSON.stringify(run(JSON.parse(fs.readFileSync(0,'utf8')))));}
catch{process.stderr.write('Controlled verification failed.\n');process.exitCode=1;}
