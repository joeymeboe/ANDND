'use strict';
const {unitsPerSquare: step, inward} = require('../../placement/coordinates.cjs');

// For reviewed, grid-aligned 2.1 outlines only. A center set, the registered
// reference box and a top-down rendering are all insufficient by themselves.
// Scan rows using even/odd intersections so holes and concave corners remain.
// Excluded floor samples can contain scenery. Leave circulation to 3.2.
function footprint(reference, outline, check) {
  const {width:w, depth:d} = reference || {};
  const aligned = n => Number.isSafeInteger(n) && n % step === 0;
  const valid = ok => check(ok, 'outline', 'context.outline');
  valid(outline?.basis === 'reviewed-mask' && w === outline.width && d === outline.depth &&
    [w,d].every(n => aligned(n) && n > 0 && n <= 512 * step));
  const point = p => Array.isArray(p) && p.length === 2 &&
    aligned(p[0]) && aligned(p[1]) && p[0] >= 0 && p[0] <= w && p[1] >= 0 && p[1] <= d;
  const segment = (a,b) => valid(point(a) && point(b) && ((a[0] === b[0]) !== (a[1] === b[1])));
  const rows = Array.from({length:d/step}, () => []);
  valid(Array.isArray(outline.loops) && outline.loops.length > 0);
  for (const loop of outline.loops) {
    valid(Array.isArray(loop) && loop.length >= 4);
    for (let i=0; i<loop.length; i++) {
      const a = loop[i], b = loop[(i+1) % loop.length];
      segment(a,b);
      for (let y=Math.min(a[1],b[1]); y<Math.max(a[1],b[1]); y+=step)
        rows[y/step].push(a[0]/step);
    }
  }
  const mask = rows.map(xs => {
    xs.sort((a,b) => a-b);
    valid(xs.length % 2 === 0 && xs.every((x,i) => i === 0 || x > xs[i-1]));
    const row = new Uint8Array(w/step);
    for (let i=0; i<xs.length; i+=2) row.fill(1, xs[i], xs[i+1]);
    return row;
  });
  valid(mask.some(row => row.includes(1)));
  const internal = outline.internal ?? [];
  valid(Array.isArray(internal));
  for (const pair of internal) {
    valid(Array.isArray(pair) && pair.length === 2);
    segment(pair[0],pair[1]);
  }
  // Require some positive wall contact for a wall relation. Checking
  // continuous usable span, openings, partitions and fit belongs to placement.
  function checkRegion(region, wall, path) {
    check(Array.isArray(region) && region.length === 4 &&
      Array.from(region).every(Number.isSafeInteger), 'region', path+'.region');
    const [x,y,width,depth] = region, right = x+width, bottom = y+depth;
    check(x >= 0 && y >= 0 && width > 0 && depth > 0 && right <= w && bottom <= d,
      'bounds', path+'.region');
    const [dx,dy] = wall ? inward[wall] : [0,0];
    const edge = dx ? (dx > 0 ? x : right) : (dy > 0 ? y : bottom);
    let touches = false;
    for (let j=Math.floor(y/step); j*step<bottom; j++) {
      for (let i=Math.floor(x/step); i*step<right; i++) {
        check(mask[j][i], 'outside-mask', path+'.region');
        if (wall && !mask[j-dy]?.[i-dx] &&
          edge === (dx ? i+(dx<0 ? 1 : 0) : j+(dy<0 ? 1 : 0))*step) touches = true;
      }
    }
    if (wall && !touches) {
      const axis = dx ? 0 : 1, k = 1-axis;
      touches = internal.some(([a,b]) => a[axis] === edge && b[axis] === edge &&
        Math.max(a[k],b[k]) > region[k] && Math.min(a[k],b[k]) < (dx ? bottom : right));
      check(touches, 'wall-contact', path+'.wall');
    }
  }
  return checkRegion;
}

module.exports = {footprint};
