'use strict';
// Authoring adapter. Feed the public art module its own one-cell survey.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

const round = x => Math.round(x * 1e6) / 1e6;
const hash = data => createHash('sha256').update(data).digest('hex');
const notes = {
  bed: 'short stylized frame',
  chair: 'straight back',
  desk: 'fixed paper and inkwell',
  table: 'fixed runner and settings',
  harp: 'two open sides',
  piano: 'keyboard silhouette only',
  stove: 'fixed pipe and burner',
  cabinet: 'closed pair of doors'
};
function sample(art, kind) {
  const row = {layer: 0, all: [[0, 0, 0]]};
  const scene = {
    places: new Map([['sample', row]]), fences: new Set(), available: () => [],
    get: ([l,x,y]) => l === 0 && x === 0 && y === 0 ? {place:'sample', kind} : null
  };
  const model = art.interior({scene,register:{}}, 'sample', [], true);
  const faces = model.faces.filter(f => f.kind === kind);
  assert(faces.length > 0);
  return faces;
}

function measure(art, kind) {
  assert(Object.hasOwn(notes,kind));
  const faces = sample(art,kind);
  const points = faces.flatMap(f => {
    assert.equal(f.points.length,3);
    assert(Object.hasOwn(art.colors,f.material));
    return f.points.map(p => {
      assert(p.length === 3 && p.every(Number.isFinite));
      return p.map((x,i) => (x - (i === 2 ? 0 : 0.5)) * 10);
    });
  });
  const extreme = fn => [0,1,2].map(i => round(fn(...points.map(p => p[i]))));
  const min = extreme(Math.min), max = extreme(Math.max);
  assert.equal(min[2],0);
  const size = min.map((n,i) => round(max[i]-n));
  assert(size.every(x => x > 0));
  const pivot = min.map((n,i) => i === 2 ? n : round((n+max[i])/2));
  const symmetric = kind === 'harp' || kind === 'table';
  return {
    id:'local-'+kind, kind, support:'floor', note:notes[kind],
    triangles:faces.length, meshHash:hash(JSON.stringify(faces)), min, max, size, pivot,
    rawFront:symmetric ? null : [0,-1], normalizeTurns:symmetric ? 0 : 2,
    footprint:size.slice(0,2).map(Math.ceil), height:Math.ceil(size[2]), surfaces:[]
  };
}

function inventory(art) {
  assert.deepEqual([...art.furnishings].sort(),Object.keys(notes).sort());
  return {version:1, units:'half-foot', authority:'measurements-only',
    models:Object.keys(notes).sort().map(kind => measure(art,kind))};
}
module.exports = Object.freeze({inventory,measure});

