'use strict';
// Private offline runner. Rehearsal and rendering use the existing host
// contracts, temporary journals and capture proofs.
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {isDeepStrictEqual: equal, parseArgs} = require('node:util');
const C = require('../release/catalog.cjs');
const M = require('../release/manage.cjs');
const R = require('../release/rehearse.cjs');
const P = require('../review/reconcile/proof.cjs');
const {output} = require('../index.cjs');

const defaultDir = path.join(P.base, 'batch');
const validId = /^[a-z0-9][a-z0-9-]{0,95}$/;
const validDigest = /^[a-f0-9]{64}$/;
const validCapture = /^render-[a-zA-Z0-9]{6}$/;
const renderer = require.resolve('../release/render.cjs');

function check(condition, message) {
  if (!condition) throw Error(message);
}

function selectCandidates(queue, assessment, live, count) {
  check(live.head && queue.head === live.head, 'Visit queue does not match the live catalog head');
  check(assessment.version === 2 && Array.isArray(assessment.rows), 'Invalid assessment');
  check(Number.isSafeInteger(count) && count > 0 &&
    Array.isArray(queue.candidates) && queue.candidates.length === count, 'Unexpected queue size');
  const assessed = new Map(assessment.rows.map(row => [row.id, row]));
  check(assessed.size === assessment.rows.length, 'Duplicate assessment identity');
  const seen = new Set();
  return queue.candidates.map(({hops, ...candidate}) => {
    const {id, digest, holds, kind, authority} = candidate;
    check(typeof id === 'string' && validId.test(id) && !seen.has(id) &&
      typeof digest === 'string' && validDigest.test(digest) &&
      live.rooms[id] !== digest && Array.isArray(holds) &&
      kind !== 'shell' && ['reviewed-study', 'existing-release'].includes(authority) &&
      Number.isSafeInteger(hops) && hops >= 0 && equal(candidate, assessed.get(id)),
    'Visit candidate does not match the changed assessment');
    seen.add(id);
    return {id, digest, kind, authority, holds, hops};
  });
}

function inputFile(file) {
  const bytes = fs.readFileSync(file);
  return {value: JSON.parse(bytes), sha256: P.sha(bytes)};
}

function readQueue({stage, build = output, count = 12} = {}) {
  const liveStage = M.liveName();
  stage ??= liveStage;
  const liveSnapshot = M.release(liveStage);
  const snapshot = M.release(stage);
  const live = C.current(M.catalog(liveSnapshot));
  check(C.current(M.catalog(snapshot)).head === live.head,
    'Rehearsal snapshot does not contain the live baseline catalog');
  const visitPath = path.join(build, 'visits.json');
  const assessmentPath = path.join(build, 'assessment.json');
  const visits = inputFile(visitPath);
  const assessment = inputFile(assessmentPath);
  const rows = selectCandidates(visits.value, assessment.value, live, count);
  const liveHost = P.host(liveSnapshot);
  const host = snapshot === liveSnapshot ? liveHost : P.host(snapshot);
  const queue = {
    version: 1, liveStage, liveHead: live.head, liveHost, stage, host,
    visitsSha256: visits.sha256, assessmentSha256: assessment.sha256, rows,
  };
  function checkInputs() {
    check(M.liveName() === liveStage && C.current(M.catalog(liveSnapshot)).head === live.head &&
      C.current(M.catalog(snapshot)).head === live.head, 'Live baseline changed during the batch');
    check(P.sum(visitPath) === visits.sha256 && P.sum(assessmentPath) === assessment.sha256,
      'Frozen visit inputs changed during the batch');
    check(P.host(snapshot) === host && (snapshot === liveSnapshot || P.host(liveSnapshot) === liveHost),
      'Frozen host changed during the batch');
  }
  return {queue, snapshot, build, checkInputs};
}

