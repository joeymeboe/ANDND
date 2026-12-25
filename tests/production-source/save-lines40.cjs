'use strict';
const {bind}=require('../../campaign/production-source/save-lines40.cjs');
const {fixture}=require('./regions-v2.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {check,wire}=require('../../campaign/rules-expansion/record.cjs');
function run(){
  const {files,book,raw}=JSON.parse(require('fs').readFileSync(0,'utf8'));
  const rows=JSON.parse(raw).rows,tests=JSON.parse(files.regional).tests,world=load(files);
  const stats={restores:0,branches:0,unspecified:0,refusals:0,totals:0};
  const deny=f=>{try{f()}catch{stats.refusals++;return}throw Error('accepted')};
  const reader=bind('rule',files,book,raw);
  deny(()=>bind('story',files,book,raw));deny(()=>bind('rule',files,book,raw+' '));
  for(const [id,row] of Object.entries(rows)){
    const q=tests.find(v=>v.id===id),b=row.case;
    for(const modified of q.options.modifier?[false,true]:[false])for(const pass of [true,false]){
      const {scope,v,faces}=fixture(q,{pass,modified}),api=world.tour(scope);
      const move=(s,verb,extra={})=>api.send(s,{revision:s.revision,actor:'hero',request:verb,verb,visit:v.id,...extra},
        {play:scope.id,revision:s.revision,frame:verb==='cancel'?null:v});
      const prepared=move(api.start(),'prepare');
      const anchor=cp=>({actor:'hero',visit:v.id,play:scope.id,head:cp.head});
      for(const s of [prepared,move(prepared,'cancel')]){
        const cp=api.checkpoint(s);deny(()=>reader.inspect(scope,cp,anchor(cp)));
      }
      const done=move(prepared,'confirm',{faces}),cp=api.checkpoint(done);
      check(done.results.at(-1).success===pass&&!done.results.at(-1).effectsApplied);
      const held=anchor(cp),result=reader.inspect(scope,cp,held);
      const other=bind('rule',files,book,raw).inspect(scope,structuredClone(cp),held);
      check(other.stamp===result.stamp);stats.restores++;
      for(const key of Object.keys(held))deny(()=>reader.inspect(scope,cp,{...held,[key]:'other'}));
      deny(()=>reader.inspect(scope,{...cp,text:cp.text+' '},held));
      if(pass&&b.divisors?.[1]!==2){
        check(result.type==='unspecified');stats.unspecified++;
        deny(()=>result.compare({}));continue;
      }
      check(result.type===b.mode);stats.branches++;
      const compare=(record,value)=>{
        const actual=result.compare(record);check(wire(actual)===wire(other.compare(record)));
        check(actual.value===value&&actual.effect===null&&actual.clock===null&&!actual.audience.length&&
          actual.activation===null&&!actual.permissions.length&&!actual.terminal);
        deny(()=>result.compare({...record,apply:true}));
      };
      if(!['quantity','duration'].includes(b.mode)){
        compare({},null);deny(()=>result.compare({mode:'observed',faces:[]}));continue;
      }
      const spec=b.quantity??b,calc=n=>b.mode==='quantity'?Math.floor(n/(pass?2:1)):n+spec.add;
      if(spec.mean)compare({mode:'mean'},calc(spec.mean));
      else deny(()=>result.compare({mode:'mean'}));
      for(let n=spec.number;n<=spec.sides*spec.number;n++){
        let reserve=n-spec.number;
        const values=Array.from({length:spec.number},()=>{const d=Math.min(reserve,spec.sides-1);reserve-=d;return d+1});
        compare({mode:'observed',faces:values},calc(n));stats.totals++;
      }
      for(const v of [0,-1,true,1.5,spec.sides+1])
        deny(()=>result.compare({mode:'observed',faces:Array(spec.number||1).fill(v)}));
    }
  }
  console.log('PASS',JSON.stringify(stats),'all eight comparisons. Application, elapsed time and eligibility withheld.');
}
try{run()}catch(e){console.error('FAIL',String(e.stack).match(/(?:save-lines40|regions-v2|record).cjs:\d+/g)?.slice(0,4));process.exitCode=1}
