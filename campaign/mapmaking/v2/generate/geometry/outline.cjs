'use strict';
const {isDeepStrictEqual:equal} = require('node:util');
const {unitsPerSquare:step} = require('../../../../room-build/placement/coordinates.cjs');
const {proposal} = require('../../space/sight.cjs');
const {check} = require('./sources.cjs');
const key = pair => pair.map(String).sort().join('|');
const directions = [[0,-1], [1,0], [0,1], [-1,0]];
const move = (p, d) => p.map((n,i) => n + step*d[i]);
const square = p => [[-1,-1],[1,-1],[1,1],[-1,1]].map(d => p.map((n,i) => n+d[i]*step/2));
const perimeter = outline => outline.loops.flatMap(loop =>
  loop.map((a,i) => [a, loop[(i+1)%loop.length]]));

// Project every wall into the native image. Reuse the stroke-voting model
// from source review. Do not interpret a doorway as a missing wall.
function scanner(image, coord, floor, contacts, hold) {
  const openings = new Set(contacts.filter(c => c.measure.edge).map(c => key(c.measure.edge)));
  const cache = new Map();
  let project = p => coord.toPlan([...p,0]), compare;
  if (image) {
    try {
      const {width, height, pixels, calibration} = image;
      if (pixels) {
        check(pixels.length === width*height && width*height <= 4000000, 'invalid-raster');
        const data = Buffer.alloc(4*pixels.length, 255);
        for (let i=0; i<pixels.length; i++) data.fill(pixels[i], i*4, i*4+3);
        image = {width, height, data};
        if (calibration) {
          check(calibration.origin?.length === 2 && calibration.origin.every(Number.isFinite) &&
            Number.isFinite(calibration.step) && calibration.step>0, 'invalid-raster');
          project = p => p.map((n,i) => calibration.origin[i]+n*calibration.step);
        }
      }
      check(Number.isSafeInteger(width) && Number.isSafeInteger(height) && width>0 && height>0 &&
        image.data?.length === width*height*4, 'invalid-raster');
      compare = require('../../review/source/compare.cjs').compare;
    } catch (e) { hold(e.finding ?? 'native-scan-unavailable'); }
  }
  return pair => {
    const id = key(pair);
    if (!cache.has(id)) {
      const [from,to] = pair.map(project);
      const opening = openings.has(id);
      let row = {from, to, state:'unscanned', reason:'no-plan'};
      if (compare) {
        try { row = compare(image, [{from,to,opening}], floor.fit.tolerance).details[0]; }
        catch { row.reason = 'insufficient-pixels'; }
      }
      cache.set(id, {...row, opening});
    }
    return cache.get(id);
  };
}

function gridOutline(room, coord, additional) {
  const samples = room.samples.concat(additional.map(point => ({point, at:coord.cell([...point,0]),
    solid:true, neighbors:[]})));
  return proposal({...room,samples}, coord);
}

