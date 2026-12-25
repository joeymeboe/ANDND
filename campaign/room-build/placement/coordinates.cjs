'use strict';
// Desktop authoring only. Bounds register a coordinate system. They grant
// neither a walkable square nor a right to display the enclosing room.
const unitsPerSquare = 10;
const front = Object.freeze(['south', 'west', 'north', 'east']);
const inward = Object.freeze({
  north: Object.freeze([0, 1]), east: Object.freeze([-1, 0]),
  south: Object.freeze([0, -1]), west: Object.freeze([1, 0])
});
function check(ok) {
  if (!ok) throw new RangeError('Invalid placement reference');
}
const tuple = (a, n, valid) => Array.isArray(a) && a.length === n &&
  Array.from(a).every(valid);
const positive = n => Number.isFinite(n) && n > 0;
const integer = Number.isSafeInteger;

// Native north points left. The source row decreases when X increases.
// bounds = [minimum column, minimum row, column count, row count].
// Measurements remain local. Absolute elevation can be unknown.
function reference(floor, bounds) {
  const {layer, fit, elevation} = floor ?? {};
  check(integer(layer) && layer >= 0 && fit?.feet === 5 && fit.north === 'left');
  check(tuple(fit.extent, 2, n => integer(n) && n > 0 && n <= 512));
  check(tuple(fit.origin, 2, Number.isFinite) && tuple(fit.pixelSize, 2, positive));
  check(Number.isFinite(fit.residual) && fit.residual >= 0 &&
        fit.residual <= fit.tolerance && fit.tolerance <= 3);
  check(elevation === null || Number.isFinite(elevation));
  const box = bounds === undefined ? [0, 0, ...fit.extent] : bounds;
  check(tuple(box, 4, integer));
  const [c, r, nc, nr] = box;
  check(c >= 0 && r >= 0 && nc > 0 && nr > 0 &&
        c + nc <= fit.extent[0] && r + nr <= fit.extent[1]);
  const [ox, oy] = fit.origin, [dx, dy] = fit.pixelSize;
  const width = nr * unitsPerSquare, depth = nc * unitsPerSquare;

  function center(at) {
    check(tuple(at, 3, integer) && at[0] === layer &&
          at[1] >= c && at[1] < c + nc && at[2] >= r && at[2] < r + nr);
    return [(r + nr - at[2] - 0.5) * unitsPerSquare,
            (at[1] - c + 0.5) * unitsPerSquare, 0];
  }
  function local(point) {
    check(tuple(point, 3, integer) && point[0] >= 0 && point[0] <= width &&
          point[1] >= 0 && point[1] <= depth);
    return point;
  }
  // Cells are half-open. The outside edges still admit walls, never cells.
  function cell(point) {
    const [x, y] = local(point);
    check(x < width && y < depth);
    return [layer, c + Math.floor(y / unitsPerSquare),
            r + nr - 1 - Math.floor(x / unitsPerSquare)];
  }
  // Keep height separate, as a plan image has no depth.
  function toPlan(point) {
    const [x, y] = local(point);
    return [ox + (c + y / unitsPerSquare) * dx,
            oy + (r + nr - x / unitsPerSquare) * dy];
  }
  function fromPlan(pixel, height = 0) {
    check(tuple(pixel, 2, Number.isFinite));
    const x = (r + nr - (pixel[1] - oy) / dy) * unitsPerSquare;
    const y = ((pixel[0] - ox) / dx - c) * unitsPerSquare;
    const eps = 1e-8;
    check(x >= -eps && x <= width + eps && y >= -eps && y <= depth + eps);
    return local([Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), height]);
  }
  return Object.freeze({width, depth, elevation, center, cell, toPlan, fromPlan});
}

function inSquares(point) {
  check(tuple(point, 3, Number.isFinite));
  return point.map(v => v / unitsPerSquare);
}
module.exports = {unitsPerSquare, front, inward, reference, inSquares};
