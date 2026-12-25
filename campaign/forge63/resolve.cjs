#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {hash} = require('../interpretation68/source.cjs');
const {prepare} = require('./resolve/packets.cjs');
const {validate,verifyGroup} = require('./resolve/verify.cjs');

const packets = (input,options) => prepare(input,options).jobs;
const stable = v => Array.isArray(v) ? v.map(stable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k,stable(v[k])])) : v;

function resolve(input,answers = [],options) {
  const {jobs,data,revision,blockedKinds} = prepare(input,options);
  if (!Array.isArray(answers)) throw Error('Expected answer array');
  const refs = new Map(data.spans.map(s => [s.id,s]));
  const holds = [], claims = [], coverage = [], issues = [];
  function hold(reason,job,child,protectedRole = false) {
    const key = child?.id || hash([reason,holds.length]);
    const lines = child?.refs.map(r => refs.get(r).raw) || [];
    holds.push({reason,job:job?.id ?? null,child:key,question:child?.question ?? null,lines,
      ...(child ? {detail:child.reason} : {})});
    issues.push({stage:'import',source:revision,location:'claim-'+key,reason,cause:'scope-'+key,
      checks:['resolve63'],missing:'cited-interpretation',role:protectedRole?'protected':'agent',facts:[key]});
  }
  const pending = [];
  for (const answer of answers) {
    if (!jobs.some(j => j.id === answer?.id)) hold('unknown-answer');
  }
  for (const job of jobs) {
    const group = answers.filter(a => a?.id === job.id);
    const [answer] = group;
    const error = !answer ? 'unanswered' : group.length > 1 ? 'duplicate-answer' :
      answer.revision !== job.payload.revision ? 'stale-answer' :
      !validate(answer,job) ? 'invalid-answer' : null;
    for (const child of job.payload.children) {
      const selected = error ? [] : answer.claims.filter(c => c.child === child.id);
      const restricted = child.protected || (child.reason === 'Source claim' &&
        selected.some(c => child.refs.some(ref => blockedKinds.get(ref)?.has(c.kind))));
      const reason = error || (restricted ? 'protected' :
        !selected.length ? 'omitted' : selected.some(c => c.kind === 'unsupported') ? 'unsupported' :
        !verifyGroup(selected,child,job.payload.window) ? 'unverified' : null);
      pending.push({job,child,selected,reason,restricted});
    }
  }
  // A local proposition cannot acquire competing values through overlapping jobs.
  const assertions = new Map();
  for (const p of pending) {
    const seen = new Set();
    for (const c of p.selected) {
      const v = c.value;
      const subject = ['entity','encounter'].includes(c.kind) ? v.name.toLowerCase() :
        c.kind === 'action' ? v.id : '';
      const key = hash([c.kind === 'encounter' ? 'entity' : c.kind,subject,c.kind === 'action' ? p.child.ranges : stable(c.citations)]);
      const value = hash(stable(v));
      const prior = assertions.get(key);
      if (prior && prior.value !== value) {
        for (const item of prior.items) item.reason = 'contradiction';
        p.reason = 'contradiction';
      }
      if (seen.has(key)) p.reason = 'contradiction';
      seen.add(key);
      if (!prior) assertions.set(key,{value,items:[p]});
      else prior.items.push(p);
    }
  }
  for (const {job,child,selected,reason,restricted} of pending) {
    const ids = [];
    if (reason) hold(reason,job,child,restricted);
    else for (const c of selected) {
      const id = hash([job.payload.revision,stable(c)]);
      const spans = c.citations.map(r => refs.get(r.ref));
      claims.push({...c,id,job:job.id,question:child.question,lines:spans.map(s => s.raw),
        pages:spans.map(({doc,page,line}) => ({doc,page,line})),executable:false});
      ids.push(id);
    }
    coverage.push({child:child.id,question:child.question,job:job.id,refs:child.refs,
      status:reason?'held':'checked',claims:ids});
  }
  return {version:1,revision,source:data.source,claims,coverage,holds,issues,loadable:false,
    upstream:data.questions.filter(q => q.id === "geometry"),
    automatic:data.candidates.map(c => ({...c,lines:c.refs.map(r => refs.get(r).raw),executable:false})),
    spans:data.spans};
}
module.exports = {packets,resolve,validate};

if (require.main === module) {
  const [mode,file,dest,...args] = process.argv.slice(2);
  const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
  if (!['packets','resolve'].includes(mode) || !dest || args.length > (mode === 'packets'?1:2) ||
      (mode === 'resolve' && !args.length)) throw Error('Expected packets SOURCE OUT [OPTIONS] or resolve SOURCE OUT ANSWERS [OPTIONS]');
  const root = fs.realpathSync('private')+path.sep;
  if (!(fs.realpathSync(path.dirname(dest))+path.sep).startsWith(root)) throw Error('Use private output');
  const input = file.endsWith('.json') ? read(file) : fs.readFileSync(file,'utf8');
  const answers = mode === 'resolve' ? read(args.shift()) : null;
  const options = args.length ? read(args[0]) : {};
  const result = mode === 'resolve' ? resolve(input,answers,options) : packets(input,options);
  fs.writeFileSync(dest,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify(mode === 'resolve' ? {revision:result.revision,claims:result.claims.length,
    holds:result.holds.length} : {jobs:result.length}));
  if (result.holds?.length) process.exitCode = 2;
}
