'use strict';
const {requireValue, fields, integer, typed, attest} = require('./inputs.cjs');

// The world owner supplies a head-bound measurement of one directed pair.
// Coordinates are integer atoms in that measurement's frame. Never infer a
// footprint, collision, or sight ray from path costs or rendered pixels.
module.exports = function(records, input) {
  fields(input, ['actor','target','reach','metric','requireLine','measurement'], 'measure');
  const denied = reason => ({shown:{status:'unavailable'}, internal:{reason}});
  const m = input.measurement;
  if (m === null) return denied('unmeasured');
  fields(m, ['from','to','at','observer','sight','unit','source','destination','line','cover'],
    'measurement', ['region']);
  if (m.from !== input.actor || m.to !== input.target) return denied('different-pair');
  let sight;
  try {
    typed(records, 'Value', {kind:'ref', id:m.from});
    sight = attest(records, m.sight, m.to, m.from, 'space.visible', 'world', m.at, m.observer);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return denied('unverified');
  }
  if (sight.kind !== 'known') return denied('unseen');
  requireValue(sight.value.kind === 'flag', 'measure.visibility');
  if (!sight.value.value) return denied('unseen');
  const reach = typed(records, 'Measure', input.reach);
  requireValue(reach.unit === m.unit && reach.atoms >= 0, 'measure.reach');
  requireValue(typeof input.requireLine === 'boolean', 'measure.line-policy');
  requireValue(['axial','taxicab','euclidean'].includes(input.metric), 'measure.metric');
  if (m.source === null || m.destination === null || m.line === null ||
      m.cover === null || m.region === null) return denied('unmeasured');
  requireValue(typeof m.line === 'boolean' && ['none','partial','full'].includes(m.cover), 'measure.trace');

  function footprint(row) {
    fields(row, ['low','high'], 'footprint');
    for (const coords of [row.low, row.high]) {
      requireValue(Array.isArray(coords) && coords.length === 3, 'footprint.axes');
      for (const n of coords) integer(n, 'footprint.coordinate');
    }
    requireValue(row.low.every((n, i) => n <= row.high.at(i)), 'footprint.order');
    return row;
  }
  function gap(a, b) {
    return a.low.map((n, i) => integer(Math.max(0, n - b.high.at(i), b.low.at(i) - a.high.at(i)), 'measure.gap'));
  }
  const target = footprint(m.destination);
  const distances = gap(footprint(m.source), target);
  const inRegion = !Object.hasOwn(m, 'region') || gap(footprint(m.region), target).every(n => n === 0);
  const square = n => integer(n * n, 'measure.square');
  const distance = input.metric === 'axial' ? Math.max(...distances) :
    distances.reduce((sum, n) => integer(sum + (input.metric === 'euclidean' ? square(n) : n), 'measure.total'), 0);
  const within = distance <= (input.metric === 'euclidean' ? square(reach.atoms) : reach.atoms);
  const status = !inRegion ? 'outside' : !within ? 'distant' :
    input.requireLine && (!m.line || m.cover === 'full') ? 'blocked' : 'eligible';
  return {
    shown:{status, target:m.to, cover:m.cover},
    internal:{at:m.at, observer:m.observer, from:m.from, to:m.to, unit:m.unit,
      distances, within, inRegion, line:m.line, witness:m.sight.witness.id}
  };
};
