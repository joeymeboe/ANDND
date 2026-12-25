'use strict';
// Pure adapter. No filesystem, reference tiles, prior scores or journeys.
const assert = require('node:assert/strict');

function supported(primary, prior) {
  assert.deepEqual(primary.source, prior.source);
  const g = primary.calibration.grid, old = prior.calibration.grid, cells = [];
  for (const [row, line] of prior.surface.rows.entries()) {
    for (const [col, ch] of [...line].entries()) {
      if (ch !== '.') continue;
      const x = Math.floor((old.x + (col + .5)*old.dx - g.x)/g.dx);
      const y = Math.floor((old.y + (row + .5)*old.dy - g.y)/g.dy);
      if (x >= 0 && x < g.cols && y >= 0 && y < g.rows) cells.push([x,y]);
    }
  }
  return cells;
}

function adapt(observations, prior, audit) {
  // Same-source disagreements are review evidence only. Keep measured vetoes intact.
  if (audit) {
    assert(prior && observations.plan && observations.sheets.length===audit.sheets.length);
    assert.equal(observations.sheets.length,prior.sheets.length);
  }
  const layers = {};
  for (const sheet of observations.sheets) {
    const {id, calibration, surface, passages} = sheet;
    const old = prior?.sheets.find(s => s.id === id);
    if (!surface || !calibration.grid) throw Error('No measured surface');
    // #63 normalizes each measured square to five-foot subcells. Keep the
    // same center strip for the gate and expand material observations only.
    const n = (calibration.feet ?? 5)/5;
    assert(Number.isInteger(n) && n>=1 && n<=4);
    const g = calibration.grid, mid = Math.floor(n/2);
    const grid = n===1 ? g : {...g,dx:g.dx/n,dy:g.dy/n,cols:g.cols*n,rows:g.rows*n};
    const expand = cells => cells.flatMap(([x,y])=>Array.from({length:n*n},
      (_,k)=>[x*n+k%n,y*n+Math.floor(k/n)]));
    const evidence = {...surface.evidence};
    if (n>1) for (const key of ['coveragePct','centerPct','conflictPct']) {
      if (evidence[key]) evidence[key] = evidence[key].flatMap(row=>
        Array(n).fill(row.flatMap(v=>Array(n).fill(v))));
    }
    const observedDoors = passages.doors.map(({a:[r,c],b:[u,v]})=>{
      const side=(d)=>d===0 ? mid : d>0 ? n-1 : 0;
      return {a:[c*n+side(v-c),r*n+side(u-r)], b:[v*n+side(c-v),u*n+side(r-u)]};
    });
    const disputes=[];
    if (audit) {
      const current=audit.sheets.find(s=>s.id===id);
      assert(old && current);
      assert.equal(n,1,'multi-input comparison needs a common five-foot lattice');
      assert.deepEqual(current.source,sheet.source);
      assert.deepEqual(current.calibration.grid,g);
      assert.equal(current.calibration.feet,calibration.feet);
      const inspected=current.surface, regions=inspected.evidence.regions;
      assert(regions && inspected.rows.length===g.rows && inspected.rows.every(r=>r.length===g.cols));
      inspected.rows.forEach((line,y)=>[...line].forEach((v,x)=>{
        if(surface.rows[y][x]==='.' &&
        v==='#' && regions.projectedRows[y][x]==='.' &&
        regions.auditedRows[y][x]==='#' && regions.verifiedRows[y][x]==='#') disputes.push([x,y]);
      }));
      evidence.sameSourceDisputes=disputes;
      for (const {a:[r,c],b:[u,v]} of current.passages.doors)
        if (surface.rows[r][c]==='.' && surface.rows[u][v]==='.')
          observedDoors.push({a:[c,r],b:[v,u]});
    }
    const support = old ? supported(sheet,old) : [];
    for (const [r,c] of [...(evidence.regions?.recovered??[]),...(evidence.thresholds?.recovered??[])])
      support.push([c,r]);
    layers[id] = {
      grid, holds: audit ? [...sheet.holds,...audit.holds,'same-source multi-input inspection only',
        ...disputes.map(([x,y])=>`disputed center x=${x} y=${y} requires independent evidence`)] :
        sheet.geometry ? sheet.holds : calibration.holds,
      evidence, observedDoors, ...(old || support.length ? {support:expand(support)} : {})
    };
  }
  const options = {layers};
  if (!audit && observations.inspectionDoors?.length) options.trustedDoors = observations.inspectionDoors;
  const result=structuredClone({plan:observations.plan,options});
  if (audit) {
    for (const sheet of audit.sheets) {
      const floor=result.plan.floors.find(f=>f.id===sheet.id);
      for(const [a,b] of sheet.surface.walls)
        if([a,b].every(([r,c])=>floor.rows[r][c]==='.'))
          result.plan.walls.push({a:[sheet.id,...a],b:[sheet.id,...b]});
    }
  }
  return result;
}
module.exports = {adapt};
