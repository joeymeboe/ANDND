'use strict';
// A child of the offline verification script. The pipe stays private. Never
// print payloads, locators, path names, actor details or command errors.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {bind}=require('../campaign/conversion/session.cjs');
const C=vm.runInNewContext(['spell-data','characters'].map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n')+'\nCharacters');
function sheet(name){
  const scholar=name.startsWith('scholar-'),cls=name.replace(/^scholar-/,'');
  return scholar ? C.create({...C.defaults(cls),background:'Scholar'}) : C.intro(cls);
}
function verify({batch,head,review,prior}){
  const {checks,revision}=JSON.parse(batch);
  const bound=bind(C,batch,head);
  assert.throws(()=>bind(C,batch+' ',head));
  assert.throws(()=>bind(C,batch,''));
  const traces=[];
  let refusals=0;
  function refuse(fn){assert.throws(fn);refusals++;}
  const inputs=new Map(review.map(r=>[r.id,r]));
  assert.equal(inputs.size,checks.length);
  for(const d of checks){
    const r=inputs.get(d.id);
    assert.equal(d.requires,r.trigger);
    assert.deepEqual(d.check,r.check);
    for(const [i,test] of r.tests.entries()){
      const actor=sheet(test.sheet),play='case-'+d.id+'-'+i;
      const args={actor,play,decision:d.id,syntheticDisadvantage:test.syntheticDisadvantage};
      const x=bound.exercise(args);
      const ctx={actor:actor.id,play,decision:d.id,trigger:d.requires,present:true,revision};
      const before=x.start(),snapshot=JSON.stringify(before);
      const cmd=(verb,rev)=>({actor:actor.id,decision:d.id,revision:rev,verb,request:'r'+rev,
        ...(verb==='confirm'?{faces:test.faces}:{})});
      const first=cmd('prepare',0),confirm=cmd('confirm',1);
      for(const bad of [null,{}, {...ctx,present:false},{...ctx,present:1},{...ctx,trigger:'other'},
        {...ctx,decision:'unreviewed'},{...ctx,actor:'bystander'},{...ctx,revision:'stale'},
        {...ctx,play:'foreign'}, {...ctx,effect:true}])refuse(()=>x.send(before,bad,first));
      refuse(()=>x.send(before,ctx,{...first,verb:'travel'}));
      refuse(()=>x.send(before,ctx,{...first,decision:'unreviewed'}));
      assert.equal(JSON.stringify(before),snapshot);
      const pending=x.send(before,ctx,first),cp=x.checkpoint(pending);
      const denied={...ctx,present:false};
      refuse(()=>x.send(pending,denied,confirm));
      refuse(()=>x.send(pending,ctx,{...confirm,actor:'bystander'}));
      refuse(()=>x.send(pending,ctx,{...confirm,faces:test.faces.length?[]:[20]}));
      assert.deepEqual(x.checkpoint(pending),cp);
      const aborted=x.send(pending,ctx,cmd('cancel',1));
      assert.equal(aborted.pending,null);
      assert.equal(aborted.entries.filter(e=>e.result).length,0);
      refuse(()=>x.send(aborted,ctx,confirm));
      const preparedAgain=x.send(aborted,ctx,cmd('prepare',2));
      const afterCancel=x.send(preparedAgain,ctx,cmd('confirm',3));
      const direct=x.send(pending,ctx,confirm);
      const next=bind(C,batch,head).exercise(args);
      const saved=prior?.[traces.length]?.pending||cp;
      const recovered=next.restore(saved.text,saved.head,ctx);
      refuse(()=>next.restore(saved.text+' ',saved.head,ctx));
      refuse(()=>next.restore(saved.text,saved.head,denied));
      const foreign=bound.exercise({...args,play:'other'});
      refuse(()=>foreign.restore(saved.text,saved.head,{...ctx,play:'other'}));
      const other=checks.find(c=>c.id!==d.id);
      const different=bound.exercise({...args,decision:other.id});
      refuse(()=>different.restore(saved.text,saved.head,{...ctx,decision:other.id,trigger:other.requires}));
      refuse(()=>bound.exercise({...args,grant:true}));
      const final=next.send(recovered,ctx,confirm);
      assert.deepEqual(final,direct);
      assert.deepEqual(next.send(final,ctx,confirm),final);
      refuse(()=>next.send(final,ctx,{...confirm,faces:[0]}));
      refuse(()=>next.send(final,ctx,cmd('prepare',2)));
      const result=final.entries.at(-1).result;
      assert.equal(final.entries.filter(e=>e.result).length,1);
      assert.equal(result.success,test.success);
      assert.equal(result.total,test.total);
      assert.equal(result.dice,test.faces.length);
      assert.deepEqual(result,afterCancel.entries.at(-1).result);
      const completed=next.checkpoint(final);
      if(prior)assert.deepEqual(next.restore(prior[traces.length].completed.text,
        prior[traces.length].completed.head,ctx),final);
      traces.push({pending:cp,completed});
    }
  }
  if(prior)assert.deepEqual(traces,prior);
  return {traces,refusals};
}
try{
 const payload=JSON.parse(fs.readFileSync(0,'utf8'));
 const report=verify(payload);
 if(process.stdout.isTTY)throw Error();
 process.stdout.write(JSON.stringify(report));
}catch{process.stderr.write('FAIL isolated trial verification\n');process.exitCode=1;}
