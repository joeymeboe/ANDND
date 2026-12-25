'use strict';

// Offline diagnostics. Results describe existing geometry and reader
// capabilities. The assessment and the registered room data remain intact.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { isDeepStrictEqual: equal } = require('node:util');
const { join } = require('../../survey/contacts/index.cjs');
const space = require('../space/index.cjs');
const catalog = require('../release/catalog.cjs');

const privateRoot = path.resolve(__dirname, '../../../../private');
const technical = new Set([
  'visibility-held', 'supplement-review', 'unmeasured-width', 'unverified-aperture',
  'conflicting-aperture', 'separate-approach', 'unmeasured-landing', 'independent-outline',
]);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const name = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,95}$/.test(value);
const reusedContactFinding = new Set(['unmeasured-width', 'separate-approach']);
const count = values => values.reduce((counts, key) => {
  counts[key] = (counts[key] ?? 0) + 1;
  return counts;
}, {});

function check(condition) {
  if (!condition) throw Error('Architecture input or assessment has changed');
}

function read(file, pin) {
  check(fs.realpathSync(file) === file);
  const bytes = fs.readFileSync(file);
  if (pin !== undefined) check(digest(pin) && createHash('sha256').update(bytes).digest('hex') === pin);
  return JSON.parse(bytes);
}

function candidate(row, room) {
  if (!digest(row.digest)) return null;
  try {
    const record = read(path.join(privateRoot, 'mapmaking/v2/build/candidates', row.digest + '.json'));
    const verified = catalog.describe(record);
    check(verified.digest === row.digest && verified.id === row.id && equal(room, record.registered));
    return record;
  } catch {
    return null;
  }
}

function reviewedSource(input, row, record) {
  const { prior, scene } = input;
  if (row.authority !== 'reviewed-study' || !record || !prior ||
      !/^5\.[234]$/.test(prior.group) || !/^chat[1-4]$/.test(prior.author) ||
      prior.id !== input.id || !digest(prior.pin) || !digest(prior.compiled) || !digest(scene?.revision)) {
    return false;
  }
  try {
    const dir = path.join(privateRoot, 'room-builder/v1', prior.group, prior.author, input.id);
    const decision = read(path.join(dir, 'decision.json'), prior.decision);
    check(decision.id === input.id && decision.group === prior.group && decision.author === prior.author &&
      decision.state === prior.state && equal(decision.holds, prior.holds) && prior.issues?.length === 0);
    const current = read(path.join(dir, 'built/current.json')).rooms[input.id];
    check(current.revision === scene.revision && current.digest === prior.compiled);
    const compiled = read(path.join(dir, 'built', scene.revision + '.json'), prior.compiled);
    return equal(scene, compiled) && equal(record.scene, compiled) &&
      equal(record.registered, read(path.join(dir, 'registered.json'))) &&
      equal(record.review, read(path.join(dir, 'review.json'), prior.pin));
  } catch {
    return false;
  }
}

function contactPairs(rooms, survey) {
  const registered = join(rooms);
  check(registered.value);
  const rejected = new Set(registered.findings.filter(f => !reusedContactFinding.has(f.code)).map(f => f.subject));
  const badGeometry = new Set();
  const conflicts = new Set();
  for (const { findings } of survey.rows) for (const { code, subject } of findings) {
    if (code === 'reverse-or-edge' || code === 'unmeasured-landing') badGeometry.add(subject);
    if (code === 'conflicting-aperture') conflicts.add(subject);
  }

  const contacts = new Map(registered.value.map(c => [c.token, c]));
  const byToken = new Map();
  const pairs = [];
  for (const side of contacts.values()) {
    if (byToken.has(side.token)) continue;
    const back = contacts.get(side.reverse);
    const reciprocal = back && back.reverse === side.token && back.route === side.route &&
      side.destination === back.origin && back.destination === side.origin && back.token !== side.token;
    const tokens = reciprocal ? [side.token, back.token].sort() : [side.token];
    const kind = side.kind;
    let status;
    let basis;
    if (kind === 'named') status = 'unmeasured-landing';
    else if (!reciprocal || tokens.some(t => rejected.has(t) || badGeometry.has(t))) status = 'invalid-pair';
    else if (tokens.some(t => conflicts.has(t))) status = 'conflicting-aperture';
    else if (kind !== 'cardinal') {
      status = 'landing-only';
      basis = 'reciprocal-open-samples';
    } else if (side.aperture && back.aperture) {
      status = 'registered-width';
      basis = 'matching-registered-illustrations';
    } else {
      status = 'landing-only';
      basis = side.aperture || back.aperture ? 'one-sided-width' : 'unknown-width';
    }
    const pair = { tokens, kind, status, ...(basis ? { basis } : {}) };
    pairs.push(pair);
    for (const token of tokens) byToken.set(token, pair);
  }
  return { pairs, byToken };
}

