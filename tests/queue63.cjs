'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {setTimeout:wait} = require('node:timers/promises');
const cli = require.resolve('../campaign/forge63/queue.cjs');
const {run} = require(cli);
const root = fs.mkdtempSync('/tmp/queue63-');
const at = (...parts)=>path.join(root,...parts);
const save = (file,data)=>fs.writeFileSync(file,JSON.stringify(data));
const read = file=>JSON.parse(fs.readFileSync(file));
const jobs = [
  {id:'c',dependencies:['a'],payload:3},
  {id:'a',payload:1,secret:'DO_NOT_SEND',command:'DO_NOT_SEND'},
  {id:'b',payload:2},
  {id:'d',payload:4,group:'other'},
  {id:'blocked',payload:5,dependencies:['absent']}
];
const valid = v=>Number.isSafeInteger(v);
function answer({ticket,jobs}) {
  return {ticket,results:jobs.map(({id,payload,dependencies})=>({
    id,value:payload+(dependencies.a||0)
  })),usage:{cachedInput:0,output:7}};
}
async function check() {
  const dir = at('auto');
  let live = 0, peak = 0;
  const dispatched = [];
  async function worker(req) {
    assert(!JSON.stringify(req).includes('DO_NOT_SEND'));
    assert.equal(req.version,'forge63/1');
    peak = Math.max(peak,++live);
    dispatched.push(req.jobs.map(j=>j.id));
    if (req.jobs[0].id==='c') assert.deepEqual(req.jobs[0].dependencies,{a:req.jobs[0].dependencies.a});
    await wait(10);
    live--;
    return answer(req);
  }
  const options = {dir,worker,slots:2,validate:valid};
  await assert.rejects(run([jobs[0],jobs[0]],options),/duplicate/);
  const started = run(jobs,options);
  await assert.rejects(run(jobs,options),/busy/);
  const initial = await started;
  assert.equal(peak,2);
  assert.deepEqual(dispatched,[['a','b'],['d'],['c']]);
  assert.deepEqual(initial.results,{a:1,b:2,c:4,d:4});
  assert.equal(initial.holds[0].reason,'missing-dependency');
  assert.deepEqual(initial.metrics.knownTokens,{cachedInput:0,uncachedInput:0,output:21});
  assert.deepEqual(initial.metrics.unknownBatches,{cachedInput:0,uncachedInput:3,output:0});
  const repeat = await run(jobs,options);
  assert.equal(repeat.metrics.dispatches,0);
  assert.equal(repeat.metrics.reused,4);
  jobs[1].payload = 9;
  const edit = await run(jobs,options);
  assert.deepEqual(dispatched.slice(3),[['a'],['c']]);
  assert.equal(edit.results.c,12);
  assert.equal(edit.metrics.reused,2);
  const state = read(at('auto','state.json'));
  state.rows.find(r=>r.id==='a').value = 8;
  save(at('auto','state.json'),state);
  assert.equal((await run(jobs,options)).metrics.units,2);
  const broken = [{id:'bad',payload:0},{id:'good',payload:1},
    {id:'child',payload:2,dependencies:['bad']},{id:'loop',payload:1,dependencies:['loop']}];
  const failOpts = {dir:at('broken'),validate:valid,worker:req=>{
    const res = answer(req);
    res.results[0].value = 'invalid';
    return res;
  }};
  const failures = await run(broken,failOpts);
  assert.deepEqual(failures.results,{good:1});
  assert.equal(failures.metrics.retries,1);
  assert.equal(failures.holds[0].reason,'escalated');
  assert.equal(failures.holds[0].error,'invalid-result');
  assert.equal(failures.holds.length,3);
  assert.equal(failures.holds[2].reason,'cycle');
  assert.equal((await run(broken,failOpts)).metrics.dispatches,0);
  for (const [error,fn] of [
    ['timeout',()=>new Promise(()=>{})],
    ['worker-failure',()=>{throw Error('hidden');}],
    ['invalid-envelope',()=>({ticket:'stale',results:[]})],
    ['missing-result',({ticket})=>({ticket,results:[]})],
    ['foreign-result',({ticket})=>({ticket,results:[{id:'x'}]})],
    ['duplicate-result',req=>({...answer(req),results:[...answer(req).results,...answer(req).results]})]
  ]) {
    const out = await run([jobs[1]],{dir:at(error),worker:fn,timeoutMs:10});
    assert.equal(out.holds[0].error,error);
    assert.equal(out.metrics.dispatches,2);
  }
  const hand = at('hand');
  save(at('jobs.json'),jobs.slice(0,3));
  function drive(dst=hand,...args) {
    const proc = spawnSync(process.execPath,[cli,at('jobs.json'),dst,...args],{encoding:'utf8'});
    assert.ok([0,2].includes(proc.status),proc.stderr);
    const result = read(path.join(dst,'report.json'));
    assert.equal(proc.status,result.pending.length||result.holds.length ? 2 : 0);
    assert(!proc.stdout.includes('DO_NOT_SEND'));
    return result;
  }
  function respond(report) {
    const name = report.pending[0].ticket+'.json';
    const packet = read(at('hand','outbox',name));
    save(at('hand','inbox',name),answer(packet));
  }
  const first = drive();
  assert.equal(first.pending.length,1);
  assert.equal(drive().metrics.dispatches,0);
  const audit = ['--review','r1','--intervention','i1'];
  assert.equal(drive(hand,...audit).metrics.reviews,1);
  const repeated = drive(hand,...audit);
  assert.equal(repeated.metrics.interventions,0);
  assert.equal(repeated.metrics.cumulative.interventions,1);
  assert.equal(repeated.metrics.cumulative.reviews,1);
  const staleDir = at('stale');
  const stale = drive(staleDir);
  const staleName = stale.pending[0].ticket+'.json';
  const altered = read(at('stale','outbox',staleName));
  altered.jobs[0].payload = 123;
  save(at('stale','outbox',staleName),altered);
  save(at('stale','inbox',staleName),answer(altered));
  const refused = drive(staleDir,'--maxAttempts','1');
  assert.equal(refused.holds[0].error,'stale-request');
  assert.deepEqual(refused.results,{});
  respond(first);
  const second = drive();
  assert.equal(second.metrics.accepted,2);
  assert.equal(second.metrics.dispatches,1);
  assert.equal(second.metrics.knownTokens.output,7);
  respond(second);
  assert.deepEqual(drive().results,{a:9,b:2,c:12});
  assert.equal(drive().metrics.dispatches,0);
  const empty = at('empty');
  drive(empty,'--timeoutMs','1','--maxAttempts','1');
  await wait(3);
  assert.equal(drive(empty,'--maxAttempts','1').holds[0].error,'missing-reply');
  fs.writeFileSync(at('fixture'),'#!'+process.execPath+'\n'+answer.toString()+
    '\nif(process.env.HOME) throw Error(); console.log(JSON.stringify(answer(JSON.parse(require("fs").readFileSync(0,"utf8")))));',{mode:0o700});
  const auto = drive(at('exec'),'--exec',at('fixture'));
  assert.equal(auto.results.c,12);
  assert.equal(auto.metrics.astraReplies,0);
  console.log(JSON.stringify({peak,initial:initial.metrics.dispatches,restart:second.metrics.dispatches,
    repeat:repeat.metrics.dispatches,edit:edit.metrics.dispatches,blocked:edit.holds.length,
    retries:failures.metrics.retries,fileReplies:drive().metrics.cumulative.replies,execReplies:auto.metrics.replies}));
}
check().finally(()=>fs.rmSync(root,{recursive:true,force:true}));