function readIfPresent(file) {
  try {
    return C.read(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function withLock(dir, work) {
  fs.mkdirSync(dir, {recursive: true, mode: 0o700});
  const lock = path.join(dir, '.running');
  const fd = fs.openSync(lock, 'wx', 0o600);
  try {
    try { fs.writeFileSync(fd, String(process.pid)); } finally { fs.closeSync(fd); }
    return await work();
  } finally {
    fs.unlinkSync(lock);
  }
}

function freezeIn(dir, queue, refresh) {
  const file = path.join(dir, 'queue.json');
  const old = readIfPresent(file);
  if (equal(old, queue)) return old;
  check(!old || refresh, 'Frozen queue changed. Use --refresh or choose a new output directory.');
  C.atomic(file, queue);
  return queue;
}

async function freeze(options = {}) {
  const dir = options.dir ?? defaultDir;
  return withLock(dir, () => {
    const {queue, checkInputs} = readQueue(options);
    checkInputs();
    return freezeIn(dir, queue, options.refresh);
  });
}

function checkCapture(row, host, allowMissingRender = false) {
  check(typeof row.capture === 'string' && validCapture.test(row.capture), 'Missing disposable capture');
  const receipt = C.read(path.join(P.base, 'review/visits', row.capture + '.json'));
  check(receipt.capture === row.capture, 'Wrong disposable capture receipt');
  let proof;
  try {
    proof = P.verify(receipt, row, host);
  } catch (error) {
    if (!allowMissingRender || !receipt.render) throw error;
    const {render, ...visit} = receipt;
    proof = P.verify(visit, row, host);
  }
  check(row.metrics?.triangles === proof.frame.triangles &&
    row.metrics.markers === proof.frame.markers && row.metrics.inspections === proof.inspections,
  'Visit metrics do not match the proof');
  return proof;
}

function summarize(rows, expected) {
  const count = predicate => rows.filter(predicate).length;
  const stages = [...new Set(rows.filter(row => row.status === 'blocked').map(row => row.stage))].sort();
  return {
    expected, attempted: rows.length, pending: expected - rows.length,
    rehearsed: count(r => !r.reused), reused: count(r => r.reused === true),
    gameplayPassed: count(r => r.gameplay === 'passed'),
    rendered: count(r => r.status === 'passed'), passed: count(r => r.status === 'passed'),
    blocked: count(r => r.status === 'blocked'),
    blockedByStage: Object.fromEntries(stages.map(stage => [stage,
      count(r => r.status === 'blocked' && r.stage === stage)])),
  };
}

const blocked = (row, stage, diagnostic) => ({...row, status: 'blocked', stage, diagnostic});

function complete(row) {
  const {diagnostic, ...kept} = row;
  return {...kept, status: 'passed', stage: 'complete'};
}

const errorText = error => String(error?.message ?? error).slice(0, 900);

function reuseRows(old, queue, verify) {
  if (old?.version !== 1 || old.liveHead !== queue.liveHead || old.host !== queue.host) return [];
  const sameQueue = old.queueSha256 === C.hash(queue);
  const previous = new Map(old.rows.map(row => [row.id, row]));
  const reused = [];
  for (const candidate of queue.rows) {
    const row = previous.get(candidate.id);
    if (row?.digest !== candidate.digest) continue;
    const kept = {...row, reused: row.reused || !sameQueue};
    if (row.gameplay !== 'passed') {
      reused.push(row.stage === 'in progress'
        ? blocked(kept, 'interrupted', 'Process stopped after the attempt was recorded') : kept);
      continue;
    }
    try {
      const proof = verify(kept, queue.host, true);
      reused.push(proof.render ? complete(kept) : blocked(kept, 'render', kept.diagnostic ?? 'Render pending'));
    } catch (error) {
      reused.push(blocked(kept, 'proof', errorText(error)));
    }
  }
  return reused;
}

function launchRender(capture, stage, timeoutMs) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [renderer, capture, stage], {
      detached: true, stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    let timedOut = false;
    child.stderr.on('data', chunk => {
      if (stderr.length < 1600) stderr += chunk.toString().slice(0, 1600 - stderr.length);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL'); } catch (error) {
          if (error.code !== 'ESRCH') child.kill('SIGKILL');
        }
      }
    }, timeoutMs);
    child.once('error', error => {
      clearTimeout(timer);
      resolve({ok: false, diagnostic: errorText(error), unavailable: true});
    });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0 && !signal && !timedOut) return resolve({ok: true});
      const diagnostic = timedOut ? 'Chromium render reached its timeout' : stderr.trim() || 'Renderer exited ' + (signal ?? code);
      const unavailable = timedOut || /Cannot find module 'playwright'|Executable doesn't exist|Operation not permitted|failed to launch|sandbox/i.test(diagnostic);
      resolve({ok: false, diagnostic, unavailable});
    });
  });
}

