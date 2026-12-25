#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createHash,randomUUID} = require('node:crypto');
const {executable,invoke,limit} = require('./queue/worker.cjs');

const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
function json(value) {
  return JSON.stringify(value, (_,v) => {
    if (['undefined','function','symbol'].includes(typeof v) ||
        (typeof v === 'number' && !Number.isFinite(v))) throw Error('expected JSON data');
    return object(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v;
  });
}
const hash = v => createHash('sha256').update(json(v)).digest('hex');
const copy = v => JSON.parse(json(v));
function write(file, value) {
  const tmp = file+'.'+randomUUID();
  fs.writeFileSync(tmp,JSON.stringify(value),{mode:0o600,flag:'wx',flush:true});
  fs.renameSync(tmp,file);
}
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const validId = id => typeof id === 'string' && !!id.trim() && id.length <= 512;

function plan(jobs, version) {
  const byId = new Map(), sorted = [], visiting = new Set(), pins = new Map(), cycles = new Set();
  for (const {id,payload,dependencies=[],group=''} of jobs) {
    if (!validId(id) || byId.has(id)) throw Error('invalid or duplicate job owner');
    if (!Array.isArray(dependencies) || !dependencies.every(validId) ||
        new Set(dependencies).size !== dependencies.length || typeof group !== 'string')
      throw Error('invalid dependencies or group');
    byId.set(id,copy({id,payload,dependencies,group}));
  }
  function visit(id) {
    if (!byId.has(id)) return null;
    if (pins.has(id)) return pins.get(id);
    if (visiting.has(id)) {
      const chain = [...visiting];
      for (const member of chain.slice(chain.indexOf(id))) cycles.add(member);
      return 'cycle';
    }
    visiting.add(id);
    const job = byId.get(id);
    const deps = job.dependencies.map(visit);
    const pin = hash([version,id,job.payload,job.dependencies,deps]);
    visiting.delete(id);
    pins.set(id,pin);
    sorted.push(job);
    return pin;
  }
  for (const id of byId.keys()) visit(id);
  return {sorted,pins,cycles};
}

const fields = ['cachedInput','uncachedInput','output'];
function usage(u) {
  return Object.fromEntries(fields.map(k=>[k,Number.isSafeInteger(u?.[k]) && u[k]>=0 ? u[k] : null]));
}
function totals(batches) {
  const replies = batches.filter(b=>b.replied);
  const known = fields.map(k=>[k,batches.reduce((n,b)=>n+(b.usage?.[k]??0),0)]);
  return {
    dispatches:batches.length, units:batches.reduce((n,b)=>n+b.ids.length,0),
    retries:batches.reduce((n,b)=>n+b.retries,0), replies:replies.length,
    astraReplies:replies.filter(b=>b.kind==='astra').length,
    inputBytes:batches.reduce((n,b)=>n+b.bytes,0),
    knownTokens:Object.fromEntries(known),
    unknownBatches:Object.fromEntries(fields.map(k=>[k,batches.filter(b=>b.usage?.[k]==null).length]))
  };
}

// flock takes the lock on the inherited open file description. The parent
// retains that descriptor for this run only, including across asynchronous work.
async function run(jobs, options) {
  const {dir,worker,validate=()=>true,version='forge63/1',slots=3,batchSize=8,
    maxAttempts=2,timeoutMs=worker?60000:86400000,kind=worker?'local':'file'} = options;
  if (!Array.isArray(jobs) || !validId(version) || !validId(kind) ||
      (worker!==undefined && typeof worker!=='function') || typeof validate!=='function' ||
      ![slots,batchSize,maxAttempts,timeoutMs].every(n=>Number.isSafeInteger(n)&&n>0) ||
      slots>64 || maxAttempts>10 || timeoutMs>2147483647) throw Error('invalid queue options');
  const {sorted,pins,cycles} = plan(jobs,version);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const lock = fs.openSync(path.join(dir,'queue.lock'),'a',0o600);
  try {
    const lease = spawnSync('/usr/bin/flock',['-n','3'],{stdio:['ignore','ignore','ignore',lock]});
    if (lease.status!==0) throw Error('queue busy or lease unavailable');
    const file = path.join(dir,'state.json');
    for (const name of ['inbox','outbox']) fs.mkdirSync(path.join(dir,name),{recursive:true,mode:0o700});
    const state = fs.existsSync(file) ? read(file) : {schema:1,rows:[],batches:[]};
    if (state.schema!==1) throw Error('unsupported queue');
    const {batches} = state, start = batches.length;
    const previous = new Map(state.rows.map(r=>[r.id,r]));
    const rows = new Map(), changed = new Set();
    const metrics = {reused:0,accepted:0,failures:0,interventions:0,reviews:0};
    state.events ??= [];
    for (const [option,counter] of [['intervention','interventions'],['review','reviews']]) {
      const id = options[option];
      if (id===undefined) continue;
      if (!validId(id)) throw Error('expected stable event ID');
      if (!state.events.some(e=>e.option===option && e.id===id)) {
        state.events.push({option,id,at:Date.now()});
        metrics[counter]++;
      }
    }
    const received = [];
    function valid(value,job) {
      try { return value!=null && validate(copy(value),copy(job))===true; }
      catch { return false; }
    }
    for (const job of sorted) {
      const {id} = job, pin = pins.get(id);
      let row = previous.get(id);
      if (row?.pin!==pin || job.dependencies.some(d=>changed.has(d)) ||
          ('value' in row && (row.seal!==hash([pin,row.value]) || !valid(row.value,job)))) {
        row = {id,pin,attempts:0};
        changed.add(id);
      } else if ('value' in row) metrics.reused++;
      rows.set(id,row);
    }
    state.rows = [...rows.values()];
    const checkpoint = ()=>write(file,state);
    const done = id => rows.has(id) && 'value' in rows.get(id);
    const ready = job => job.dependencies.every(done);
    const jobsById = new Map(sorted.map(j=>[j.id,j]));
    const target = (side,b)=>path.join(dir,side,b.ticket+'.json');
    function packet(b) {
      const jobs = b.ids.map(id=>{
        const {payload,dependencies} = jobsById.get(id);
        return {id,payload,dependencies:Object.fromEntries(dependencies.map(d=>[d,rows.get(d).value]))};
      });
      return copy({ticket:b.ticket,version,jobs});
    }
    function settle(b,{reply,error}) {
      const envelope = object(reply) && reply.ticket===b.ticket && Array.isArray(reply.results);
      b.replied = !!envelope;
      received.push(b);
      b.usage = usage(envelope ? reply.usage : null);
      b.finished = Date.now();
      const values = new Map(), duplicates = new Set();
      if (envelope) for (const result of reply.results) {
        if (!object(result) || !b.ids.includes(result.id)) { error='foreign-result'; break; }
        if (values.has(result.id)) duplicates.add(result.id);
        values.set(result.id,result.value);
      }
      b.outcomes = [];
      for (const id of b.ids) {
        const row = rows.get(id);
        if (row?.ticket!==b.ticket) continue;
        delete row.ticket;
        const value = values.get(id);
        const fault = error || (!envelope ? 'invalid-envelope' :
          duplicates.has(id) ? 'duplicate-result' : !values.has(id) ? 'missing-result' :
          !valid(value,jobsById.get(id)) ? 'invalid-result' : null);
        if (fault) {
          row.error = fault;
          metrics.failures++;
        } else {
          delete row.error;
          row.value = copy(value);
          row.seal = hash([row.pin,row.value]);
          metrics.accepted++;
        }
        b.outcomes.push({id,fault});
      }
      checkpoint();
    }
    for (const b of batches.filter(b=>!b.finished)) {
      const active = b.ids.filter(id=>rows.get(id)?.ticket===b.ticket);
      if (!active.length) { b.finished=Date.now(); b.cancelled=true; continue; }
      const inbox = target('inbox',b), outbox = target('outbox',b);
      if (b.mode==='auto') settle(b,{error:'interrupted'});
      else if (fs.existsSync(outbox) && !matches(outbox,b.pin)) settle(b,{error:'stale-request'});
      else if (fs.existsSync(inbox) && !fs.existsSync(outbox)) settle(b,{error:'missing-request'});
      else if (fs.existsSync(inbox)) {
        let reply;
        try {
          const stat = fs.lstatSync(inbox);
          if (stat.isFile() && stat.size<=limit) reply=read(inbox);
        } catch {}
        settle(b,{reply});
      } else if (Date.now()>=b.deadline) settle(b,{error:'missing-reply'});
      else if (!fs.existsSync(outbox)) {
        if (active.length===b.ids.length && hash(packet(b))===b.pin) write(outbox,packet(b));
        else settle(b,{error:'stale-request'});
      }
    }
    checkpoint();
    const running = new Set();
    function dispatch(group) {
      const b = {ticket:randomUUID(),kind,mode:worker?'auto':'file',ids:group.map(j=>j.id),
        started:Date.now(),retries:0};
      b.deadline = b.started+timeoutMs;
      for (const {id} of group) {
        const row = rows.get(id);
        if (row.attempts++) b.retries++;
        row.ticket = b.ticket;
      }
      const request = packet(b);
      b.bytes = Buffer.byteLength(JSON.stringify(request));
      b.pin = hash(request);
      batches.push(b);
      checkpoint();
      if (!worker) write(target('outbox',b),request);
      else {
        const work = invoke(worker,request,timeoutMs).then(response=>settle(b,response));
        running.add(work);
        work.then(()=>running.delete(work),()=>{});
      }
    }
    while (true) {
      const groups = new Map();
      for (const job of sorted) {
        const row = rows.get(job.id);
        if (done(job.id) || row.ticket || row.attempts>=maxAttempts || !ready(job)) continue;
        // Split retries to keep one malformed answer from poisoning its peers.
        const key = row.attempts ? 'retry:'+job.id : 'group:'+job.group;
        if (!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(job);
      }
      let available = slots-batches.filter(b=>!b.finished).length;
      for (const group of groups.values()) {
        while (available>0 && group.length) {
          dispatch(group.splice(0,batchSize));
          available--;
        }
      }
      if (!running.size) break;
      await Promise.race(running);
    }
    const pending = batches.filter(b=>!b.finished).map(b=>({
      ticket:b.ticket,ids:b.ids.filter(id=>rows.get(id)?.ticket===b.ticket),kind:b.kind
    }));
    const results = Object.fromEntries(state.rows.filter(r=>done(r.id)).map(r=>[r.id,r.value]));
    const holds = [];
    for (const job of sorted) {
      const {id} = job, row = rows.get(id);
      if (done(id) || row.ticket) continue;
      const needs = job.dependencies.filter(d=>!done(d));
      holds.push({id,reason:cycles.has(id)?'cycle':row.attempts>=maxAttempts?'escalated':
        needs.some(d=>!rows.has(d))?'missing-dependency':needs.length?'dependency':'waiting-slot',
        needs,attempts:row.attempts,error:row.error??null});
    }
    const {dispatches,units,retries,inputBytes} = totals(batches.slice(start));
    const {replies,astraReplies,knownTokens,unknownBatches} = totals(received);
    Object.assign(metrics,{dispatches,units,retries,inputBytes,replies,astraReplies,knownTokens,
      unknownBatches,cumulative:{...totals(batches),
        reviews:state.events.filter(e=>e.option==='review').length,
        interventions:state.events.filter(e=>e.option==='intervention').length}});
    const report = {results,holds,pending,metrics};
    write(path.join(dir,'report.json'),report);
    return report;
  } finally { fs.closeSync(lock); }
}
module.exports = {run,executable};

function matches(file,pin) {
  try { return fs.lstatSync(file).isFile() && hash(read(file))===pin; }
  catch { return false; }
}

async function main([input,dir,...args]) {
  if (!dir) throw Error('usage: queue.cjs JOBS.json DIR [--exec /trusted/program] [--resolve] [--kind NAME] [--version NAME] [--slots N] [--batchSize N] [--timeoutMs N] [--maxAttempts N] [--intervention ID] [--review ID]');
  const options = {dir};
  while (args.length) {
    const flag = args.shift();
    if (flag==='--resolve') {
      options.validate = require('./resolve.cjs').validate;
      if (typeof options.validate!=='function') throw Error('missing resolver validator');
      continue;
    }
    if (!args.length) throw Error('missing option value');
    const value = args.shift();
    if (flag==='--exec') options.worker = executable(value,dir);
    else if (['--kind','--version','--intervention','--review'].includes(flag)) options[flag.slice(2)] = value;
    else if (['--slots','--batchSize','--timeoutMs','--maxAttempts'].includes(flag))
      options[flag.slice(2)] = Number(value);
    else throw Error('invalid option');
  }
  const {holds,pending,metrics} = await run(read(input),options);
  console.log(JSON.stringify({holds:holds.length,pending:pending.length,metrics}));
  if (holds.length || pending.length) process.exitCode=2;
}
if (require.main===module) main(process.argv.slice(2)).catch(e=>{
  console.error(e instanceof SyntaxError?'invalid JSON':e.message);
  process.exitCode=1;
});
