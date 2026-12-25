'use strict';
const {createHash} = require('node:crypto');

const check = (ok, reason) => { if (!ok) throw Error(reason); };
const named = x => typeof x === 'string' && x.trim().length > 0;
const object = x => x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype;
const pin = x => named(x) && /^[0-9a-f]{64}$/.test(x);

// Only JSON inputs from the owning adapter. Preserve order within alternatives
// (e.g. directed endpoints), sort unordered observation sets separately.
function canonical(x) {
  if (Array.isArray(x)) return x.map(canonical);
  if (object(x)) return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
  check(x===null || ['boolean','string'].includes(typeof x) || Number.isFinite(x),'expected JSON');
  return x;
}
const encode = x => JSON.stringify(canonical(x));
const digest = x => createHash('sha256').update(encode(x)).digest('hex');
const unique = xs => [...new Set(xs.map(encode))].sort().map(s=>JSON.parse(s));

const policy = digest(require('node:fs').readFileSync(__filename,'utf8'));
function packetsFor(questions) {
  const groups = new Map(), ids = new Set();
  for (const q of questions) {
    check([q.id,q.floor,q.cause].every(named) && !ids.has(q.id),'missing or duplicate question identity');
    ids.add(q.id);
    check(Array.isArray(q.checks) && q.checks.length && q.checks.every(named),'missing checks');
    check(Array.isArray(q.citations) && q.citations.every(object),'invalid citations');
    check(object(q.dependencies) && Object.keys(q.dependencies).length &&
      Object.entries(q.dependencies).every(([k,v])=>named(k)&&pin(v)),'missing dependency pin');
    check(Array.isArray(q.candidates) && q.candidates.every(c=>object(c)&&named(c.id)) &&
      new Set(q.candidates.map(c=>c.id)).size===q.candidates.length,'invalid alternatives');
    const k = encode([q.floor,q.cause]);
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(q);
  }
  return [...groups.values()].map(group=>{
    const {floor,cause} = group[0];
    const alternatives = unique(group.map(q=>unique(q.candidates)));
    const citations = unique(group.flatMap(q=>q.citations));
    const protectedCase = group.some(q=>q.protected);
    const conflict = group.some(q=>q.conflict) || alternatives.length!==1;
    const candidates = unique(alternatives.flat());
    const reason = protectedCase ? 'protected' : conflict ? 'conflict' :
      !candidates.length ? 'no-candidates' : group.some(q=>!q.citations.length || q.citations.some(c=>!Object.keys(c).length)) ? 'missing-evidence' : null;
    // Preserve the binding even if two checks swap provenance within a group.
    const bindings = unique(group.map(q=>[q.id,unique(q.checks),unique(q.citations),q.dependencies]));
    const packet = {version:1,policy,bindings:digest(bindings),floor,cause,ids:group.map(q=>q.id).sort(),
      checks:unique(group.flatMap(q=>q.checks)),citations,candidates,
      dependencies:unique(group.map(q=>q.dependencies)),protected:protectedCase,conflict,reason};
    return {key:digest(packet),...packet};
  });
}

// ledger and answers belong to the trusted private reviewer, never the source.
// The checksum detects accidental edits. It does not authenticate a writer.
function review({questions,ledger=[],answers=[]}) {
  const packets = packetsFor(questions), history = new Map(), requested = new Map();
  const accepted = [], holds = [], next = [...ledger];
  const counts = {fresh:0,reused:0,held:0,resolved:0};
  for (const {checksum,...row} of ledger) {
    check(digest(row)===checksum && digest(row.packet)===row.key &&
      !history.has(row.key) && named(row.reviewer) && !row.packet.reason &&
      row.packet.candidates.some(c=>c.id===row.choice),'invalid private ledger');
    history.set(row.key,row);
  }
  for (const answer of answers) {
    check(named(answer.reviewer) && named(answer.choice) && !requested.has(answer.key),'invalid or duplicate answer');
    requested.set(answer.key,answer);
  }
  for (const {key,...packet} of packets) {
    const saved = history.get(key), answer = requested.get(key);
    requested.delete(key);
    if (answer) {
      check(!packet.reason && packet.candidates.some(c=>c.id===answer.choice),'unavailable alternative');
      check(!saved || saved.choice===answer.choice,'conflicting choice');
    }
    if (!answer && !saved) {
      counts.held++;
      for (const id of packet.ids) holds.push({id,key,reason:packet.reason||'review-required'});
      continue;
    }
    const {choice,reviewer} = saved || answer;
    if (saved) counts.reused++;
    else {
      const row = {key,packet,choice,reviewer};
      next.push({...row,checksum:digest(row)});
      counts.fresh++;
    }
    counts.resolved++;
    for (const id of packet.ids) accepted.push({id,key,choice});
  }
  check(!requested.size,'unknown or stale answer');
  return {packets,accepted,holds,ledger:next,counts};
}
module.exports = {review,digest};