function calibratedSight(survey) {
  const { report, visibility } = survey;
  // The existing V2 survey recomputes the full table, including barriers,
  // before this check. These counts require a usable table at every sample.
  return !report.invalid && report.masks === 1 && report.positions > 0 && !report.withheld &&
    visibility?.positions.length === report.positions;
}

function classify(input, row, survey, frozen, room, byToken, legacy) {
  const record = candidate(row, room);
  const changed = !equal(frozen, room);
  const verified = changed && reviewedSource(input, row, record);
  const sight = calibratedSight(survey);
  const authority = survey.report.invalid ? 'unverified' : 'unchanged';
  const contacts = new Map(room.contacts.map(c => [c.token, c]));
  const localSide = token => {
    const pair = byToken.get(token);
    return contacts.get(token) ?? contacts.get(pair?.tokens.find(t => contacts.has(t)));
  };
  const landingOnly = authority === 'unchanged' && sight ? room.contacts
    .filter(c => byToken.get(c.token)?.status === 'landing-only')
    .map(c => c.token) : [];
  const landingSafe = token => {
    const side = localSide(token);
    return side && landingOnly.includes(side.token) &&
      (!side.measure.aperture || record?.review?.sight === 'partial-room');
  };
  const widthSafe = token => byToken.get(token)?.status === 'registered-width' || landingSafe(token);
  const v2 = code => survey.findings.filter(f => f.code === code).map(f => f.subject);
  const v1 = code => legacy.filter(f => f.code === code).map(f => f.subject);
  const every = (tokens, fn) => tokens.length > 0 && tokens.every(fn);
  const support = {
    'visibility-held': sight,
    'supplement-review': verified && sight && room.contacts.every(c =>
      !['conflicting-aperture', 'invalid-pair'].includes(byToken.get(c.token)?.status)),
    'unmeasured-width': every(v1('unmeasured-width'), widthSafe),
    'unverified-aperture': every(v2('unverified-aperture'), widthSafe),
    'separate-approach': every(v1('separate-approach'), landingSafe),
  };
  const covered = [];
  const open = [];
  for (const code of row.holds) {
    if (technical.has(code)) {
      (authority === 'unchanged' && support[code] ? covered : open).push(code);
    }
  }
  return {
    id: row.id, digest: row.digest, covered, open, landingOnly, authority,
    outline: !sight ? 'unresolved' : verified ? 'pinned-supplement' : changed ? 'authored-supplement' : 'frozen',
    geometryChanges: changed ? ['registration', 'outline', 'hold', 'samples', 'contacts']
      .filter(key => !equal(frozen[key], room[key])) : [],
  };
}

function resolve({ inputs, register, assessment }) {
  check(Array.isArray(inputs) && assessment?.version === 2 && Array.isArray(assessment.rows) &&
    inputs.length === assessment.rows.length && new Set(inputs.map(i => i.id)).size === inputs.length &&
    inputs.every((input, i) => name(input.id) && assessment.rows[i].id === input.id &&
      register?.rooms?.[input.id]?.id === input.id && Array.isArray(assessment.rows[i].holds) &&
      new Set(assessment.rows[i].holds).size === assessment.rows[i].holds.length));
  const survey = space.batch(inputs, register);
  check(equal(assessment.survey, survey));
  const rooms = space.reconcile(inputs, register);
  const { pairs, byToken } = contactPairs(rooms, survey);
  const legacy = join(register);
  check(legacy.value);
  const byOrigin = new Map();
  const origin = new Map(legacy.value.map(c => [c.token, c.origin]));
  for (const finding of legacy.findings) {
    const id = origin.get(finding.subject);
    if (!byOrigin.has(id)) byOrigin.set(id, []);
    byOrigin.get(id).push(finding);
  }
  const rows = inputs.map((input, i) => classify(input, assessment.rows[i], survey.rows[i],
    register.rooms[input.id], rooms.rooms[input.id], byToken, byOrigin.get(input.id) ?? []));
  return {
    rows, pairs,
    summary: {
      rooms: rows.length,
      authority: count(rows.map(r => r.authority)),
      outlines: count(rows.map(r => r.outline)),
      pairs: count(pairs.map(p => p.status)),
      pairBasis: count(pairs.filter(p => p.basis).map(p => p.basis)),
      roomsWithCoverage: rows.filter(r => r.covered.length > 0).length,
      roomsWithOpen: rows.filter(r => r.open.length > 0).length,
      covered: count(rows.flatMap(r => r.covered)),
      open: count(rows.flatMap(r => r.open)),
      landingOnlyEnds: rows.reduce((sum, row) => sum + row.landingOnly.length, 0),
    },
  };
}

module.exports = Object.freeze({ resolve });
