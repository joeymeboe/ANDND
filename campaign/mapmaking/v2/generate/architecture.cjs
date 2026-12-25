'use strict';
// Offline private compiler input only. Never mutate the canonical register,
// install inferred contacts or equate a successful fit with source approval.
const {isDeepStrictEqual:equal} = require('node:util');
const {sameAuthority} = require('../../index.cjs');
const {reference, unitsPerSquare:step} = require('../../../room-build/placement/coordinates.cjs');
const {footprint} = require('../../../room-build/authoring/schema/footprint.cjs');
const {read} = require('../../../room-build/render/shell/surfaces.cjs');
const {clearance} = require('../../../room-build/placement/clearance/index.cjs');
const {check, pin, sources} = require('./geometry/sources.cjs');
const {geometry, key} = require('./geometry/outline.cjs');
const {openings} = require('./geometry/openings.cjs');

function validateSource(frozen, room, register) {
  check(room.id === frozen.id && room.status === 'measured' &&
    room.samples.length && sameAuthority(frozen,room,register), 'source-mismatch');
  const {floor,bounds,layer} = room.registration;
  const frame = register.floors[floor];
  const coord = reference(frame,bounds);
  check(frame.layer === layer, 'frame-mismatch');
  for (const s of room.samples) {
    const point = coord.center(s.at);
    check(equal(s.point,point.slice(0,2)) && (!s.pixel || coord.toPlan(point)
      .every((v,i) => Math.abs(v-s.pixel[i])<1e-6)), 'calibration-mismatch');
    for (const at of s.neighbors) {
      const t = room.samples.find(t => equal(t.at,at));
      check(!s.solid && t && !t.solid && t.neighbors.some(p => equal(p,s.at)) &&
        Math.abs(s.point[0]-t.point[0])+Math.abs(s.point[1]-t.point[1]) === step, 'sample-mismatch');
    }
  }
  for (const [i,c] of room.contacts.entries()) {
    const original = frozen.contacts[i];
    check(c.measure.kind === original.measure.kind && equal(c.measure.normal,original.measure.normal),
      'contact-mismatch');
    const a = original.measure.aperture, b = c.measure.aperture;
    if (a) check(b && Math.abs(a.span-b.span)<1e-6 && a.center.every((p,j) =>
      Math.abs(p-original.point[j]-b.center[j]+c.point[j])<1e-6), 'contact-mismatch');
  }
  return coord;
}

function validateFit(room, coord, edges) {
  const {outline:o} = room;
  const verify = footprint(coord, o, ok => check(ok,'invalid-outline'));
  read({version:1, loops:o.loops, walls:[], partitions:o.internal, openings:[], lights:[], pieces:[]}, {});
  const solid = new Set(o.solids.map(String));
  const partitions = new Set(edges.filter(e => e.type === 'partition').map(e => key(e.edge)));
  const samples = new Map(room.samples.map(s => [String(s.point),s]));
  check(samples.size === room.samples.length, 'duplicate-sample');
  for (const s of room.samples) {
    verify([s.point[0]-step/2,s.point[1]-step/2,step,step], null, 'sample');
    check(solid.has(String(s.point)) === s.solid, 'solid-mismatch');
    if (s.solid) continue;
    // No proposed wall may close a real path or omit a registered barrier.
    const [x,y] = s.point;
    for (const [dx,dy] of [[step,0],[0,step]]) {
      const t = samples.get(String([x+dx,y+dy]));
      if (!t || t.solid) continue;
      const border = [-1,1].map(k => [x+(dx+k*dy)/2,y+(dy+k*dx)/2]);
      check(s.neighbors.some(at => equal(at,t.at)) !== partitions.has(key(border)), 'partition-mismatch');
    }
  }
  clearance(room);
}

function derive(input, register, context={}) {
  const pending = new Set(), hold = code => pending.add(code);
  const evidence = {version:1, authority:'authoring-only', approved:false};
  try {
    check(register?.version === 1 && register.step === step &&
      register.authority === 'authoring-only' && !register.permissions?.length &&
      Object.hasOwn(register.rooms,input.id), 'register-mismatch');
    const frozen = register.rooms[input.id];
    check(frozen.id === input.id, 'source-mismatch');
    const src = sources(input, context, hold);
    const source = input.entry?.room ?? src.registered ?? frozen;
    const coord = validateSource(frozen, source, register);
    const shape = geometry(source, register, coord, src, hold);
    // A supplemental illustration without a registered reciprocal width
    // must never narrow the original fit clearance. Keep it as evidence.
    const contacts = !input.entry?.room && equal(frozen.registration,source.registration)
      ? frozen.contacts : source.contacts;
    const room = structuredClone({...source, contacts, outline:shape.outline, hold:null});
    validateFit(room, coord, shape.edges);
    check(sameAuthority(frozen,room,register), 'authority-mismatch');
    const pairs = openings(room,register,shape.edges,hold,source);
    if (input.prior?.holds?.length || input.prior?.state === 'held') hold('author-review');
    Object.assign(evidence, {
      source:src.source, pins:{frozen:pin(frozen), floor:pin(register.floors[room.registration.floor]),
        ...src.provenance, generated:pin(room)},
      basis:shape.basis, preview:shape.preview, originalHold:frozen.hold,
      samples:room.samples.length, solids:room.outline.solids.length,
      dimensions:[coord.width,coord.depth], loops:room.outline.loops.length,
      walls:shape.edges, measurements:shape.counts, contacts:pairs,
      priorHolds:input.prior?.holds ?? [], authorityUnchanged:true
    });
    return {room, holds:[...pending], evidence};
  } catch (e) {
    const failure = e.finding ?? 'invalid-geometry';
    hold(failure);
    return {room:null, holds:[...pending], evidence:{...evidence, failure}};
  }
}
module.exports = {derive};
