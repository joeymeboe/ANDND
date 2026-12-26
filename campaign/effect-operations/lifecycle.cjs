'use strict';
const {requireValue, fields, identity, integer, index, list, typed} = require('./inputs.cjs');

// One subject and contribution channel per ledger. The caller binds the
// channel's baseline to current durable facts, never to its previous result.
// Losing a contribution can only change the derived result.
module.exports = function(records, input) {
  fields(input, ['base','rule','ledger','steps'], 'effects');
  const rule = input.rule;
  const base = typed(records, 'Value', input.base);
  requireValue(['sum','strongest','latest','any'].includes(rule), 'effects.rule');
  requireValue(base.kind === (rule === 'any' ? 'flag' : 'measure'), 'effects.base');
  const initial = fields(input.ledger, ['subject','channel','time','entries','retired'], 'ledger');
  const {subject, channel} = initial;
  typed(records, 'Value', {kind:'ref', id:subject});
  identity(channel, 'ledger.channel');
  let time = typed(records, 'Measure', initial.time);
  const active = new Map();
  const retired = index(initial.retired, 'ledger.retired', id => id);
  const frames = [];

  function tick(stamp) {
    const measure = typed(records, 'Measure', stamp);
    requireValue(measure.unit === time.unit, 'effects.clock');
    return measure;
  }

  function attach(row) {
    fields(row, ['effect','blocks'], 'entry');
    const effect = typed(records, 'Effect', row.effect);
    const {id, amount, until} = effect;
    requireValue(subject === effect.subject, 'effects.subject');
    requireValue(!active.has(id) && !retired.has(id), 'effects.reused');
    if (until) requireValue(tick(until).atoms > time.atoms, 'effects.expired');
    const blocks = [...index(row.blocks, 'entry.blocks', key => key).keys()].sort();
    if (blocks.length) {
      requireValue(amount.kind === 'flag' && amount.value && !blocks.includes(id), 'effects.suppressor');
      for (const target of blocks) {
        requireValue(retired.has(target) || (active.has(target) && !active.get(target).blocks.length),
          'effects.suppression-target');
      }
    } else {
      requireValue(amount.kind === base.kind &&
        (amount.kind === 'flag' || amount.value.unit === base.value.unit), 'effects.unit');
    }
    active.set(id, {effect, blocks});
  }
  for (const row of list(initial.entries, 'ledger.entries')) attach(row);

  function project(ended) {
    const blocked = new Set();
    for (const row of active.values()) for (const id of row.blocks) blocked.add(id);
    const contributions = [], suppressed = [];
    for (const {effect, blocks} of active.values()) {
      if (blocks.length) continue;
      if (blocked.has(effect.id)) suppressed.push(effect.id);
      else contributions.push(effect);
    }
    let selected = contributions;
    if (rule === 'strongest' && contributions.length) {
      const winner = contributions.reduce((a, b) => {
        const delta = a.amount.value.atoms === b.amount.value.atoms;
        return (delta ? a.id < b.id : a.amount.value.atoms > b.amount.value.atoms) ? a : b;
      });
      selected = [winner];
    }
    if (rule === 'latest') selected = contributions.slice(-1);
    let value;
    if (rule === 'any') {
      value = {kind:'flag', value:base.value || selected.some(e => e.amount.value)};
    } else {
      const atoms = selected.reduce((n, e) => integer(n + e.amount.value.atoms, 'effects.sum'), base.value.atoms);
      value = {kind:'measure', value:{unit:base.value.unit, atoms}};
    }
    return {value, applied:selected.map(e => e.id), suppressed, ended};
  }

  function member(step) {
    const row = active.get(step.id);
    requireValue(row && row.effect.source === step.source, 'effects.owner');
    return row;
  }
  for (const step of list(input.steps, 'steps')) {
    const ended = [];
    if (step?.kind === 'attach') {
      fields(step, ['kind','entry'], 'attach');
      attach(step.entry);
    } else if (step?.kind === 'renew') {
      fields(step, ['kind','id','source','until'], 'renew');
      const row = member(step);
      const until = tick(step.until);
      requireValue(row.effect.until && until.atoms > row.effect.until.atoms, 'effects.renewal');
      row.effect = {...row.effect, until};
    } else if (step?.kind === 'remove') {
      fields(step, ['kind','id','source'], 'remove');
      ended.push(member(step).effect.id);
    } else if (step?.kind === 'lose-source') {
      fields(step, ['kind','source'], 'loss');
      identity(step.source, 'loss.source');
      for (const {effect} of active.values()) if (effect.source === step.source) ended.push(effect.id);
    } else if (step?.kind === 'advance') {
      fields(step, ['kind','time'], 'advance');
      const next = tick(step.time);
      requireValue(next.atoms >= time.atoms, 'effects.backward');
      time = next;
      for (const {effect} of active.values()) {
        if (effect.until && effect.until.atoms <= time.atoms) ended.push(effect.id);
      }
      // Stable application order breaks simultaneous expiry ties.
      ended.sort((a,b) => active.get(a).effect.until.atoms - active.get(b).effect.until.atoms);
    } else throw new TypeError('effects.step');
    for (const id of ended) {
      active.delete(id);
      retired.set(id, id);
    }
    frames.push(project(ended));
  }
  return {ledger:{subject, channel, time, entries:[...active.values()], retired:[...retired.keys()].sort()},
    frames, current:project([])};
};