// The survey rows follow the native map (north left). A surveyed scenic
// square never enters the travel register. Require all original samples and
// compare a supplied contour against this independently reconstructed mask.
function traced(room, coord, survey, candidate) {
  const grid = survey?.trace ?? survey?.reading;
  if (typeof grid !== 'string') return candidate;
  const rows = grid.split('/');
  const [top,left,w,h] = room.registration.bounds;
  check(rows.length === h && rows.every(s => s.length === w && /^[.#]+$/.test(s)), 'survey-grid-mismatch');
  const occupied = new Set(room.samples.map(s => String(s.at))), extra = [];
  for (const [y,line] of rows.entries()) for (const [x,mark] of [...line].entries()) {
    const at = [room.registration.layer, top+x, left+y];
    if (occupied.has(String(at))) check(mark === '#', 'survey-omits-sample');
    else if (mark === '#') extra.push(coord.center(at).slice(0,2));
  }
  const shape = gridOutline(room, coord, extra);
  if (candidate) {
    const sides = a => perimeter(a).map(key).sort();
    check(equal(sides(shape), sides(candidate)), 'survey-grid-mismatch');
  }
  return {...(candidate ?? shape), solids:shape.solids};
}

// Only add a blank scenic bay when all exterior edges have native wall ink,
// the shared edge is clear, and no threshold or neighboring room owns it.
// Use a single pass over the original frontier so a light leak cannot grow.
function nativeBays(room, register, coord, scan) {
  const occupied = new Set(room.samples.map(s => String(s.point)));
  const claimed = new Set(Object.values(register.rooms)
    .filter(r => r.registration?.floor === room.registration.floor)
    .flatMap(r => r.samples.map(s => String(s.at))));
  const extra = [], visited = new Set();
  for (const {point} of room.samples) for (const d of directions) {
    const p = move(point,d);
    if (p[0]<=0 || p[1]<=0 || p[0]>=coord.width || p[1]>=coord.depth ||
      occupied.has(String(p)) || visited.has(String(p))) continue;
    visited.add(String(p));
    if (claimed.has(String(coord.cell([...p,0])))) continue;
    const corners = square(p);
    let shared=0, exterior=0;
    for (const [i,neighbor] of directions.entries()) {
      const line = scan([corners[i],corners[(i+1)%4]]);
      if (line.opening) break;
      if (occupied.has(String(move(p,neighbor)))) {
        if (line.state === 'clear') shared++;
      } else if (line.state === 'supported') exterior++;
    }
    if (shared && exterior>=2 && shared+exterior===4) extra.push(p);
  }
  return extra;
}

function walls(outline, scan) {
  const edges = [];
  for (const [type, pairs] of [['perimeter',perimeter(outline)], ['partition',outline.internal]]) {
    for (const [a,b] of pairs) {
      const d = b.map((n,i) => Math.sign(n-a[i]));
      const length = (Math.abs(a[0]-b[0]) + Math.abs(a[1]-b[1])) / step;
      check(Number.isSafeInteger(length) && length>0 && length<=512 && d.includes(0), 'invalid-wall');
      let p = a;
      for (let i=0; i<length; i++) {
        const q = move(p,d);
        edges.push({type, edge:[p,q], ...scan([p,q])});
        p = q;
      }
    }
  }
  return edges;
}

function geometry(room, register, coord, src, hold) {
  const floor = register.floors[room.registration.floor];
  const scan = scanner(src.image, coord, floor, room.contacts, hold);
  const frozen = register.rooms[room.id];
  let outline = room.outline, basis = equal(outline, frozen.outline) ? 'registered' : 'supplement';
  let preview = !!room.hold || !!outline?.preview;
  if (!frozen.outline) hold('independent-outline');
  if (room.hold) hold(room.hold);
  if (src.survey?.status) hold(src.survey.status);
  if (room !== frozen && !equal(room, frozen)) hold('supplement-review');
  const core = src.survey?.core;
  if (core && !outline) { outline = core; basis = 'survey-core'; preview = true; }
  if (!frozen.outline && src.survey) {
    const shape = traced(room, coord, src.survey, outline);
    if (shape && !outline) { basis = 'survey-grid'; preview = true; }
    outline = shape;
  }
  if (!outline) {
    const extra = src.image ? nativeBays(room, register, coord, scan) : [];
    outline = gridOutline(room, coord, extra);
    basis = extra.length ? 'native-bays' : 'cells-only';
    preview = true;
  }
  const edges = walls(outline, scan);
  const counts = {};
  for (const line of edges) counts[line.state] = (counts[line.state] ?? 0)+1;
  if (!frozen.outline && edges.some(e => !e.opening && e.state !== 'supported'))
    hold('unresolved-wall-measurement');
  // The legacy offline fitter requires the reviewed-mask wire format.
  // This additional tag is a hard veto on publication of a preview.
  if (preview) {
    outline = {...outline, basis:'reviewed-mask',
      preview:{authority:'candidate-only', basis, approved:false}};
    hold('preview-only');
  }
  return {outline, basis, preview, edges, counts};
}
module.exports = {geometry, key};