async function execute(options, renderOnly, actions) {
  const dir = options.dir ?? defaultDir;
  return withLock(dir, async () => {
    const {queue, snapshot, build, checkInputs} = actions.readQueue(options);
    const priorQueue = readIfPresent(path.join(dir, 'queue.json'));
    const file = path.join(dir, 'index.json');
    const old = readIfPresent(file);
    if (renderOnly) check(equal(priorQueue, queue) && old?.queueSha256 === C.hash(queue),
      'Render-only requires an existing matching frozen gameplay index');
    const timeoutMs = options.timeoutMs ?? 60_000;
    check(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 120_000,
      'Render timeout must be between 1 and 120000 milliseconds');
    checkInputs();
    freezeIn(dir, queue, options.refresh && !renderOnly);
    const completed = new Map(reuseRows(old, queue, actions.checkCapture).map(row => [row.id, row]));
    function save() {
      const rows = queue.rows.map(row => completed.get(row.id)).filter(Boolean);
      const state = {version: 1, liveHead: queue.liveHead, host: queue.host, stage: queue.stage,
        queueSha256: C.hash(queue), rows, summary: summarize(rows, queue.rows.length)};
      C.atomic(file, state);
      return state;
    }
    function set(row) {
      completed.set(row.id, row);
      save();
    }

    if (!renderOnly) {
      for (const {id, digest} of queue.rows) {
        if (completed.has(id)) continue;
        const base = {id, digest, capture: null, metrics: null, gameplay: 'blocked'};
        set(blocked(base, 'in progress', 'Gameplay attempt started'));
        let result;
        try {
          result = actions.rehearse(id, snapshot, build);
        } catch (error) {
          const diagnostic = errorText(error);
          const stage = /^Visit held at (entry|upgrade|inspection|restore|return path|remaining inspections) /.exec(diagnostic)?.[1];
          set(blocked(base, stage ?? 'rehearsal', diagnostic));
          continue;
        }
        const row = {...base, capture: result.capture, metrics: result.metrics, gameplay: 'passed'};
        try {
          check(result.revision === digest, 'Rehearsal used a different revision');
          actions.checkCapture(row, queue.host);
          set(blocked(row, 'render', 'Render pending'));
        } catch (error) {
          set(blocked(row, 'proof', errorText(error)));
        }
      }
    }
    checkInputs();
    if (renderOnly || options.render !== false) {
      let unavailable;
      for (const {id} of queue.rows) {
        const row = completed.get(id);
        if (row?.stage !== 'render') continue;
        if (unavailable) {
          set(blocked(row, 'render', 'Render deferred after Chromium failure: ' + unavailable));
          continue;
        }
        try {
          const result = await actions.launchRender(row.capture, queue.stage, timeoutMs);
          if (!result.ok) {
            if (result.unavailable) unavailable = result.diagnostic;
            set(blocked(row, 'render', result.diagnostic));
            continue;
          }
          check(actions.checkCapture(row, queue.host).render, 'Missing verified two-width render');
          set(complete(row));
        } catch (error) {
          set(blocked(row, 'render', errorText(error)));
        }
      }
    }
    checkInputs();
    return save();
  });
}

const actions = {readQueue, rehearse: R.rehearse, checkCapture, launchRender};
const run = (options = {}, overrides = {}) => execute(options, false, {...actions, ...overrides});
const renderOnly = (options = {}, overrides = {}) => execute(options, true, {...actions, ...overrides});
module.exports = {freeze, run, renderOnly, selectCandidates, summarize, readQueue};

async function main() {
  process.umask(0o077);
  const {positionals, values} = parseArgs({allowPositionals: true, options: {
    stage: {type: 'string'}, build: {type: 'string'}, dir: {type: 'string'},
    count: {type: 'string'}, refresh: {type: 'boolean'}, 'no-render': {type: 'boolean'},
    'timeout-ms': {type: 'string'},
  }});
  const [command] = positionals;
  check(positionals.length === 1 && ['freeze', 'run', 'render'].includes(command),
    'Usage: node campaign/mapmaking/v2/batch/index.cjs freeze|run|render [--stage releaseNNx] [--build path] [--dir path] [--count N] [--refresh] [--no-render] [--timeout-ms N]');
  const options = {
    stage: values.stage, build: values.build && path.resolve(values.build),
    dir: values.dir && path.resolve(values.dir), count: values.count === undefined ? undefined : Number(values.count),
    refresh: values.refresh, render: !values['no-render'],
    timeoutMs: values['timeout-ms'] === undefined ? undefined : Number(values['timeout-ms']),
  };
  const result = await ({freeze, run, render: renderOnly})[command](options);
  console.log(JSON.stringify(result.summary ?? {count: result.rows.length, stage: result.stage}));
}

if (require.main === module) main().catch(error => {
  console.error(errorText(error));
  process.exitCode = 1;
});
