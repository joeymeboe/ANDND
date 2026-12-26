'use strict';
// Authors own their expected results. Execution supplies the observations.
// The caller chooses the adapter from trusted code, never from a scenario file.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const states=['passed','failed','blocked','unsupported','unavailable','unexplored'];
const layers=['session','controls','device'];
function requireThat(ok,code){if(!ok)throw Error(code)}
function valid(x){
  // JSON conversion must not silently drop or coerce measurements.
  return x!==undefined && equal(x,JSON.parse(JSON.stringify(x)));
}
function assess(goal,result,{controls=false}={}){
  requireThat(goal.id===result.id&&Array.isArray(result.cases),'wrong-scenario');
  const seen=new Set(),cases=[],counts=Object.fromEntries(states.map(k=>[k,0]));
  for(const item of result.cases){
    const {id,layer,expected,observed}=item;
    requireThat(typeof id==='string'&&id.trim()&&layers.includes(layer)&&
      states.includes(item.status)&&!seen.has(layer+'\n'+id),'bad-case');
    seen.add(layer+'\n'+id);
    let status=item.status;
    if(status==='passed'){
      requireThat(valid(expected)&&valid(observed),'missing-measurement');
      if(!equal(expected,observed))status='failed';
    }
    // A simulated browser may not certify an installed build.
    requireThat(layer!=='device'||status!=='passed','device-evidence-requires-native-run');
    counts[status]++;
    cases.push({...item,status,...(status==='failed'?{cause:item.cause||'unexpected-outcome'}:{})});
  }
  for(const layer of (controls?['session','controls']:['session']))
    requireThat(cases.some(c=>c.layer===layer&&c.status==='passed')||counts.failed>0,'missing-'+layer);
  const open=cases.filter(c=>c.status!=='passed');
  return {id:goal.id,goal:goal.goal,counts,cases,open:open.map(c=>c.id),
    outcome:counts.failed?'failed':open.length?'partial':'passed',evidence:hash(cases)};
}

// A compact result for the normal development report. Keep full game traces
// and captures in the protected run directory.
function summary(report){
  const {id,counts,outcome,evidence,cases}=report;
  const byLayer=Object.fromEntries(layers.map(l=>[l,cases.filter(c=>c.layer===l&&c.status==='passed').length]));
  return {id,counts,outcome,evidence,byLayer,exceptions:cases.filter(c=>c.status!=='passed')
    .map(c=>({case:hash([id,c.layer,c.id]),layer:c.layer,status:c.status,
      cause:hash([c.layer,c.cause||c.id])}))};
}
module.exports={assess,summary};
