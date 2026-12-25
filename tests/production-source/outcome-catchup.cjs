'use strict';
// Compare two clock domains, corrections, and an independent sorted reference
// across all supported measurements. Simultaneous results stay unordered.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {prepare}=require('../../campaign/production-source/outcome-review.cjs');
function read(name){
  const root=path.resolve(__dirname,'../../private'),target=path.join(root,'campaigns','production-source',name+'.json');
  for(let p=target;;p=path.dirname(p)){
    const x=fs.lstatSync(p);
    assert(x.uid===process.getuid()&&!(x.mode&0o077));
    assert(p===target?x.isFile()&&x.nlink===1:x.isDirectory());
    if(p===root)break;
  }
  return fs.readFileSync(target,'utf8');
}
function run(){
  const base=read('outcome-sources'),extra=read('optical-v1/timing');
  const index=prepare(base,extra);
  const additions=JSON.parse(extra).approved;
  const inputs=[],expected=[];
  for(const term of JSON.parse(base).times){
    const m=term.amount??additions[term.id]?.measure;
    if(!m)continue;
    const repeats=m.operator==='every'?4:1;
    const entry={id:term.id,region:term.region,repeats};
    if(m.number)entry.faces=Array(m.number).fill(m.sides);
    const interval=m.ticks??(m.constant??m.number*m.sides)*m.scale;
    for(let i=1;i<=repeats;i++)expected.push({id:term.id,clock:m.clock,at:i*interval,index:i});
    inputs.push(entry);
  }
  const clock=index.schedule(inputs);
  const send=(s,verb,data)=>clock.send(s,{verb,request:'r'+s.revision,revision:s.revision,...data});
  const step=(s,domain,ticks)=>send(s,'advance',{clock:domain,ticks});
  const flatten=(s,domain)=>s.due.filter(g=>g.clock===domain).flatMap(g=>g.entries.map(v=>({...v,clock:domain,at:g.at})));
  let split=clock.start(),one=clock.start(),resumes=0;
  for(const e of inputs)split=send(split,'begin',{id:e.id});
  for(const e of [...inputs].reverse())one=send(one,'begin',{id:e.id});
  assert.equal(inputs.length,65);assert.equal(split.pending.length,inputs.length);
  for(const domain of ['second','round']){
    const series=expected.filter(x=>x.clock===domain).sort((a,b)=>a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0));
    const other=domain==='second'?'round':'second';
    const unchanged=flatten(split,other);
    one=step(one,domain,100);
    for(let i=1;i<=100;i++){
      split=step(split,domain,1);
      assert.deepEqual(flatten(split,domain),series.filter(q=>q.at<=i));
      if([1,40,75,100].includes(i)){
        const cp=clock.checkpoint(split);
        const restored=index.schedule([...inputs].reverse()).restore(cp.text,cp.head);
        assert.deepEqual(restored,split);split=restored;resumes++;
      }
    }
    assert.deepEqual(flatten(split,domain),flatten(one,domain));
    assert.deepEqual(flatten(split,other),unchanged);
    const horizon=Math.max(101,series.at(-1).at+1);
    split=step(split,domain,horizon-100);
    one=step(one,domain,horizon-100);
    assert.deepEqual(flatten(split,domain),series);
    assert.deepEqual(split.due,one.due);
  }
  assert.deepEqual(split.pending,[]);
  const ties=split.due.filter(g=>g.entries.length>1).length;
  assert(ties>0);
  console.log('PASS',JSON.stringify({inputs:inputs.length,peak:inputs.length,domains:2,steps:200,
    resumes,due:expected.length,instants:split.due.length,ties,remaining:split.pending.length,permissions:0}));
  console.log('LIMIT two separate rehearsal domains. No cross-domain rate, trigger priority, world clock or effect grants.');
}
try{run()}catch(e){
  console.error('Offline catch-up check stopped',String(e.stack).match(/outcome-catchup\.cjs:\d+/g));process.exitCode=1;
}
