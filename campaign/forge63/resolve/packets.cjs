'use strict';
const fs = require('node:fs');
const {interpret} = require('../../interpretation68/index.cjs');
const {hash} = require('../../interpretation68/source.cjs');
const rules = hash([__filename, require.resolve('./verify.cjs'), require.resolve('../resolve.cjs')]
  .map(file => fs.readFileSync(file, 'utf8')));

function prepare(input, options = {}) {
  const data = interpret(input);
  const {spans, questions, candidates} = data;
  const byId = new Map(spans.map(s => [s.id, s]));
  const byLine = new Map(spans.map(s => [s.raw, s]));
  const full = ref => ({ref,start:0,end:byId.get(ref).text.length});
  // A page locator on an upstream issue is not evidence that every text
  // span is affected. Only a reading or privacy fault taints source text.
  // Keep other decisions attached to their own question and subject.
  const groups = new Map(), protectedRefs = new Set(), blockedKinds = new Map();
  const lockedQuestions = new Set();
  for (const s of spans) {
    if (s.kind === 'unreadable' ||
        /^\s*(?:hidden|private|secrets?|GM|DM)\s*(?:only\s*)?:/i.test(s.text)) protectedRefs.add(s.id);
  }
  for (const q of questions) {
    const upstream = input.holds?.includes(q.reason);
    const sensitive = /private instruction|transcription|unreadable|untranscribed|no native text/i.test(q.reason) ||
      upstream && /\b(?:private|hidden|redacted|secret|restricted|confidential)\b/i.test(q.reason);
    if (sensitive) for (const ref of q.refs) protectedRefs.add(ref);
    const risk = /missing destination|which destination|resolve reference/i.test(q.reason) ? ['connection'] :
      /public title|duplicate area|conflicting native heading/i.test(q.reason) ? ['area'] :
      /missing or repeated/i.test(q.reason) ? ['table','outcome'] :
      /exclusions and alternatives/i.test(q.reason) ? ['condition','action','connection','encounter'] :
      /which model/i.test(q.reason) ? [] : null;
    if (!q.refs.length || upstream || sensitive || risk) lockedQuestions.add(q.id);
    // Model selection and permission are never valid claim kinds. An
    // independently counted noun may still be supported by the same line.
    if (risk && !upstream) for (const ref of q.refs) {
      if (!blockedKinds.has(ref)) blockedKinds.set(ref,new Set());
      for (const kind of ['requirement',...risk]) blockedKinds.get(ref).add(kind);
    }
  }
  function add(question, ranges, protectedReason, group) {
    const refs = [...new Set(ranges.map(r => r.ref))];
    const id = hash([question.id,ranges]);
    const key = group || question.id;
    if (!groups.has(key)) groups.set(key, new Map());
    groups.get(key).set(id, {id,question:question.id,reason:question.reason,refs,ranges,
      ...(protectedReason || refs.some(ref => protectedRefs.has(ref)) ? {protected:true} : {})});
  }
  for (const q of questions) {
    if (q.id === "geometry") continue; // #63 supplies its own measured grids.
    const locked = lockedQuestions.has(q.id);
    const table = candidates.find(c => c.rows && c.refs.length === q.refs.length && c.refs.every(r => q.refs.includes(r)));
    if (table) {
      const rows = new Set(table.rows.flatMap(r => r.refs));
      for (const row of table.rows) add(q,row.refs.map(full),locked);
      const header = q.refs.filter(r => !rows.has(r));
      if (header.length) add(q,header.map(full),locked);
    } else if (q.claims?.length) {
      const covered = new Set();
      for (const claim of q.claims) {
        add(q,claim.ranges,locked);
        for (const r of claim.ranges) covered.add(r.ref);
      }
      const rest = q.refs.filter(r => !covered.has(r));
      if (rest.length) add(q,rest.map(full),locked);
    } else add(q,q.refs.map(full),locked);
  }
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(k => !['all','lines','ranges'].includes(k)) ||
      ('all' in options && typeof options.all !== 'boolean') ||
      !Array.isArray(options.lines ?? []) || !Array.isArray(options.ranges ?? [])) throw Error('Invalid scope');
  const lines = options.all ? [...byLine.keys()] : options.lines ?? [];
  for (const pair of [...lines.map(n => [n,n]), ...(options.ranges ?? [])]) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(n => byLine.has(n)) || pair[0] > pair[1])
      throw Error('Unknown source range');
    const [a,b] = pair, first = byLine.get(a);
    const part = spans.filter(s => s.raw >= a && s.raw <= b);
    if (part.some(s => s.doc !== first.doc)) throw Error('Cross-document range');
    const refs = part.map(s => s.id);
    // Bucket nearby explicit requests, without changing the original #68 questions.
    const group = hash(['scope',first.doc,first.page,Math.floor((a-1)/8),a === b ? null : refs]);
    add({id:hash(['source',refs]),reason:'Source claim'},refs.map(full),false,group);
  }
  const jobs = [];
  for (const [key,members] of groups) {
    const children = [...members.values()], id = 'resolve-'+key;
    const targets = new Set(children.flatMap(c => c.refs));
    const context = new Set(targets);
    for (const ref of targets) {
      const s = byId.get(ref);
      for (const n of [s.raw-1,s.raw+1]) {
        const near = byLine.get(n);
        if (near && near.doc === s.doc && near.page === s.page && near.column === s.column) context.add(near.id);
      }
    }
    const window = spans.filter(s => context.has(s.id)).map(({id:ref,raw,line,doc,page,region,box,text,area}) =>
      ({ref,raw,line,doc,page,region,box,text,...(area ? {area} : {})}));
    const revision = hash([rules,data.rules,id,children,window]);
    jobs.push({id,payload:{version:1,revision,children,window},dependencies:[]});
  }
  return {jobs,data,blockedKinds,revision:hash([rules,data.revision,jobs.map(j => j.payload.revision)])};
}
module.exports = {prepare};
