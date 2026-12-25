'use strict';
// Matches are evidence for an author. No finding here creates or grants a
// passage. In particular a stair or offset between landings is never a cut.
const {isDeepStrictEqual:equal} = require('node:util');
const {contact} = require('../../../../room-build/authoring/register.cjs');
const {unitsPerSquare:step} = require('../../../../room-build/placement/coordinates.cjs');
const {check} = require('./sources.cjs');
const {key} = require('./outline.cjs');
const close = (a,b) => Math.abs(a-b)<1e-6;

function oppositeWall(room, edge) {
  if (!room.outline || room.hold) return null;
  return room.outline.loops.some(loop => loop.some((a,i) => {
    const b = loop[(i+1)%loop.length];
    return edge.every(p => p.every((n,j) => n>=Math.min(a[j],b[j]) && n<=Math.max(a[j],b[j])));
  }));
}

function endpoint(c, back, room) {
  check(c.permission === 'reader-only' && c.origin === room.id && c.destination === back.origin &&
    c.token === back.reverse && c.token !== back.token && c.route === back.route &&
    c.mode === back.mode && c.measure.kind === back.measure.kind, 'unmatched-reverse');
  const named = c.measure.kind === 'named';
  if (!named || c.at) {
    const s = room.samples.find(s => equal(s.at, c.at));
    check(s && !s.solid && equal(s.point, c.point), 'invalid-landing');
  }
  const xy = at => [c.point[0]+step*(c.at[2]-at[2]), c.point[1]+step*(at[1]-c.at[1])];
  const expected = contact({at:c.at, landing:back.at, status:named?'named':'measured'}, {xy});
  const m = c.measure;
  check(m.kind === expected.kind && equal(m.edge, expected.edge) &&
    equal(m.normal, expected.normal), 'invalid-edge');
  if (m.aperture) {
    const {center, span, authority} = m.aperture;
    check(m.kind === 'cardinal' && authority === 'illustrative' &&
      Number.isFinite(span) && span>=1 && center?.length === 2 && center.every(Number.isFinite) &&
      center.every((v,i) => m.normal[i] ? close(v,m.edge[0][i]) :
        Math.abs(v-c.point[i])+span/2<=step/2+1e-7), 'invalid-aperture');
  }
}

function openings(room, register, edges, hold, supplement) {
  const walls = new Set(edges.filter(e => e.type === 'perimeter').map(e => key(e.edge)));
  const used = new Set();
  return room.contacts.map((c,i) => {
    const other = register.rooms[c.destination];
    const peers = other?.contacts.filter(b => b.token === c.reverse);
    check(peers?.length === 1 && !used.has(c.token), 'unmatched-reverse');
    used.add(c.token);
    const back = peers[0];
    endpoint(c, back, room);
    endpoint(back, c, other);
    const {kind,edge,normal,aperture} = c.measure;
    const row = {token:c.token, reverse:c.reverse, kind, mode:c.mode, at:c.at, landing:back.at,
      point:c.point, edge, disposition:'landing-only', opening:null, approved:false};
    if (kind !== 'cardinal') {
      if (kind === 'named') {
        row.disposition = 'unmeasured-landing';
        hold('unmeasured-landing');
      } else {
        row.rise = null;
        hold('separate-approach');
      }
      return row;
    }
    const surveyed = supplement?.contacts[i];
    if (surveyed?.measure.aperture && !aperture) {
      endpoint(surveyed, back, supplement);
      row.surveyIllustration = surveyed.measure.aperture;
    }
    const mirror = back.measure.aperture;
    if (mirror) {
      // Local east/south axes are common to both sides, even when the
      // oriented edge reverses. Translate the continuous center exactly.
      row.opposite = {span:mirror.span, center:c.point.map((p,j) =>
        p-step*normal[j]+mirror.center[j]-back.point[j]), authority:'illustrative'};
    }
    row.oppositeOnPerimeter = oppositeWall(other,back.measure.edge);
    if (!aperture || !mirror) {
      row.local = aperture ?? null;
      hold(aperture || mirror || row.surveyIllustration ? 'unverified-aperture' : 'unmeasured-width');
    }
    if (!walls.has(key(edge)) || row.oppositeOnPerimeter === false) {
      row.disposition = 'off-perimeter';
      hold('reverse-or-edge');
    } else if (aperture && mirror && (!close(aperture.span,mirror.span) ||
               !aperture.center.every((v,j) => close(v,row.opposite.center[j])))) {
      row.local = aperture;
      row.disposition = 'conflicting-aperture';
      hold('conflicting-aperture');
    } else if (aperture && mirror && row.oppositeOnPerimeter) {
      row.disposition = 'reciprocal-illustration';
      row.opening = aperture;
    } else if (aperture && mirror) hold('unverified-aperture');
    return row;
  });
}
module.exports = {openings};
