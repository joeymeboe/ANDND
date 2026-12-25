'use strict';
// Run from the shared project root. Preserve all first attempts, including failures.
const fs = require('node:fs'), assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {adapt} = require('../campaign/reconciliation69/benchmark/atlas.cjs');
const {compile} = require('../campaign/mapmaking/v2/unified/index.cjs');
const atlas = require('../campaign/mapmaking/atlas63/index.cjs');
const base = 'private/priority-pipeline/69/measure69', frozen = base+'/frozen';
const known = 'private/mapmaking/atlas63', prior = 'evidence/production/map-geometry63/outlines-v2';
const lock = '9c2bd980f092e403b047046999be48798165491f7ec67e5ce6deaf2a43ae8d9f';
const sha = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file));
const save = (file, data) => fs.writeFileSync(file, JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600});
const count = (values, test) => [...values].filter(test).length;
function implementation() {
  const root = 'campaign/reconciliation69';
  const files = fs.readdirSync(root).filter(p=>p.endsWith('.cjs')).sort();
  return Object.fromEntries(files.map(p=>[p,sha(root+'/'+p)]));
}
const present = (p, [x,y]) => p.floors[0].rows[y]?.[x] === '.';

function verify() {
  assert.equal(sha(frozen+'/lock.json'),lock);
  for (const [p,hash] of Object.entries(read(frozen+'/lock.json'))) assert.equal(sha(p),hash,p);
  const prev = read(prior+'/comparison.json');
  return read(prior+'/freeze.json').maps.map(m => {
    const load = (dir, score) => {
      const path = known+'/'+dir+'/'+m.id+'/first';
      assert.equal(sha(path+'/observations.json'),score.observationHash);
      const s = read(path+'/observations.json');
      assert.equal(s.sheets[0].source.sha256,m.sha);
      assert.deepEqual(s.plan,read(path+'/plan.json'));
      return s;
    };
    assert.equal(sha(known+'/publishers/'+m.file),m.sha);
    return {m,v1:load('publishers',prev.old.scores[m.id]),v2:load('outlines-v2',prev.new.scores[m.id])};
  });
}

// Grade centers in the physical coordinate frame used by #63, including omitted columns.
function paired({m,v2}, result) {
  const score = read(prior+'/comparison.json').new.scores[m.id];
  const file = known+'/publishers/reference/'+m.id+'.txt';
  assert.equal(sha(file),score.labelCounts.referenceSHA);
  const truth = fs.readFileSync(file,'utf8').trimEnd().split(/\r?\n/);
  const g = v2.sheets[0].calibration.grid, reference = new Map();
  assert.deepEqual(v2.plan.floors[0].rows,v2.sheets[0].surface.rows);
  const trip = read(known+'/outlines-v2/'+m.id+'/first/journey.json');
  const walked = new Set(trip.path.map(([,r,w])=>String([g.cols-1-w,r])));
  for (const [r,line] of truth.entries()) for (const [c,tag] of [...line].entries()) {
    const xy = [Math.floor(((c+.5)*m.pitch-g.x)/g.dx),Math.floor(((r+.5)*m.pitch-g.y)/g.dy)];
    assert(!reference.has(String(xy)));
    reference.set(String(xy),tag);
  }
  const grade = plan => {
    const cells = [...reference.keys()].filter(k=>present(plan,k.split(',').map(Number)));
    const hit = count(cells,k=>reference.get(k)==='.');
    const falseFloor = count(cells,k=>reference.get(k)==='#');
    return {hit,missed:score.labelCounts.floor-hit,falseFloor,
      unscored:cells.length-hit-falseFloor, verifiedTrip:count(cells,k=>walked.has(k)&&reference.get(k)==='.')};
  };
  const before = grade(v2.plan), after = grade(result.plan);
  assert.equal(before.hit,score.totals.hit);
  assert.equal(before.falseFloor,score.totals.falseFloor);
  assert.equal(before.verifiedTrip,score.route.floor);
  const lost = [...reference].filter(([k,tag])=>{
    const p = k.split(',').map(Number);
    return tag==='.' && present(v2.plan,p) && !present(result.plan,p);
  });
  return {id:m.id,before,after,lost:lost.length,holds:result.holds.length,
    changes:result.changes.length,remainingDoors:result.plan.doors.length};
}

