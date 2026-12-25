'use strict';
// Summarize existing isolated traces only. No gameplay, saves, IDs or
// scene data leave the fixture. Arguments are the two private run suffixes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),round=n=>Math.round(n*10)/10;
const [offline,connected]=process.argv.slice(2);
function read(name,android){
  assert(/^[a-z0-9]+$/.test(name));
  const dir=path.join(root,'private/death-house-offline/r2/worker/runs/A-'+(android?'android-':'browser-')+name);
  const file=n=>fs.readFileSync(path.join(dir,n),'utf8');
  const json=n=>JSON.parse(file(n+'.json'));
  const run=json('run'),steps=file('events.jsonl').trim().split('\n').map(JSON.parse).filter(r=>r.passage);
  const rapid=json('rapid'),reversals=json('reversals');
  assert.equal(steps.length,5);
  assert.equal(run.android,android);
  assert.equal(run.width,android?320:390);
  assert(run.stats.clips>0&&!run.errors.length&&run.resumes===1&&run.revision===31);
  if(!android)assert(run.stats.pendingWhileHeld===30&&run.stats.acks===32);
  for(const r of steps)assert(r.orbit&&r.floor&&r.walk&&r.pendingCount===r.rev+1);
  assert.equal(new Set(rapid.results).size,6);
  assert.equal(reversals.length,6);
  assert.equal(rapid.trace.filter(e=>e.kind==='reply').length,12);
  function crossing(id){
    const events=json(id+'-trace'),kind=k=>events.filter(e=>e.kind===k);
    const start=kind('tap').at(-1).t,replies=kind('reply');
    assert.equal(kind('send').length,2);
    assert.equal(replies.length,2);
    const accept=replies[1].t,draw=kind('blit').find(e=>e.t>=accept).t;
    const usable=kind('usable').find(e=>e.t>=draw).t;
    const frames=kind('frame'),first=frames.findLastIndex(e=>e.t<=start),last=frames.findIndex(e=>e.t>=usable);
    assert(first>=0&&last>first);
    const gaps=frames.slice(first+1,last+1).map((e,i)=>e.t-frames[first+i].t);
    const dim=kind('dim').some(e=>e.t>=accept&&e.t<=draw);
    if(id!=='A008')assert(frames.slice(first,last+1).every(e=>e.board));
    if(['A010','A012','A016','return'].includes(id))assert(dim);
    return {id,tapToDraw:round(draw-start),tapToUsable:round(usable-start),frameGap:round(Math.max(...gaps)),
      hits:replies.reduce((n,r)=>n+r.parts[3],0),baked:replies[1].baked,dim};
  }
  const first=steps.map(s=>crossing(s.checkpoint)),reopen=crossing('return');
  const samples=[...first,...reversals,reopen];
  const withinBudget=samples.filter(r=>r.tapToUsable<=100&&r.frameGap<=1000/30).length;
  const result={width:run.width,first,reversals,reopen,withinBudget,total:samples.length,clips:run.stats.clips,
    pendingWithReplyHeld:run.stats.pendingWhileHeld,acknowledgments:run.stats.acks};
  return {proofs:[run.build,run.bundle,...steps.map(s=>s.proof),...rapid.results,run.proof],result};
}
const a=read(offline,true),b=read(connected,false);
assert.deepEqual(a.proofs,b.proofs,'Different client, worker or committed decisions');
const report={units:'ms',matchedDecisions:12,androidOffline:a.result,browserWithIsolatedDesktop:b.result};
// Preserve a redacted diagnostic even if the reference device misses
// its deadline. Keep identical target counts for the paired browser.
console.log(JSON.stringify(report,null,2));
for(const result of [a.result,b.result]){
  console.error(result.width,result.withinBudget,'of',result.total,'within both targets');
  assert(result.reversals.every(x=>x.hits===2&&x.tapToUsable<=100&&x.frameGap>0));
  for(const x of [...result.first,...result.reversals,result.reopen]){
    if(x.frameGap>1000/30||x.tapToUsable>100)
      console.error(result.width,x.id||'reversal','outside target',x.tapToUsable,x.frameGap);
  }
}
assert.equal(a.result.withinBudget,a.result.total,'Android crossing budget');
assert.equal(b.result.withinBudget,b.result.total,'Connected browser crossing budget');