// Compare actual compiler edges, including direction. A disconnected rehearsal can
// have an inspection graph but never counts as a release candidate.
function unseen(observation, result) {
  const {rows,crossings,pitch} = read(frozen+'/truth.json');
  const g = observation?.sheets[0].calibration.grid;
  const valid = new Set(crossings.flatMap(([a,b])=>[a+'>'+b,b+'>'+a]));
  const ref = new Set(rows.flatMap((row,y)=>[...row].flatMap((ch,x)=>'.+'.includes(ch)?[String([x,y])]:[])));
  const grade = plan => {
    const compiled = plan && compile(plan,{inspection:true});
    const geo = compiled?.geo ?? compiled?.inspection;
    const cells = new Set(), edges = new Set();
    const native = ([,r,w]) => String([Math.floor((g.x+(g.cols-w-.5)*g.dx)/pitch),
      Math.floor((g.y+(r+.5)*g.dy)/pitch)]);
    if (geo) {
      assert.equal(plan.floors[0].rotation||0,0);
      for (const region of Object.values(geo.places))
        for (const c of region.cells) if (!c.solid) cells.add(native(c.at));
      for (const e of geo.edges) edges.add(native(e.at)+'>'+native(e.landing));
    }
    const wrong = [...edges].filter(k=>!valid.has(k)), missing = [...valid].filter(k=>!edges.has(k));
    const adj = new Map([...cells].map(k=>[k,[]]));
    for (const e of edges) {
      const [a,b] = e.split('>');
      adj.get(a).push(b);
    }
    const regions = [];
    for (const start of [geo && native(geo.entry), ...cells]) {
      if (!adj.has(start)) continue;
      const queue = new Set([start]);
      for (const k of queue) {
        for (const v of adj.get(k)) if (adj.has(v)) queue.add(v);
        adj.delete(k);
      }
      regions.push(queue.size);
    }
    return {graph:!!geo,regions,proposed:cells.size,hit:count(cells,k=>ref.has(k)),
      falseFloor:count(cells,k=>!ref.has(k)),wrong,missing};
  };
  const before = grade(observation?.plan), after = grade(result?.plan);
  const critical = [...valid].filter(edge=>edge.split('>').some(point=>{
    const [x,y] = point.split(',').map(Number);
    return rows[y][x]==='+';
  }));
  const missingCritical = critical.filter(edge=>after.missing.includes(edge));
  return {referenceCells:ref.size,directedCrossings:valid.size,before,after,
    critical:critical.length,missingCritical,holds:result?.holds??[],promotion:false};
}

function timed(fn) {
  const start = performance.now(), cpu = process.cpuUsage();
  const output = fn(), used = process.cpuUsage(cpu);
  return {output,elapsedMs:performance.now()-start,processCpuMs:(used.user+used.system)/1000};
}

function run() {
  const inputs = verify();
  const [action='check',name='first'] = process.argv.slice(2);
  assert.match(name,/^[a-z0-9-]+$/);
  const out = base+'/'+name;
  if (action==='verify') return;
  if (action==='pair' || action==='unseen') {
    const {reconcile} = require('../campaign/reconciliation69/index.cjs');
    const dir = out+'/'+action;
    fs.mkdirSync(out,{recursive:true,mode:0o700});
    fs.mkdirSync(dir,{mode:0o700});
    const execute = (id,stage,old) => {
      const {plan,options} = adapt(stage,old);
      const result = timed(()=>reconcile(plan,options));
      save(dir+'/'+id+'.json',result);
    };
    save(dir+'/attempt.json',{lock,reader:atlas.version(),core:implementation(),
      adapter:sha('campaign/reconciliation69/benchmark/atlas.cjs'),grader:sha(__filename)});
    if (action==='pair') {
      for (const {m,v1,v2} of inputs) execute(m.id,v2,v1);
    } else {
      assert(read(out+'/pair/score.json').passed);
      const pair = read(out+'/pair/attempt.json');
      assert.deepEqual(pair,read(dir+'/attempt.json'),'engine changed since paired run');
      const r = atlas.run([frozen+'/image.png'],dir+'/trace');
      if (fs.existsSync(dir+'/trace/plan.json')) execute('draft',read(dir+'/trace/observations.json'));
      else save(dir+'/draft.json',{output:null,status:r.status});
    }
  } else assert.equal(action,'check');
  const scores = inputs.map(item => paired(item,read(out+'/pair/'+item.m.id+'.json').output));
  const passed = scores.every(s=>!s.lost && s.after.verifiedTrip===s.before.verifiedTrip)
    && scores.reduce((n,s)=>n+s.after.falseFloor-s.before.falseFloor,0)<0;
  if (action==='pair') save(out+'/pair/score.json',{scores,passed});
  else assert.deepEqual(read(out+'/pair/score.json'),{scores,passed});
  console.log({scores:JSON.stringify(scores),passed});
  assert(passed);
  if (action!=='pair') {
    const dir = out+'/unseen', source = dir+'/trace/observations.json';
    const report = read(dir+'/trace/result.json');
    assert.deepEqual(report.sources,[sha(frozen+'/image.png')]);
    if (fs.existsSync(source)) assert.equal(sha(source),report.observationHash);
    const summary = unseen(fs.existsSync(source)?read(source):null,read(dir+'/draft.json').output);
    if (action==='unseen') save(dir+'/score.json',summary);
    else assert.deepEqual(summary,read(dir+'/score.json'));
    const simple = s=>({...s,wrong:s.wrong.length,missing:s.missing.length});
    console.log({before:simple(summary.before),after:simple(summary.after),holds:summary.holds.length,promotion:false});
  }
}
run();
